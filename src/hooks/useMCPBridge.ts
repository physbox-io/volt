/**
 * MCP bridge for Volt.
 */

import { useEffect, useRef } from 'react';
import { getStoredAuthToken } from '../utils/apiClient';
import { tabSession } from '../utils/tabSession';
import { SWITCH_COMMANDS } from './mcpCommandList';
import { nodeNetName, virtualNetPort } from '../utils/netNaming';
import { getNodesBounds, type Node, type Edge } from '@xyflow/react';
import { captureCircuit, captureCircuitThumb, PAD } from '../utils/canvasCapture';
import { presets as builtinPresets } from '../utils/presets';
import { upgradeLegacyLabels } from '../utils/legacyLabels';
import { loadUserPresets, addUserPreset, removeUserPreset, nameToKey, loadMachiningSettings, loadLayoutSnapshot, noRoomMessage, takeLastWriteFailed } from '../utils/storage';
import { stripNodesForSave, stripEdgesForSave } from '../utils/runReadings';
import { layoutForCircuitAsync } from '../utils/pcbLayoutStore';
import type { NoteCard } from './useNoteCards';
import { DEFAULT_PCB_OPTIONS, type PcbOptions } from '../utils/pcbExporter';
import { encodeMeshPcbHandoff, layoutToMeshSpec } from '../utils/meshPcbHandoff';
import { createVoltMachineHandlers, formatMachineError, setCurrentCircuit } from '../utils/machineMcp';
import { generateSpiceNetlist } from '../utils/spice';
import { runErc } from '../utils/erc';
import { assignDesignators, getNodeDefaultName } from '../utils/nodeNaming';
import { buildBodeTrace, bandpassMetrics, cornerFrequencyHz } from '../utils/analysisResults';
import { computeSpectrum, demodulateIQConstellation } from '../utils/fft';
import {
  buildTransientTrace,
  defaultSweepConfig,
  formatSweepValue,
  generateSweepValues,
  parseSweepValuesList,
  type SweepParamKind,
  type SweepScale,
  type SweepableTarget,
} from '../utils/parameterSweep';
import type { ProbePoint } from '../utils/probePoints';
import type { Advisory } from '../types/advisories';
import type { StepOverride, SweepParams } from '../components/BodePanel';
import type { SpiceComplexResult, SpiceResult } from '../types/simulation';
import {
  MCU_PACKAGE_STYLES,
  MCU_PIN_SIDES,
  MCU_PIN_TYPES,
  MCU_PRESETS,
  getEffectiveMcuConfig,
  mcuPackageId,
  validateMcuConfig,
  type McuGeometryConfig,
} from '../utils/mcuConfig';

/**
 * A command off the bridge socket, flattened.
 *
 * Every field any command takes, all optional — the same reading as
 * `AnyNodeData`: the socket is a run-time dispatch on `cmd`, so there is no
 * point at which the compiler knows which command's payload arrived. It is
 * written down because the alternative was an `any` that made every one of the
 * forty reads below unchecked, and a field renamed on the MCP server would
 * arrive here as `undefined` in silence.
 *
 * The values are what the protocol says each field is, not what the socket
 * guarantees: this is a JSON parse of whatever an agent sent, so the handlers
 * keep their own `Array.isArray` and `typeof` checks. The fields left as
 * `unknown` are the ones a handler validates before using.
 */
type BridgeCommand = {
  cmd?: string;
  /** The request envelope's own id, echoed back on the reply. */
  id?: string | number;
  nodeId?: string;
  nodeIds?: unknown;
  nodes?: Node[];
  edges?: Edge[];
  updates?: unknown;
  presetKey?: string;
  geometry?: unknown;
  pins?: unknown;
  code?: unknown;
  label?: unknown;
  values?: number[];
  pwlData?: { t: number; v: number }[];
  sampleRate?: number;
  acCouple?: boolean;
  normalize?: boolean;
  voltageScale?: number;
  name?: string;
  key?: string;
  recommendedSimLength?: number;
  noteCard?: string;
  noteCards?: NoteCard[];
  runSim?: boolean;
  options?: unknown;
  component?: string;
  includePads?: boolean;
  includeTraces?: boolean;
  view?: string;
  padNumbers?: boolean;
  pxPerMm?: number;
  preset?: string;
  /** Analysis and parameter sweep fields. */
  analysis?: string;
  domain?: string;
  simLength?: number;
  simResolution?: 'normal' | 'high';
  maxPoints?: number;
  sourceNodeId?: string;
  outputNet?: string;
  fStart?: number;
  fStop?: number;
  pointsPerDecade?: number;
  param?: SweepParamKind;
  start?: number;
  stop?: number;
  steps?: number;
  scale?: SweepScale;
  valuesList?: string | number[];
  /** RF transient / waveform / spectrum options. */
  maxTimestep?: number;
  uic?: boolean;
  tStart?: number;
  tEnd?: number;
  envelope?: boolean;
  z0?: number;
  carrierFreqHz?: number;
  symbolRateHz?: number;
  constellation?: 'BPSK' | 'QPSK' | '16QAM';
};

interface BridgeProps {
  nodes: Node[];
  edges: Edge[];
  isSimulating: boolean;
  selectedPreset: string;
  probeMode: boolean;
  advisories?: Advisory[];
  designators?: Record<string, string>;
  runSimulation: (
    nodesOverride?: Node[],
    customICs?: Record<string, number>,
    edgesOverride?: Edge[],
    simOptions?: { simLength?: number; simResolution?: 'normal' | 'high'; maxTimestep?: number; uic?: boolean }
  ) => Promise<unknown>;
  stopSimulation: () => void;
  resetSimulation: () => void;
  runOperatingPoint?: (overrideStep?: StepOverride) => Promise<unknown>;
  runAcSweep?: (params: SweepParams) => Promise<SpiceComplexResult>;
  runTransientStep?: (overrideStep?: StepOverride) => Promise<SpiceResult>;
  sweepableTargets?: SweepableTarget[];
  probePoints?: ProbePoint[];
  sweepSources?: { id: string; label: string }[];
  setProbeMode: (v: boolean) => void;
  setNodes: (nodes: Node[] | ((prev: Node[]) => Node[])) => void;
  setEdges: (edges: Edge[] | ((prev: Edge[]) => Edge[])) => void;
  loadPreset?: (name: string) => void;
  clearSelectedPreset?: () => void;
  onTransactionStart?: () => void;
  onTransactionEnd?: () => void;
}

/**
 * A circuit written over by the bridge is not the preset that is still selected,
 * so the preset's note card is now describing something that is no longer on the
 * canvas. Drop it — the same thing Mesh does when BUILD_SCENE replaces a scene.
 * A card the agent wrote itself is left alone; only preset cards are stale.
 */
const MCP_NODE_STRIP_KEYS = [
  'current_array', 'time_points', 'timePoints',
  'voltageData', 'voltageData1', 'voltageData2',
  'segmentVoltageArrays', 'voltage_array',
  'state', 'onPositionChange', 'onResize',
] as const;

function stripNodeDataForMcp(data: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!data) return {};
  const out: Record<string, unknown> = { ...data };
  for (const k of MCP_NODE_STRIP_KEYS) delete out[k];
  return out;
}

function stripNodeForMcp(n: Node): Node {
  return { ...n, data: stripNodeDataForMcp(n.data as Record<string, unknown> | undefined) };
}

function stripEdgeForMcp(e: Edge): Edge {
  if (!e.data) return e;
  const { current_array: _ca, time_points: _tp, ...rest } = e.data as Record<string, unknown>;
  return Object.keys(rest).length > 0 ? { ...e, data: rest } : { ...e, data: undefined };
}

function downsampleArray<T>(arr: T[] | undefined, maxPoints: number): T[] | undefined {
  if (!Array.isArray(arr) || arr.length <= maxPoints || maxPoints < 2) return arr;
  const out: T[] = [];
  const last = arr.length - 1;
  for (let i = 0; i < maxPoints; i++) {
    const idx = Math.round((i * last) / (maxPoints - 1));
    out.push(arr[idx]);
  }
  return out;
}

/**
 * Pick sample indices uniformly spaced in time (rather than by array index).
 * Adaptive SPICE timesteps cluster heavily at switching edges, so index-based
 * decimation skips entire cycles on PWM/oscillator waveforms.
 */
export function pickUniformTimeIndices(timePoints: number[] | undefined, maxPoints: number): number[] | null {
  if (!Array.isArray(timePoints) || timePoints.length <= maxPoints || maxPoints < 2) return null;
  const t0 = timePoints[0];
  const tEnd = timePoints[timePoints.length - 1];
  if (!Number.isFinite(t0) || !Number.isFinite(tEnd) || tEnd <= t0) return null;

  const indices: number[] = [];
  let j = 0;
  const last = timePoints.length - 1;
  for (let i = 0; i < maxPoints; i++) {
    const target = t0 + (i * (tEnd - t0)) / (maxPoints - 1);
    while (j < last && timePoints[j] < target) j++;
    if (j > 0 && Math.abs(timePoints[j - 1] - target) <= Math.abs(timePoints[j] - target)) {
      indices.push(j - 1);
    } else {
      indices.push(j);
    }
  }
  return indices;
}

function sampleByIndices<T>(arr: T[] | undefined, indices: number[] | null, maxPoints: number): T[] | undefined {
  if (!Array.isArray(arr)) return arr;
  if (!indices) return downsampleArray(arr, maxPoints);
  if (arr.length <= maxPoints) return arr;
  return indices.map(idx => arr[Math.min(idx, arr.length - 1)]);
}

function downsamplePwl(arr: unknown[] | undefined, maxPoints: number): unknown[] | undefined {
  if (!Array.isArray(arr) || arr.length <= maxPoints || maxPoints < 2) return arr;
  const first = arr[0] as { t?: number } | undefined;
  if (first && typeof first === 'object' && typeof first.t === 'number') {
    const ts = (arr as Array<{ t: number }>).map(p => p.t);
    const indices = pickUniformTimeIndices(ts, maxPoints);
    if (indices) return indices.map(idx => arr[idx]);
  }
  return downsampleArray(arr, maxPoints);
}

function summarizeSimResult(simRes: unknown): Record<string, unknown> {
  if (!simRes || typeof simRes !== 'object') return { ok: true };
  const r = simRes as Record<string, unknown>;
  const raw = r.rawResult as {
    graphs?: Array<{ timestamps_ms?: number[] }>;
    data?: Array<{ values?: number[] }>;
  } | undefined;
  const firstGraph = Array.isArray(raw?.graphs) ? raw.graphs[0] : undefined;
  const tsMs = firstGraph?.timestamps_ms;
  const timeSec = Array.isArray(raw?.data) && Array.isArray(raw.data[0]?.values) ? raw.data[0].values : undefined;
  const summary: Record<string, unknown> = {
    ok: r.ok !== false,
  };
  if (r.error !== undefined) summary.error = r.error;
  if (r.diagnosis !== undefined) summary.diagnosis = r.diagnosis;
  if (r.portToNet !== undefined) summary.portToNet = r.portToNet;
  if (r.advisories !== undefined) summary.advisories = r.advisories;
  if (r.ercAdvisories !== undefined) summary.ercAdvisories = r.ercAdvisories;
  if (r.ratingAdvisories !== undefined) summary.ratingAdvisories = r.ratingAdvisories;
  if (r.runAdvisories !== undefined) summary.runAdvisories = r.runAdvisories;
  if (Array.isArray(tsMs) && tsMs.length > 0) {
    summary.sampleCount = tsMs.length;
    summary.tStartMs = tsMs[0];
    summary.tEndMs = tsMs[tsMs.length - 1];
  } else if (timeSec && timeSec.length > 0) {
    summary.sampleCount = timeSec.length;
    summary.tStartMs = timeSec[0] * 1000;
    summary.tEndMs = timeSec[timeSec.length - 1] * 1000;
  }
  return summary;
}

function findInvalidEdgeHandles(targetNodes: Node[], targetEdges: Edge[], builtPins?: { nodeId: string; handleId: string }[]): string[] {
  const pins = builtPins ?? (() => {
    try {
      return generateSpiceNetlist(targetNodes, targetEdges, { simLength: 1, simResolution: 'normal', analysis: { kind: 'op' } }).pins;
    } catch {
      return [];
    }
  })();
  const validByNode = new Map<string, Set<string>>();
  for (const p of pins) {
    let set = validByNode.get(p.nodeId);
    if (!set) {
      set = new Set();
      validByNode.set(p.nodeId, set);
    }
    set.add(p.handleId);
  }
  const nodeById = new Map(targetNodes.map(n => [n.id, n]));
  const warnings: string[] = [];
  for (const e of targetEdges) {
    for (const [nodeId, handle] of [
      [e.source, e.sourceHandle],
      [e.target, e.targetHandle],
    ] as const) {
      if (!handle) continue;
      const valid = validByNode.get(nodeId);
      if (!valid || valid.size === 0) continue;
      if (!valid.has(handle)) {
        const n = nodeById.get(nodeId);
        warnings.push(
          `Edge '${e.id}' uses unknown handle '${handle}' on ${nodeId} (${n?.type ?? 'unknown'}); valid handles are [${[...valid].join(', ')}].`
        );
      }
    }
  }
  return warnings;
}

function clearStalePresetCard() {
  const getter = window._circuit_getNoteCards;
  const setter = window._circuit_setNoteCards;
  if (!getter || !setter) return;
  const cards = getter();
  const kept = cards.filter(c => !c.id.startsWith('preset_note_'));
  if (kept.length !== cards.length) setter(kept);
}

function getSpeakerAudio(
  voltageData: { t: number; v: number }[],
  sampleRate: number,
  acCouple: boolean,
  normalize: boolean,
  voltageScale: number
): number[] {
  if (!voltageData || voltageData.length === 0) return [];
  const durationSec = voltageData[voltageData.length - 1].t / 1000;
  const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
  const rawSamples = new Float32Array(frameCount);

  let dataIdx = 0;
  for (let i = 0; i < frameCount; i++) {
    const t_ms = (i / sampleRate) * 1000;
    while (dataIdx < voltageData.length - 2 && voltageData[dataIdx + 1].t < t_ms) {
      dataIdx++;
    }
    const p0 = voltageData[Math.max(0, dataIdx - 1)];
    const p1 = voltageData[dataIdx];
    const p2 = voltageData[Math.min(voltageData.length - 1, dataIdx + 1)];
    const p3 = voltageData[Math.min(voltageData.length - 1, dataIdx + 2)];

    let v = p1.v;
    if (p2.t > p1.t) {
      const t = Math.max(0, Math.min(1, (t_ms - p1.t) / (p2.t - p1.t)));
      const t2 = t * t;
      const t3 = t2 * t;
      const m1 = (p2.v - p0.v) / (p2.t - p0.t || 1);
      const m2 = (p3.v - p1.v) / (p3.t - p1.t || 1);
      const dt = p2.t - p1.t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = t3 - 2 * t2 + t;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = t3 - t2;
      v = h00 * p1.v + h10 * dt * m1 + h01 * p2.v + h11 * dt * m2;
    }
    rawSamples[i] = v;
  }

  let dcOffset = 0;
  if (acCouple) {
    let sum = 0;
    for (let i = 0; i < frameCount; i++) sum += rawSamples[i];
    dcOffset = sum / frameCount;
  }

  let scale = 1.0 / (voltageScale || 5.0);
  if (normalize) {
    let peak = 0;
    for (let i = 0; i < frameCount; i++) {
      const ac = Math.abs(rawSamples[i] - dcOffset);
      if (ac > peak) peak = ac;
    }
    scale = peak > 0.001 ? 0.8 / peak : scale;
  }

  const values: number[] = [];
  for (let i = 0; i < frameCount; i++) {
    const v = (rawSamples[i] - dcOffset) * scale;
    values.push(Math.max(-1, Math.min(1, v)));
  }
  return values;
}

function tabIdentity(): { sessionId: string; label: string; href: string; startedAt: number } {
  const { id, startedAt } = tabSession();
  const href = typeof location !== 'undefined' ? location.href : '';
  const port = typeof location !== 'undefined' ? location.port : '';
  return { sessionId: id, label: `Volt :${port} ${id.slice(4)}`, href, startedAt };
}

export function useMCPBridge(props: BridgeProps) {
  const p = useRef(props);
  useEffect(() => { p.current = props; });

  useEffect(() => {
    let ws: WebSocket | null = null;
    let dead = false;
    let retryTimer: ReturnType<typeof setTimeout>;

    const connect = () => {
      if (dead) return;
      const params = new URLSearchParams(location.search);
      const wsPort = params.get('mcpPort') || '3142';
      ws = new WebSocket(`ws://localhost:${wsPort}`);

      ws.onopen = () =>
        /*
         * The handshake also offers this tab's session, as a fallback
         * credential for the MCP server's cloud tools — the ones that read the
         * run archive over HTTPS rather than driving this tab. It means an
         * agent can answer a question about last month's job with no setup at
         * all, as long as the app is open.
         *
         * The server treats it as a last resort behind PHYSBOX_API_TOKEN and its
         * config file, because this socket has no origin check. It is localhost
         * only, and the server binds loopback.
         */
        ws!.send(JSON.stringify({
          event: 'HELLO',
          app: 'circuit',
          port: location.port,
          token: getStoredAuthToken() ?? undefined,
          // Which TAB this is. Several Volt tabs all connect to the one hub;
          // without an id each, list_sessions shows "unknown (old client)" and
          // an agent cannot tell them apart or pin one with use_session.
          ...tabIdentity(),
        }));

      ws.onmessage = (evt) => {
        // The one cast on the way in. What follows it is a JSON parse of
        // whatever an agent sent, which is why each handler still checks the
        // fields it is about to act on.
        let msg: BridgeCommand;
        try { msg = JSON.parse(evt.data) as BridgeCommand; } catch { return; }
        const { cmd, id } = msg;
        if (!cmd) return;

        p.current.onTransactionStart?.();

        let result: unknown;
        try { result = handle(cmd, msg); } catch (e) {
          ws?.send(JSON.stringify({ event: 'ERROR', cmd, id, error: String(e) }));
          p.current.onTransactionEnd?.();
          return;
        }
        // Still on it, every 2 s: the hub waits as long as these keep coming,
        // so a long command (a simulation, a PCB layout) is not reported as
        // timed out while it runs, and a tab that has died still is.
        const working = result instanceof Promise
          ? setInterval(() => ws?.send(JSON.stringify({ event: 'WORKING', cmd, id })), 2000)
          : undefined;
        Promise.resolve(result)
          .then(data => ws?.send(JSON.stringify({ event: 'RESULT', cmd, id, data })))
          .catch(e  => ws?.send(JSON.stringify({ event: 'ERROR', cmd, id, error: String(e) })))
          .finally(() => {
            clearInterval(working);
            p.current.onTransactionEnd?.();
          });
      };

      ws.onclose = () => { if (!dead) retryTimer = setTimeout(connect, 2000); };
      ws.onerror = () => ws?.close();
    };

    /*
     * The machine commands, built once and shared with Etch and Mesh.
     *
     * Everything that can move an axis goes through the arming gate: a person
     * clicks "Allow Claude to move this machine" in the app, once, and the
     * agent works inside that window. Reading state, trimming a running cut,
     * pausing, cancelling and e-stopping are all ungated — refusing a stop
     * would be worse than having no gate at all.
     */
    const machineHandlers = createVoltMachineHandlers();

    const handle = async (cmd: string, msg: BridgeCommand): Promise<unknown> => {
      const { nodes, edges, isSimulating, selectedPreset, probeMode,
              advisories, designators,
              runSimulation, stopSimulation, resetSimulation,
              runOperatingPoint, runAcSweep, runTransientStep,
              sweepableTargets, probePoints, sweepSources,
              setProbeMode, setNodes, setEdges,
              loadPreset, clearSelectedPreset } = p.current;

      // The machine handlers outlive any one render, so they are pointed at the
      // circuit this call is answering about rather than closing over a stale one.
      setCurrentCircuit(nodes, edges);

      const machineHandler = machineHandlers[cmd];
      if (machineHandler) {
        try {
          return await machineHandler(msg ?? {});
        } catch (e) {
          // Returned rather than thrown: a refusal is an answer the agent has to
          // read and act on — arm the machine, fix the board, re-probe — and an
          // exception here would surface as a bridge fault instead.
          const rawErr = e instanceof Error ? e.message : String(e);
          return { ok: false, error: formatMachineError(cmd, rawErr) };
        }
      }

      switch (cmd) {
        case 'GET_STATE':
          return {
            nodes: nodes.map(stripNodeForMcp),
            edges: edges.map(stripEdgeForMcp),
            isSimulating,
            selectedPreset,
            probeMode,
            advisories: advisories ?? [],
            designators: designators ?? {},
          };

        case 'GET_COMPONENTS':
          return nodes.map(n => ({
            id: n.id,
            designator: designators?.[n.id],
            type: n.type,
            position: n.position,
            data: stripNodeDataForMcp(n.data as Record<string, unknown> | undefined),
          }));

        case 'GET_EDGES':
          return edges.map(stripEdgeForMcp);

        case 'RUN_SIM': {
          if (msg.analysis === 'op' && runOperatingPoint) {
            return await runOperatingPoint();
          }
          if (msg.analysis === 'ac') {
            return await handle('RUN_AC_SWEEP', msg);
          }
          if (msg.analysis === 'step' || msg.analysis === 'sweep') {
            return await handle('RUN_PARAMETER_SWEEP', msg);
          }
          if (msg.analysis === 'fft' || msg.analysis === 'spectrum') {
            const simOpts = (msg.simLength !== undefined || msg.simResolution !== undefined || msg.maxTimestep !== undefined || msg.uic !== undefined)
              ? { simLength: msg.simLength, simResolution: msg.simResolution, maxTimestep: msg.maxTimestep, uic: msg.uic }
              : undefined;
            const simRes = await runSimulation(p.current.nodes, {}, p.current.edges, simOpts);
            if (simRes && typeof simRes === 'object') {
              const r = simRes as { nodes?: Node[]; edges?: Edge[]; advisories?: Advisory[] };
              if (Array.isArray(r.nodes) && Array.isArray(r.edges)) {
                p.current = {
                  ...p.current,
                  nodes: r.nodes,
                  edges: r.edges,
                  ...(Array.isArray(r.advisories) ? { advisories: r.advisories } : {}),
                };
              }
            }
            return await handle('GET_SPECTRUM', msg);
          }
          const simOpts = (msg.simLength !== undefined || msg.simResolution !== undefined || msg.maxTimestep !== undefined || msg.uic !== undefined)
            ? { simLength: msg.simLength, simResolution: msg.simResolution, maxTimestep: msg.maxTimestep, uic: msg.uic }
            : undefined;
          const simRes = await runSimulation(p.current.nodes, {}, p.current.edges, simOpts);
          if (simRes && typeof simRes === 'object') {
            const r = simRes as { nodes?: Node[]; edges?: Edge[]; advisories?: Advisory[] };
            if (Array.isArray(r.nodes) && Array.isArray(r.edges)) {
              p.current = {
                ...p.current,
                nodes: r.nodes,
                edges: r.edges,
                ...(Array.isArray(r.advisories) ? { advisories: r.advisories } : {}),
              };
            }
          }
          return summarizeSimResult(simRes);
        }

        case 'RUN_OP':
        case 'GET_OPERATING_POINT': {
          if (!runOperatingPoint) return { ok: false, error: 'runOperatingPoint is not available' };
          return await runOperatingPoint();
        }

        case 'RUN_AC_SWEEP':
        case 'GET_BODE': {
          if (!runAcSweep) return { ok: false, error: 'runAcSweep is not available' };
          const sources = sweepSources ?? [];
          const probes = probePoints ?? [];
          const sourceNodeId = String(msg.sourceNodeId || sources[0]?.id || '');
          if (!sourceNodeId) {
            return {
              ok: false,
              error: 'No AC-capable source (Voltage Source, Signal Generator, or Microphone) found on the circuit.',
              sources,
              probePoints: probes,
            };
          }
          if (!sources.some(s => s.id === sourceNodeId)) {
            return {
              ok: false,
              error: `Source '${sourceNodeId}' is not an AC-capable source. Valid sources: ${sources.map(s => s.id).join(', ') || '(none)'}.`,
              sources,
              probePoints: probes,
            };
          }
          const outputNet = String(msg.outputNet || probes[0]?.net || '');
          if (!outputNet) {
            return {
              ok: false,
              error: 'No probed net found on the circuit. Wire at least one component terminal not tied directly to ground.',
              sources,
              probePoints: probes,
            };
          }
          const fStart = Math.max(1e-3, Number(msg.fStart) || 10);
          const fStop = Math.max(fStart * 1.01, Number(msg.fStop) || 100_000);
          const pointsPerDecade = Math.max(2, Math.min(200, Math.round(Number(msg.pointsPerDecade) || 20)));
          try {
            const raw = await runAcSweep({ sourceNodeId, fStart, fStop, pointsPerDecade });
            const trace = buildBodeTrace(raw, outputNet);
            if (!trace) {
              return {
                ok: false,
                error: `Output net '${outputNet}' was not present in the AC sweep result.`,
                sources,
                probePoints: probes,
              };
            }
            const bp = bandpassMetrics(trace);
            return {
              ok: true,
              sourceNodeId,
              outputNet,
              fStart,
              fStop,
              pointsPerDecade,
              freqHz: trace.freqHz,
              magDb: trace.magDb,
              phaseDeg: trace.phaseDeg,
              cornerHz: cornerFrequencyHz(trace),
              ...(bp ? {
                peakFreqHz: bp.peakFreqHz,
                peakMagDb: bp.peakMagDb,
                lower3dBHz: bp.lower3dBHz,
                upper3dBHz: bp.upper3dBHz,
                bandwidthHz: bp.bandwidthHz,
                qFactor: bp.qFactor,
              } : {}),
              sources,
              probePoints: probes,
            };
          } catch (e) {
            return { ok: false, error: e instanceof Error ? e.message : String(e) };
          }
        }

        case 'RUN_PARAMETER_SWEEP':
        case 'PARAMETER_SWEEP': {
          const targets = sweepableTargets ?? [];
          const targetNodeId = String(msg.nodeId || targets[0]?.nodeId || '');
          const target = targets.find(t =>
            t.nodeId === targetNodeId && (!msg.param || t.param === msg.param),
          ) ?? targets.find(t => t.nodeId === targetNodeId);
          if (!target) {
            return {
              ok: false,
              error: targetNodeId
                ? `Component '${targetNodeId}' has no sweepable parameter${msg.param ? ` '${msg.param}'` : ''}.`
                : 'No sweepable component found on the circuit.',
              sweepableTargets: targets,
            };
          }
          const defaults = defaultSweepConfig(target);
          let stepValues: number[];
          if (Array.isArray(msg.values) && msg.values.length > 0) {
            stepValues = msg.values.filter(v => Number.isFinite(v));
          } else if (Array.isArray(msg.valuesList) && msg.valuesList.length > 0) {
            stepValues = msg.valuesList.map(Number).filter(v => Number.isFinite(v));
          } else if (typeof msg.valuesList === 'string' && msg.valuesList.trim().length > 0) {
            stepValues = parseSweepValuesList(msg.valuesList);
          } else {
            stepValues = generateSweepValues({
              start: Number.isFinite(msg.start) ? Number(msg.start) : defaults.start,
              stop: Number.isFinite(msg.stop) ? Number(msg.stop) : defaults.stop,
              steps: Number.isFinite(msg.steps) ? Number(msg.steps) : defaults.steps,
              scale: msg.scale === 'linear' || msg.scale === 'log' ? msg.scale : defaults.scale,
            });
          }
          if (stepValues.length === 0) {
            return { ok: false, error: 'No valid step values generated for parameter sweep.' };
          }
          const cappedValues = stepValues.slice(0, 16);
          const domain = (msg.domain || msg.analysis || 'ac').toLowerCase();
          const probes = probePoints ?? [];
          const outputNet = String(msg.outputNet || probes[0]?.net || '');

          if (domain === 'op') {
            if (!runOperatingPoint) return { ok: false, error: 'runOperatingPoint is not available' };
            const runs = [];
            for (const val of cappedValues) {
              const opRes = await runOperatingPoint({ nodeId: target.nodeId, param: target.param, value: val });
              runs.push({
                value: val,
                formattedValue: formatSweepValue(val, target.unit),
                result: opRes,
              });
            }
            return {
              ok: true,
              domain: 'op',
              target,
              steps: runs,
            };
          }

          if (domain === 'tran' || domain === 'transient') {
            if (!runTransientStep) return { ok: false, error: 'runTransientStep is not available' };
            if (!outputNet) return { ok: false, error: 'No probed outputNet available for transient sweep.', probePoints: probes };
            const series = [];
            for (const val of cappedValues) {
              const raw = await runTransientStep({ nodeId: target.nodeId, param: target.param, value: val });
              const trace = buildTransientTrace(raw, outputNet);
              if (trace && trace.voltage.length > 0) {
                const maxV = Math.max(...trace.voltage);
                const minV = Math.min(...trace.voltage);
                series.push({
                  value: val,
                  formattedValue: formatSweepValue(val, target.unit),
                  timeMs: trace.timeMs,
                  voltage: trace.voltage,
                  minV,
                  maxV,
                  vpp: maxV - minV,
                });
              }
            }
            return {
              ok: true,
              domain: 'tran',
              target,
              outputNet,
              series,
            };
          }

          // Default domain: 'ac'
          if (!runAcSweep) return { ok: false, error: 'runAcSweep is not available' };
          const sources = sweepSources ?? [];
          const sourceNodeId = String(msg.sourceNodeId || sources[0]?.id || '');
          if (!sourceNodeId) return { ok: false, error: 'No AC-capable source on circuit.', sources };
          if (!outputNet) return { ok: false, error: 'No probed outputNet available for AC sweep.', probePoints: probes };
          const fStart = Math.max(1e-3, Number(msg.fStart) || 10);
          const fStop = Math.max(fStart * 1.01, Number(msg.fStop) || 100_000);
          const pointsPerDecade = Math.max(2, Math.min(200, Math.round(Number(msg.pointsPerDecade) || 20)));
          const series = [];
          for (const val of cappedValues) {
            const raw = await runAcSweep({
              sourceNodeId,
              fStart,
              fStop,
              pointsPerDecade,
              overrideStep: { nodeId: target.nodeId, param: target.param, value: val },
            });
            const trace = buildBodeTrace(raw, outputNet);
            if (trace) {
              series.push({
                value: val,
                formattedValue: formatSweepValue(val, target.unit),
                freqHz: trace.freqHz,
                magDb: trace.magDb,
                phaseDeg: trace.phaseDeg,
                cornerHz: cornerFrequencyHz(trace),
              });
            }
          }
          return {
            ok: true,
            domain: 'ac',
            target,
            sourceNodeId,
            outputNet,
            fStart,
            fStop,
            pointsPerDecade,
            series,
          };
        }

        case 'STOP_SIM':
          stopSimulation();
          return { ok: true };

        case 'RESET':
          resetSimulation();
          return { ok: true };

        case 'GET_WAVEFORMS':
        case 'GET_HISTORY': {
          const maxPoints = Math.max(
            2,
            Math.min(5000, Math.round(Number(msg.maxPoints) || 500)),
          );
          const tStartFilter = typeof msg.tStart === 'number' && Number.isFinite(msg.tStart) ? msg.tStart : -Infinity;
          const tEndFilter = typeof msg.tEnd === 'number' && Number.isFinite(msg.tEnd) ? msg.tEnd : Infinity;
          const hasTimeWindow = Number.isFinite(tStartFilter) || Number.isFinite(tEndFilter);
          const useEnvelope = Boolean(msg.envelope);

          const filterPwlWindow = (arr: unknown[] | undefined): unknown[] | undefined => {
            if (!Array.isArray(arr) || !hasTimeWindow) return arr;
            return arr.filter((pt) => {
              if (pt && typeof pt === 'object' && 't' in pt) {
                const t = Number((pt as { t: unknown }).t);
                return Number.isFinite(t) && t >= tStartFilter && t <= tEndFilter;
              }
              return true;
            });
          };

          const decimatePwlEnvelope = (arr: unknown[] | undefined): unknown[] | undefined => {
            const windowed = filterPwlWindow(arr);
            if (!Array.isArray(windowed) || windowed.length <= maxPoints || !useEnvelope) {
              return downsamplePwl(windowed, maxPoints);
            }
            const buckets = Math.max(1, Math.floor(maxPoints / 2));
            const out: unknown[] = [];
            for (let b = 0; b < buckets; b++) {
              const i0 = Math.floor((b * windowed.length) / buckets);
              const i1 = Math.max(i0 + 1, Math.floor(((b + 1) * windowed.length) / buckets));
              let minPt = windowed[i0];
              let maxPt = windowed[i0];
              let minIdx = i0;
              let maxIdx = i0;
              let minV = Infinity;
              let maxV = -Infinity;
              for (let i = i0; i < Math.min(i1, windowed.length); i++) {
                const pt = windowed[i] as { v?: number };
                const v = typeof pt?.v === 'number' ? pt.v : 0;
                if (v < minV) { minV = v; minPt = pt; minIdx = i; }
                if (v > maxV) { maxV = v; maxPt = pt; maxIdx = i; }
              }
              if (minIdx <= maxIdx) {
                out.push(minPt);
                if (maxIdx !== minIdx) out.push(maxPt);
              } else {
                out.push(maxPt);
                out.push(minPt);
              }
            }
            return out;
          };

          const filterIds = Array.isArray(msg.nodeIds)
            ? new Set(msg.nodeIds.map(String))
            : null;
          const filteredNodes = filterIds ? nodes.filter(n => filterIds.has(n.id)) : nodes;
          const filteredEdges = filterIds
            ? edges.filter(e => filterIds.has(e.source) || filterIds.has(e.target))
            : edges;
          const nodeWaveforms = filteredNodes.map(n => {
            const rawVd = (n.data?.voltageData || n.data?.voltageData1) as unknown[] | undefined;
            const rawVd2 = n.data?.voltageData2 as unknown[] | undefined;
            const rawCur = n.data?.current_array as number[] | undefined;
            const rawTp = (n.data?.time_points || n.data?.timePoints) as number[] | undefined;
            const timeIdx = pickUniformTimeIndices(rawTp, maxPoints);
            const rawSeg = n.data?.segmentVoltageArrays as Record<string, number[]> | undefined;
            const segmentVoltageArrays = rawSeg
              ? Object.fromEntries(Object.entries(rawSeg).map(([k, arr]) => [k, sampleByIndices(arr, timeIdx, maxPoints)]))
              : undefined;
            const rawCount = Math.max(
              rawVd?.length ?? 0,
              rawVd2?.length ?? 0,
              rawCur?.length ?? 0,
              rawTp?.length ?? 0,
            );
            return {
              id: n.id,
              type: n.type,
              label: n.data?.label,
              voltage: n.data?.voltage,
              voltageData: decimatePwlEnvelope(rawVd),
              ...(rawVd2 && rawVd2.length > 0 ? { voltageData2: decimatePwlEnvelope(rawVd2) } : {}),
              current_array: sampleByIndices(rawCur, timeIdx, maxPoints),
              time_points: sampleByIndices(rawTp, timeIdx, maxPoints),
              ...(rawCount > 0 ? { rawSampleCount: rawCount, decimated: rawCount > maxPoints } : {}),
              segmentVoltages: n.data?.segmentVoltages,
              segmentVoltageArrays,
              logs: n.data?.logs,
            };
          });
          const edgeWaveforms = filteredEdges.map(e => {
            const rawTp = e.data?.time_points as number[] | undefined;
            const timeIdx = pickUniformTimeIndices(rawTp, maxPoints);
            return {
              id: e.id,
              source: e.source,
              target: e.target,
              current_array: sampleByIndices(e.data?.current_array as number[] | undefined, timeIdx, maxPoints),
              time_points: sampleByIndices(rawTp, timeIdx, maxPoints),
            };
          });
          return {
            maxPoints,
            ...(hasTimeWindow ? { tStart: tStartFilter, tEnd: tEndFilter } : {}),
            nodes: nodeWaveforms,
            edges: edgeWaveforms,
          };
        }

        case 'GET_SPECTRUM': {
          const targetId = typeof msg.nodeId === 'string'
            ? msg.nodeId
            : (typeof msg.outputNet === 'string' ? msg.outputNet : '');
          const wantedCh = Number((msg as Record<string, unknown>).channel) === 2 ? 2 : 1;
          const pickPts = (n: Node | undefined): { t?: number; v?: number }[] => {
            if (!n?.data) return [];
            const ch1 = n.data.voltageData1 as { t?: number; v?: number }[] | undefined;
            const ch2 = n.data.voltageData2 as { t?: number; v?: number }[] | undefined;
            const vd = n.data.voltageData as { t?: number; v?: number }[] | undefined;
            if (wantedCh === 2 && Array.isArray(ch2) && ch2.length > 4) return ch2;
            if (Array.isArray(ch1) && ch1.length > 4) return ch1;
            if (Array.isArray(ch2) && ch2.length > 4) return ch2;
            if (Array.isArray(vd) && vd.length > 4) return vd;
            return [];
          };
          const candidate = (targetId ? nodes.find(n => n.id === targetId) : undefined)
            ?? nodes.find(n => n.type === 'scope' && pickPts(n).length > 4)
            ?? nodes.find(n => pickPts(n).length > 4);
          if (!candidate) {
            return { ok: false, error: 'No node with transient waveform data found. Run a simulation first or attach a scope.' };
          }
          const rawPts = pickPts(candidate);
          const times: number[] = [];
          const vals: number[] = [];
          for (const pt of rawPts) {
            if (typeof pt?.t === 'number' && typeof pt?.v === 'number') {
              // Scope/speaker voltageData timestamps are in ms; convert to seconds for Hz FFT
              times.push(pt.t / 1000);
              vals.push(pt.v);
            }
          }
          const z0 = typeof msg.z0 === 'number' && msg.z0 > 0 ? msg.z0 : 50;
          const spec = computeSpectrum(times, vals, { z0 });
          if (!spec) {
            return { ok: false, error: 'Insufficient waveform samples for spectrum computation.' };
          }
          const maxBins = Math.max(16, Math.min(2048, Math.round(Number(msg.maxPoints) || 512)));
          const stride = Math.max(1, Math.ceil(spec.bins.length / maxBins));
          const sampledBins = spec.bins.filter((_, i) => i % stride === 0);
          const constellationResult = (typeof msg.carrierFreqHz === 'number' && msg.carrierFreqHz > 0 && typeof msg.symbolRateHz === 'number' && msg.symbolRateHz > 0)
            ? demodulateIQConstellation(times, vals, msg.carrierFreqHz, msg.symbolRateHz, msg.constellation ?? '16QAM')
            : undefined;
          return {
            ok: true,
            nodeId: candidate.id,
            z0,
            sampleRateHz: spec.sampleRateHz,
            binWidthHz: spec.binWidthHz,
            carrierFreqHz: spec.carrierFreqHz,
            carrierMagDbv: spec.carrierMagDbv,
            carrierPowerDbm: spec.carrierPowerDbm,
            noiseFloorDbm: spec.noiseFloorDbm,
            noiseFloorDbmHz: spec.noiseFloorDbmHz,
            snrDb: spec.snrDb,
            sfdrDb: spec.sfdrDb,
            thdPct: spec.thdPct,
            occupiedBwHz: spec.occupiedBwHz,
            bins: sampledBins,
            ...(constellationResult ? { constellation: constellationResult } : {}),
          };
        }

        case 'TOGGLE_PROBE':
          setProbeMode(!probeMode);
          return { ok: true, probeMode: !probeMode };

        case 'SET_NODES': {
          if (!Array.isArray(msg.nodes)) return { ok: false, error: 'nodes must be array' };
          const nextNodes = upgradeLegacyLabels(msg.nodes);
          p.current = { ...p.current, nodes: nextNodes };
          setNodes(nextNodes);
          clearStalePresetCard();
          return { ok: true };
        }

        /*
          One component, changed in place.

          The only way to alter a resistor used to be to send every node back
          through SET_NODES, which means reading the whole canvas, editing one
          field and writing it all back — and anything that changed in between
          (a simulation result, a component the user moved) is quietly
          overwritten by the stale copy. This touches the one node.

          `data` is merged rather than replaced: a component's data carries the
          simulation's output alongside its settings, and a caller sending
          `{ label: '10k' }` means to change the label, not to erase the
          waveform sitting next to it.
        */
        case 'UPDATE_COMPONENT': {
          // nodeId first: 'id' is also the request envelope's own key, and a
          // payload that carried one used to overwrite it.
          const id = msg.nodeId || msg.id;
          if (typeof id !== 'string' || !id) return { ok: false, error: 'id is required' };
          const updates = msg.updates;
          if (!updates || typeof updates !== 'object') {
            return { ok: false, error: 'updates must be an object of component fields' };
          }
          const existing = nodes.find(n => n.id === id);
          if (!existing) return { ok: false, error: `No component with id '${id}'` };
          if ('id' in updates) return { ok: false, error: "A component's id cannot be changed" };
          if ('type' in updates && updates.type !== existing.type) {
            return { ok: false, error: "A component's type cannot be changed in place — delete it and add the replacement, so its terminals and data match the new part" };
          }

          const { data: dataUpdates, ...nodeUpdates } = updates as Record<string, unknown>;
          const ALLOWED_NODE_KEYS = new Set([
            'position', 'type', 'selected', 'style', 'className', 'zIndex',
            'hidden', 'draggable', 'selectable', 'connectable', 'parentId', 'extent', 'expandParent',
          ]);
          const unknownTopKeys = Object.keys(nodeUpdates).filter(k => !ALLOWED_NODE_KEYS.has(k));
          if (unknownTopKeys.length > 0) {
            return {
              ok: false,
              error: `Unknown top-level key(s) in updates: ${unknownTopKeys.join(', ')}. Component settings belong inside updates.data (e.g. { data: { ${unknownTopKeys[0]}: ... } }).`,
            };
          }
          if ('position' in nodeUpdates) {
            const pos = nodeUpdates.position as Record<string, unknown> | null | undefined;
            if (
              !pos || typeof pos !== 'object' || Array.isArray(pos) ||
              typeof pos.x !== 'number' || !Number.isFinite(pos.x) ||
              typeof pos.y !== 'number' || !Number.isFinite(pos.y)
            ) {
              return {
                ok: false,
                error: "updates.position must be canvas coordinates { x: number, y: number }. To change a potentiometer's wiper setting, pass updates.data.position.",
              };
            }
          }
          if (dataUpdates !== undefined && (!dataUpdates || typeof dataUpdates !== 'object' || Array.isArray(dataUpdates))) {
            return { ok: false, error: 'updates.data must be an object of component fields' };
          }
          const applyUpdate = (nds: Node[]) => nds.map(n =>
            n.id === id
              ? {
                  ...n,
                  ...nodeUpdates,
                  data: dataUpdates && typeof dataUpdates === 'object'
                    ? { ...n.data, ...(dataUpdates as Record<string, unknown>) }
                    : n.data,
                }
              : n
          );
          // Keep p.current.nodes synchronously up to date so concurrent
          // UPDATE_COMPONENT / RUN_SIM / GET_STATE calls never race on a stale render.
          p.current = { ...p.current, nodes: applyUpdate(p.current.nodes) };
          setNodes(applyUpdate);
          return { ok: true, id };
        }

        /*
          The MCU presets, so a caller can start from a real part rather than
          assembling 36 pins by hand.
        */
        case 'LIST_MCU_PRESETS':
          return MCU_PRESETS.map(p => ({
            key: p.key,
            name: p.name,
            description: p.description,
            style: p.config.style,
            pinCount: p.config.pins.length,
            isSmd: p.config.isSmd,
            pins: p.config.pins.map(pin => pin.id),
          }));

        /*
          A microcontroller, defined outright: its pins, its package geometry
          and its program, in one call.

          UPDATE_COMPONENT can already merge an `mcuConfig` into a node's data,
          but doing it that way asks the caller to get three things right that
          are not obvious and fail quietly when they are wrong. The packageId
          has to be rewritten alongside the config, or the footprint resolver
          keeps milling the old package. The pin ids are the handles every wire
          is attached by, so renaming one strands its edge on a handle that no
          longer exists. And nothing validated the config at all: a repeated
          pinNumber puts two nets on one hole, a missing rowSpacingMm mills a
          dual-row part at the wrong pitch.

          So this call: starts from a preset or from what the node already has,
          applies pins/geometry/code over it, refuses a config that will not
          work and says why, writes the packageId to match, and reports any
          wire left dangling by a renamed pin.
        */
        case 'DEFINE_MCU': {
          const id = msg.nodeId || msg.id;
          if (typeof id !== 'string' || !id) return { ok: false, error: 'nodeId is required' };
          const existing = nodes.find(n => n.id === id);
          if (!existing) return { ok: false, error: `No component with id '${id}'` };
          if (existing.type !== 'mcu') {
            return {
              ok: false,
              error: `'${id}' is a ${existing.type}, not an mcu — a type cannot be changed in place, so add an mcu node and delete this one`,
            };
          }

          // A preset is a starting point, not a filter: pins and geometry are
          // applied over it, and any of them makes the part a custom one.
          let base: McuGeometryConfig;
          if (msg.presetKey !== undefined) {
            const preset = MCU_PRESETS.find(p => p.key === msg.presetKey);
            if (!preset) {
              return {
                ok: false,
                error: `Unknown presetKey '${msg.presetKey}'`,
                presetKeys: MCU_PRESETS.map(p => p.key),
              };
            }
            base = { ...preset.config, pins: preset.config.pins.map(p => ({ ...p })) };
          } else {
            base = getEffectiveMcuConfig(existing.data);
          }

          const geometry = (msg.geometry ?? {}) as Partial<McuGeometryConfig>;
          if (typeof geometry !== 'object' || Array.isArray(geometry)) {
            return { ok: false, error: 'geometry must be an object of McuGeometryConfig fields' };
          }
          if (msg.pins !== undefined && !Array.isArray(msg.pins)) {
            return { ok: false, error: 'pins must be an array of { id, label, type, side, pinNumber? }' };
          }
          const pins = (msg.pins ?? base.pins) as McuGeometryConfig['pins'];
          const customised = msg.pins !== undefined || Object.keys(geometry).length > 0;

          const config: McuGeometryConfig = {
            ...base,
            ...geometry,
            pins,
            pinCount: pins.length,
            presetKey: customised ? 'custom' : (msg.presetKey ?? base.presetKey),
          };

          const { errors, warnings } = validateMcuConfig(config);
          if (errors.length > 0) {
            return {
              ok: false,
              error: `mcuConfig is not usable: ${errors[0]}`,
              errors,
              warnings,
              pinSides: MCU_PIN_SIDES,
              pinTypes: MCU_PIN_TYPES,
              styles: MCU_PACKAGE_STYLES,
            };
          }

          const packageId = mcuPackageId(config);
          const pinIds = new Set(pins.map(p => p.id));
          const dangling = edges
            .filter(e =>
              (e.source === id && e.sourceHandle != null && !pinIds.has(e.sourceHandle)) ||
              (e.target === id && e.targetHandle != null && !pinIds.has(e.targetHandle))
            )
            .map(e => ({
              id: e.id,
              handle: e.source === id ? e.sourceHandle : e.targetHandle,
              otherEnd: e.source === id ? e.target : e.source,
            }));

          setNodes(nds => nds.map(n =>
            n.id === id
              ? {
                  ...n,
                  data: {
                    ...n.data,
                    mcuConfig: config,
                    packageId,
                    ...(typeof msg.code === 'string' ? { code: msg.code } : {}),
                    ...(typeof msg.label === 'string' ? { label: msg.label } : {}),
                  },
                }
              : n
          ));

          return {
            ok: true,
            id,
            presetKey: config.presetKey,
            style: config.style,
            pinCount: pins.length,
            packageId,
            pins: pins.map(p => p.id),
            warnings,
            // Named rather than counted: each one is a wire the caller now has
            // to re-attach, and it cannot do that without knowing which.
            danglingEdges: dangling,
          };
        }

        /*
          One component, removed, with the wires that ran to it.

          Deleting used to mean sending the whole canvas back through
          SET_NODES minus one entry — the same stale-copy problem
          UPDATE_COMPONENT exists to avoid, and worse here: dropping a part
          from that list leaves every wire that ran to it behind, dangling
          from a node that is no longer there. Those orphans still carry
          connectivity, so a board keeps routing to a part nobody can see.
        */
        case 'DELETE_COMPONENT': {
          // nodeId first, for the same reason UPDATE_COMPONENT does it.
          const raw = msg.nodeIds ?? msg.nodeId ?? msg.id;
          const ids = (Array.isArray(raw) ? raw : [raw])
            .filter((v): v is string => typeof v === 'string' && v.length > 0);
          if (ids.length === 0) {
            return { ok: false, error: 'nodeId (or nodeIds) is required' };
          }

          // Every id is checked before anything is removed: a request naming
          // one part that does not exist is a mistake worth reporting, not a
          // reason to half-apply the rest of it.
          const missing = ids.filter(id => !nodes.some(n => n.id === id));
          if (missing.length > 0) {
            return { ok: false, error: `No component with id ${missing.map(m => `'${m}'`).join(', ')}` };
          }

          const doomed = new Set(ids);
          const removedEdges = edges
            .filter(e => doomed.has(e.source) || doomed.has(e.target))
            .map(e => e.id);

          const applyDeleteNodes = (nds: Node[]) => nds.filter(n => !doomed.has(n.id));
          const applyDeleteEdges = (eds: Edge[]) => eds.filter(e => !doomed.has(e.source) && !doomed.has(e.target));
          p.current = {
            ...p.current,
            nodes: applyDeleteNodes(p.current.nodes),
            edges: applyDeleteEdges(p.current.edges),
          };
          setNodes(applyDeleteNodes);
          setEdges(applyDeleteEdges);
          clearStalePresetCard();
          return { ok: true, deleted: ids, removedEdges };
        }

        case 'SET_EDGES':
          if (!Array.isArray(msg.edges)) return { ok: false, error: 'edges must be array' };
          p.current = { ...p.current, edges: msg.edges };
          setEdges(msg.edges);
          return { ok: true };

        case 'UPLOAD_AUDIO': {
          const { nodeId, values, pwlData, sampleRate } = msg;
          if (!nodeId || typeof nodeId !== 'string') return { ok: false, error: 'nodeId is required' };
          const targetNode = p.current.nodes.find(n => n.id === nodeId);
          if (!targetNode) return { ok: false, error: `Node ${nodeId} not found` };
          if (targetNode.type !== 'microphone') {
            return { ok: false, error: `Node ${nodeId} is not a microphone (type: ${targetNode.type ?? 'unknown'})` };
          }
          let finalPwl: { t: number; v: number }[] | undefined;
          if (values !== undefined) {
            if (!Array.isArray(values)) {
              return { ok: false, error: 'values must be an array of finite numbers' };
            }
            if (sampleRate !== undefined && (typeof sampleRate !== 'number' || !Number.isFinite(sampleRate) || sampleRate <= 0)) {
              return { ok: false, error: 'sampleRate must be a positive finite number' };
            }
            const sr = sampleRate ?? 8000;
            for (let i = 0; i < values.length; i++) {
              if (typeof values[i] !== 'number' || !Number.isFinite(values[i])) {
                return { ok: false, error: `values[${i}] must be a finite number` };
              }
            }
            finalPwl = values.map((v: number, i: number) => ({ t: i / sr, v }));
          } else if (pwlData !== undefined) {
            if (!Array.isArray(pwlData)) {
              return { ok: false, error: 'pwlData must be an array of { t, v } points' };
            }
            for (let i = 0; i < pwlData.length; i++) {
              const pt = pwlData[i] as Record<string, unknown> | null | undefined;
              if (
                !pt || typeof pt !== 'object' ||
                typeof pt.t !== 'number' || !Number.isFinite(pt.t) || pt.t < 0 ||
                typeof pt.v !== 'number' || !Number.isFinite(pt.v)
              ) {
                return { ok: false, error: `pwlData[${i}] must be { t: non-negative finite number, v: finite number }` };
              }
            }
            finalPwl = pwlData as { t: number; v: number }[];
          }
          if (!finalPwl) {
            return { ok: false, error: 'Either values or pwlData array must be provided' };
          }
          const applyAudio = (nds: Node[]) => nds.map(n =>
            n.id === nodeId
              ? { ...n, data: { ...n.data, pwlData: finalPwl } }
              : n
          );
          p.current = { ...p.current, nodes: applyAudio(p.current.nodes) };
          setNodes(applyAudio);
          return { ok: true, nodeId, sampleCount: finalPwl.length };
        }

        case 'GET_SPEAKER_AUDIO': {
          const { nodeId, sampleRate, acCouple, normalize, voltageScale } = msg;
          if (!nodeId) return { ok: false, error: 'nodeId is required' };
          const node = nodes.find(n => n.id === nodeId);
          if (!node) return { ok: false, error: `Node ${nodeId} not found` };
          if (node.type !== 'speaker') return { ok: false, error: `Node ${nodeId} is not a speaker` };
          if (sampleRate !== undefined && (typeof sampleRate !== 'number' || !Number.isFinite(sampleRate) || sampleRate <= 0)) {
            return { ok: false, error: 'sampleRate must be a positive finite number' };
          }

          const voltageData = (node.data?.voltageData as { t: number; v: number }[]) || [];
          const sr = sampleRate ?? 8000;
          const isAc = acCouple !== undefined ? !!acCouple : !!node.data?.acCouple;
          const isNorm = normalize !== undefined ? !!normalize : !!node.data?.normalize;
          const vs = voltageScale !== undefined ? Number(voltageScale) : Number(node.data?.voltageScale ?? 5.0);

          const values = getSpeakerAudio(voltageData, sr, isAc, isNorm, vs);
          return {
            nodeId,
            sampleRate: sr,
            duration: voltageData.length > 0 ? (voltageData[voltageData.length - 1].t / 1000) : 0,
            values,
            voltageData
          };
        }

        case 'VALIDATE_CIRCUIT': {
          const targetNodes = Array.isArray(msg.nodes) ? msg.nodes : nodes;
          const targetEdges = Array.isArray(msg.edges) ? msg.edges : edges;
          const errors: string[] = [];
          const warnings: string[] = [];

          // A label written GND is the ground net too, so a circuit grounded
          // that way is grounded — warning about it would be wrong.
          const hasGround = targetNodes.some(
            n => n.type === 'ground' ||
              (nodeNetName(n.type, n.data) !== null && virtualNetPort(nodeNetName(n.type, n.data)!) === 'GND-global'),
          );
          if (!hasGround) {
            warnings.push('No Ground (GND) reference node found. SPICE simulations require at least one ground connection to prevent floating net errors.');
          }

          const nodeMap = new Map<string, Node>(targetNodes.map(n => [n.id, n]));

          targetEdges.forEach(e => {
            if (!nodeMap.has(e.source)) {
              errors.push(`Edge ${e.id} references missing source node: ${e.source}`);
            }
            if (!nodeMap.has(e.target)) {
              errors.push(`Edge ${e.id} references missing target node: ${e.target}`);
            }
          });

          let ercAdvisories: Advisory[] = [];
          let portToNet: Record<string, string> = {};
          if (errors.length === 0) {
            try {
              const targetDesignators = assignDesignators(targetNodes);
              const nameOf = (id: string) => {
                const n = nodeMap.get(id);
                if (!n) return id;
                const d = targetDesignators[id];
                const raw = typeof n.data?.label === 'string' ? n.data.label.trim() : '';
                if (!d) return raw || getNodeDefaultName(n.id, n.type ?? '');
                if (!raw || raw === d || raw === getNodeDefaultName(n.id, n.type ?? '')) return d;
                return `${d} (${raw})`;
              };
              const built = generateSpiceNetlist(
                targetNodes,
                targetEdges,
                { simLength: 1, simResolution: 'normal', analysis: { kind: 'op' } },
              );
              portToNet = built.portToNet;
              warnings.push(...findInvalidEdgeHandles(targetNodes, targetEdges, built.pins));
              ercAdvisories = runErc({
                nodes: targetNodes,
                pins: built.pins,
                portToNet: built.portToNet,
                nameOf,
              });
              for (const adv of ercAdvisories) {
                if (adv.id === 'erc:no-ground' && !hasGround) continue;
                const text = `${adv.title}: ${adv.detail}`;
                if (adv.severity === 'error') {
                  errors.push(text);
                } else {
                  warnings.push(text);
                }
              }
            } catch (e) {
              errors.push(e instanceof Error ? e.message : String(e));
            }
          }

          return {
            ok: errors.length === 0,
            hasGround,
            errors,
            warnings,
            advisories: ercAdvisories,
            portToNet,
            connectedEdgeCount: targetEdges.length,
            nodeCount: targetNodes.length,
          };
        }

        case 'LIST_PRESETS': {
          const userPresets = loadUserPresets();
          const allKeys = Array.from(new Set([...Object.keys(builtinPresets), ...Object.keys(userPresets)]));
          return allKeys;
        }

        case 'SAVE_PRESET': {
          const name = String(msg.name || '').trim();
          if (!name) return { ok: false, error: 'Missing name parameter' };
          const key = msg.key || nameToKey(name);
          const presetObj = {
            name,
            nodes: stripNodesForSave(nodes),
            edges: stripEdgesForSave(edges),
            recommendedSimLength: msg.recommendedSimLength,
            noteCard: msg.noteCard,
            // The board is milled with the trace width and clearance it was
            // routed for, so the CAM settings travel with the circuit — the
            // same as the in-app save. Leaving them off here meant an agent
            // re-saving a board silently dropped how it was set up to cut.
            pcbOptions: loadMachiningSettings(),
            // As does the routed board, so an agent saving a design does not
            // quietly throw away the layout the user has open.
            pcbLayout: loadLayoutSnapshot(),
          };
          // Pictured like a save by hand, so it sits in the circuit browser the
          // same way.
          const thumbnail = await captureCircuitThumb(nodes);
          addUserPreset(key, thumbnail ? { ...presetObj, thumbnail } : presetObj);
          if (takeLastWriteFailed()) return { ok: false, error: noRoomMessage(name) };
          return { ok: true, name, key };
        }

        case 'DELETE_PRESET': {
          const key = String(msg.key || '').trim();
          if (!key) return { ok: false, error: 'Missing key parameter' };
          removeUserPreset(key);
          return { ok: true, key };
        }

        case 'GET_SUMMARY': {
          const nodeSummaries = nodes.map(n => ({
            id: n.id,
            designator: designators?.[n.id],
            type: n.type,
            position: n.position,
            label: n.data?.label,
            value: n.data?.value,
          }));
          return {
            nodes: nodeSummaries,
            edges: edges.map(e => ({ id: e.id, source: e.source, target: e.target, sourceHandle: e.sourceHandle, targetHandle: e.targetHandle, label: e.label })),
            advisories: advisories ?? [],
            sweepableTargets: sweepableTargets ?? [],
            probePoints: probePoints ?? [],
            sweepSources: sweepSources ?? [],
          };
        }

        case 'SET_CIRCUIT': {
          if (!Array.isArray(msg.nodes) || !Array.isArray(msg.edges)) {
            return { ok: false, error: 'nodes and edges must both be arrays' };
          }
          const upgradedNodes = upgradeLegacyLabels(msg.nodes);
          const handleWarnings = findInvalidEdgeHandles(upgradedNodes, msg.edges);
          p.current = { ...p.current, nodes: upgradedNodes, edges: msg.edges, selectedPreset: '' };
          setNodes(upgradedNodes);
          setEdges(msg.edges);
          clearSelectedPreset?.();
          clearStalePresetCard();
          if (msg.runSim !== false) {
            const simOpts = (msg.simLength !== undefined || msg.simResolution !== undefined)
              ? { simLength: msg.simLength, simResolution: msg.simResolution }
              : undefined;
            // Pass empty initial conditions ({}) so stale .ic state from the
            // previous circuit cannot leak into newly assigned net numbers.
            const simRes = await runSimulation(upgradedNodes, {}, msg.edges, simOpts);
            if (simRes && typeof simRes === 'object') {
              const r = simRes as { nodes?: Node[]; edges?: Edge[]; advisories?: Advisory[] };
              if (Array.isArray(r.nodes) && Array.isArray(r.edges)) {
                p.current = {
                  ...p.current,
                  nodes: r.nodes,
                  edges: r.edges,
                  ...(Array.isArray(r.advisories) ? { advisories: r.advisories } : {}),
                };
              }
            }
            return {
              ok: true,
              ...(handleWarnings.length > 0 ? { warnings: handleWarnings } : {}),
              simResult: summarizeSimResult(simRes),
            };
          }
          return handleWarnings.length > 0 ? { ok: true, warnings: handleWarnings } : { ok: true };
        }

        case 'GET_NOTE_CARDS': {
          const getter = window._circuit_getNoteCards;
          return { ok: true, noteCards: getter ? getter() : [] };
        }

        case 'SET_NOTE_CARDS': {
          const setter = window._circuit_setNoteCards;
          if (!setter) return { ok: false, error: 'Note card state not available' };
          if (!Array.isArray(msg.noteCards)) return { ok: false, error: 'noteCards must be an array' };
          setter(msg.noteCards);
          return { ok: true };
        }

        /*
          A picture of the schematic.

          This used to make a canvas, fill it with the theme's background colour
          and return that — an agent asking to see the circuit got a blank sheet
          and no indication anything was missing, which is worse than no
          screenshot at all. The nodes are ordinary DOM, so photographing them
          means rasterising that DOM; html-to-image inlines the styles and
          serialises it through an SVG foreignObject.

          The frame is the CIRCUIT, not the viewport: what is panned into view is
          how a person happens to be looking at the canvas, and a screenshot that
          changed with the scroll position would be no use for checking a layout.
          Every component, every time, fitted to the image.
        */
        case 'SCREENSHOT': {
          const viewportEl = document.querySelector('.react-flow__viewport') as HTMLElement | null;
          if (!viewportEl) return { ok: false, error: 'React Flow canvas is not mounted' };
          if (nodes.length === 0) return { ok: false, error: 'The canvas is empty — there is nothing to photograph' };

          try {
            const bounds = getNodesBounds(nodes);
            // A hard cap keeps a sprawling board from producing a data URL too
            // large to travel back through the bridge.
            const width = Math.round(Math.min(2400, Math.max(320, bounds.width + PAD * 2)));
            const height = Math.round(Math.min(1800, Math.max(240, bounds.height + PAD * 2)));
            const dataUrl = await captureCircuit(nodes, { width, height });
            return { ok: true, dataUrl, width, height };
          } catch (e) {
            return { ok: false, error: String(e) };
          }
        }

        /**
         * The board as the CAM engine sees it, without going through the
         * export dialog. This exists because the only way to answer "why will
         * this net not route" or "which pad is pin 1 actually on" used to be
         * to import the layout code into a script and run it by hand - the
         * board was the one part of Volt an agent could not look at.
         *
         * Geometry is opt-in: pads and traces are the bulky fields and most
         * questions are answered by the placement, the nets and the unrouted
         * list alone.
         */
        case 'GET_PCB_LAYOUT': {
          if (nodes.length === 0) return { ok: false, error: 'The canvas is empty — there is no board to lay out' };
          const overrides = (msg.options ?? {}) as Partial<PcbOptions>;
          const result = await layoutForCircuitAsync(nodes, edges, overrides);
          if (result.error) return { ok: false, error: result.error };

          const wanted = String(msg.component || '').trim();
          const padsOf = (id: string) => result.pads.filter(p => p.componentId === id);

          const out: Record<string, unknown> = {
            ok: true,
            board: {
              widthMm: result.boardWidthMm,
              heightMm: result.boardHeightMm,
              originMm: result.boardOriginMm,
            },
            // The number to read first: 1 means every connection made it.
            completion: result.completion,
            counts: {
              components: result.components.length,
              nets: result.nets.length,
              pads: result.pads.length,
              drills: result.drills.length,
              traces: result.traces.length,
            },
            components: result.components.map(c => ({
              id: c.id,
              name: c.name,
              type: c.type,
              x: c.x,
              y: c.y,
              rotationDeg: c.rotationDeg,
              widthMm: c.widthMm,
              heightMm: c.heightMm,
              packageId: c.footprint.packageId,
              padCount: c.footprint.pads.length,
            })),
            nets: result.nets.map(n => ({
              id: n.id,
              name: n.name,
              isGround: n.isGround,
              ports: n.ports.map(port => port.key),
              traceCount: result.traces.filter(t => t.netId === n.id).length,
            })),
            // Every reason a board is not finished, in the order you want them:
            // what failed to route, what breaks a rule, what was adjusted.
            unrouted: result.unrouted,
            violations: result.violations,
            warnings: result.warnings,
            cycleTimeSec: result.cycleTimeSec,
            // The board as Mesh's enclosure builder reads it: pass this to
            // Mesh's SYNC_PCB_ENCLOSURE command (send_command) as `handoff`.
            meshHandoff: `#${encodeMeshPcbHandoff(
              layoutToMeshSpec(result, { ...DEFAULT_PCB_OPTIONS, ...loadMachiningSettings(), ...overrides })
            )}`,
          };

          if (msg.includePads) {
            out.pads = (wanted ? padsOf(wanted) : result.pads).map(p => ({
              componentId: p.componentId,
              handleId: p.handleId,
              pinNumber: p.pinNumber,
              netId: p.netId,
              x: p.x,
              y: p.y,
            }));
          }
          if (msg.includeTraces) {
            out.traces = result.traces.map(t => ({
              netId: t.netId,
              layer: t.layer ?? 'top',
              width: t.width,
              points: t.points,
            }));
          }
          return out;
        }

        /**
         * A picture of the board, rendered from whichever face was asked for.
         * A single-sided board is milled copper-up and assembled from the other
         * face, so the two views are mirror images and the wrong one will
         * happily look correct.
         */
        case 'GET_PCB_PREVIEW': {
          if (nodes.length === 0) return { ok: false, error: 'The canvas is empty — there is no board to photograph' };
          const rawView = msg.view === undefined ? 'copper' : String(msg.view);
          const VALID_VIEWS = new Set(['copper', 'component', 'bottom', 'composite']);
          if (!VALID_VIEWS.has(rawView)) {
            return {
              ok: false,
              error: `Unknown preview view '${rawView}'. Expected one of: copper, component, bottom, composite.`,
            };
          }
          const view = rawView as 'copper' | 'component' | 'bottom' | 'composite';
          const overrides = (msg.options ?? {}) as Partial<PcbOptions>;
          const result = await layoutForCircuitAsync(nodes, edges, overrides);
          if (result.error) return { ok: false, error: result.error };

          if ((view === 'bottom' || view === 'composite') && !result.svgBottomSide) {
            return {
              ok: false,
              error: `Preview view '${view}' requires a 2-layer board (pass options: { layers: 2 }).`,
            };
          }

          let svg =
            view === 'component'
              ? result.svgComponentSide
              : view === 'bottom'
                ? result.svgBottomSide!
                : view === 'composite'
                  ? (result.svgComposite ?? result.svg)
                  : result.svg;
          if (msg.padNumbers === false) svg = svg.replace(/<g class="pcb-pad-numbers"[\s\S]*?<\/g>\n/, '');

          // The SVG sizes itself to its container, so it has to be given
          // explicit pixels before a canvas will rasterise it at all.
          const pxPerMm = Math.max(2, Math.min(30, Number(msg.pxPerMm) || 12));
          const vw = result.boardWidthMm + result.boardOriginMm * 2;
          const vh = result.boardHeightMm + result.boardOriginMm * 2;
          const width = Math.round(Math.min(2000, vw * pxPerMm));
          const height = Math.round(Math.min(2000, vh * pxPerMm));
          const sized = svg.replace('width="100%" height="100%"', `width="${width}" height="${height}"`);

          try {
            const dataUrl = await new Promise<string>((resolve, reject) => {
              const img = new Image();
              img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) return reject(new Error('2D canvas is unavailable'));
                ctx.fillStyle = '#0b0f14';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);
                resolve(canvas.toDataURL('image/png'));
              };
              img.onerror = () => reject(new Error('The board SVG could not be rasterised'));
              img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(sized)))}`;
            });
            return { ok: true, dataUrl, width, height, view, completion: result.completion };
          } catch (e) {
            return { ok: false, error: String(e) };
          }
        }

        case 'LOAD_PRESET': {
          const name = String(msg.preset || '');
          if (loadPreset) { loadPreset(name); return { ok: true, preset: name }; }
          return { ok: false, error: 'loadPreset not available' };
        }

        // What send_command can ask: every command, the machine ones too.
        // tests/mcpCommandList.test.ts keeps SWITCH_COMMANDS equal to this
        // switch's case labels.
        case 'LIST_COMMANDS':
          return { ok: true, commands: [...new Set([...SWITCH_COMMANDS, ...Object.keys(machineHandlers)])].sort() };

        default:
          return { error: `Unknown command: ${cmd}. LIST_COMMANDS names every command this app takes.` };
      }
    };

    connect();
    return () => {
      dead = true;
      clearTimeout(retryTimer);
      ws?.close();
    };
  }, []);
}
