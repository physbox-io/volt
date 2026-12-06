import {
  ArmingGate,
  createMachineHandlers,
  describeMachine,
  describeResumePreview,
  gridOffPlaneMm,
  refuseWhileJobHoldsMachine,
  requireNumber,
  type ArmingState,
  cancelAgentJobOnDisarm,
  disarmWhenMachineStops,
} from '@physbox-io/machining';
import type { Edge, Node } from '@xyflow/react';
import { webSerialManager, type ProbeGrid } from './webSerialManager';
import type { PcbOptions } from './pcbExporter';
import { layoutForCircuit, layoutForCircuitAsync } from './pcbLayoutStore';
import { fetchMachineDevices } from './apiClient';
import { cloudAutosave } from './cloudDocuments';
import {
  bottomIsolationDepthMm,
  findMaterial,
  findTool,
  loadSelectedMaterialId,
  loadSelectedToolIds,
} from './pcbTooling';
import { boardProbeBounds, heightmapCoversBoard } from './boardLevelling';
import { loadMachiningSettings } from './storage';
import { pcbJobName, pcbRunSettings } from './pcbRunSettings';
import { runFromLineProblem } from './runFrom';

// ---------------------------------------------------------------------------
// Driving Volt's machine from MCP
// ---------------------------------------------------------------------------
//
// The command set and the arming gate are shared with Etch and Mesh. What is
// here is the part that is Volt's: milling the board that is on the canvas, and
// the checks that stand between an agent asking for that and a cutter moving.
//
// Those checks are the same ones the export dialog makes before its own Mill
// button will do anything. They are repeated here rather than shared with the
// dialog because the dialog can refuse by greying a button out and explaining
// itself on screen; an agent needs to be told, in a sentence it can act on.

/**
 * The gate. One per tab, because there is one machine.
 *
 * Disarming cancels whatever the agent had running. A window closed while a job
 * is streaming has to stop the job — otherwise "stop letting Claude move this"
 * would be a button that changes nothing until the next command, which is the
 * opposite of what someone reaching for it wants.
 */
export const machineArming = new ArmingGate({
  onDisarm: (reason) => cancelAgentJobOnDisarm(webSerialManager, reason),
});
disarmWhenMachineStops(webSerialManager, machineArming);

/** What the UI banner watches. */
export function subscribeToArming(listener: (state: ArmingState) => void): () => void {
  return machineArming.subscribe(listener);
}

/**
 * The canvas, as the bridge last saw it.
 *
 * The MCP handlers are built once and live as long as the tab, while the nodes
 * and edges are React state that changes under them. Rather than rebuild the
 * handlers on every render, the bridge keeps this pointed at the current
 * circuit — the same circuit the rest of the bridge's commands read.
 */
let currentCircuit: { nodes: Node[]; edges: Edge[] } = { nodes: [], edges: [] };

export function setCurrentCircuit(nodes: Node[], edges: Edge[]): void {
  currentCircuit = { nodes, edges };
}

/** The height map the export dialog last probed, stamped with the datum epoch it was taken on. */
let activeHeightmap: ProbeGrid | null = null;
let activeHeightmapDatumEpoch: number | undefined;

export function setActiveHeightmap(grid: ProbeGrid | null): void {
  activeHeightmap = grid;
  activeHeightmapDatumEpoch = grid ? webSerialManager.getState().datumEpoch : undefined;
}

function getValidActiveHeightmap(): ProbeGrid | null {
  if (!activeHeightmap) return null;
  if (webSerialManager.getState().datumEpoch !== activeHeightmapDatumEpoch) {
    activeHeightmap = null;
    return null;
  }
  return activeHeightmap;
}

function boardBounds(): { minX: number; minY: number; maxX: number; maxY: number } | null {
  const { nodes, edges } = currentCircuit;
  if (nodes.length === 0) return null;
  const result = layoutForCircuit(nodes, edges);
  if (result.error) return null;
  // Where the board actually sits: it starts `boardOriginMm` in from work zero,
  // past the profile cutter's margin and, double-sided, the registration pins.
  // Probing 0..width instead covered that margin and missed the far edge.
  return boardProbeBounds(result);
}

/**
 * Mills the board currently on the canvas.
 *
 * Every refusal below is a board that came out wrong, and each says what to do
 * rather than only what is missing — an agent that is told "completion is 0.82"
 * will helpfully mill 82% of a board, which is scrap.
 */
async function millCurrentBoard(args: Record<string, unknown>): Promise<{ summary: string }> {
  const { nodes, edges } = currentCircuit;
  if (nodes.length === 0) {
    throw new Error('The canvas is empty — there is no board to mill.');
  }

  const heightmap = getValidActiveHeightmap();
  const overrides = { ...((args.options ?? {}) as Partial<PcbOptions>) };
  // A map levels the top face only. The bottom of a double-sided board is cut
  // unlevelled, so it gets the depth that carries the full flatness allowance
  // rather than the one the map shaved down — as the export dialog does.
  {
    const planned = { ...loadMachiningSettings(), ...overrides };
    const tool = findTool(loadSelectedToolIds().isolation);
    const material = findMaterial(loadSelectedMaterialId());
    if (heightmap && planned.layers === 2 && overrides.bottomIsolationDepthZ === undefined && tool && material) {
      overrides.bottomIsolationDepthZ = bottomIsolationDepthMm(planned.isolationDepthZ, tool, material);
    }
  }
  const result = await layoutForCircuitAsync(nodes, edges, overrides);
  // The same merge `layoutForCircuit` makes internally: what the board was
  // actually laid out and cut with, for the archive.
  const options = { ...loadMachiningSettings(), ...overrides };
  if (result.error) throw new Error(result.error);

  // A board with a net that would not route is not a board. Milling it produces
  // one that is missing exactly the connections that were hardest to make, and
  // the failure is invisible until it is assembled and does not work.
  if (result.completion < 1) {
    throw new Error(
      `${result.unrouted.length} connection(s) could not be routed, so this board is not finished: ` +
        `${result.unrouted.map(u => `${u.netId} (${u.from} to ${u.to}): ${u.reason}`).join('; ')}. ` +
        'The board has one copper layer, so a net that has to cross another cannot be routed at ' +
        'all — place a `jumper` to fly it over, or move the part. Call circuit_get_pcb_layout for ' +
        'the detail. Milling it now would produce a board missing those connections.'
    );
  }

  // Errors only, as the Mill button refuses only errors: a warning is the
  // exporter saying what it compromised on, and refusing those made every
  // board with a note in it unmillable from a conversation. Each violation is
  // an object, so it is its message that is joined — joining the objects
  // themselves told the agent "[object Object]" and nothing it could fix.
  const errors = result.violations.filter(v => v.severity === 'error');
  if (errors.length > 0) {
    throw new Error(
      `The board has ${errors.length} design rule error(s): ` +
        `${errors.slice(0, 5).map(v => v.message).join('; ')}. Fix them before cutting.`
    );
  }

  const state = webSerialManager.getState();
  if (!state.connected) {
    throw new Error('No machine is connected. Connect one first.');
  }

  // The same refusal the Mill button makes. The isolation depth is shaved down
  // on the strength of a probed map, and the levelling is what buys back the
  // margin — so a job whose depth assumed a map that will not be applied cuts
  // traces too faint to isolate and misses the copper on the high spots.
  if (heightmap && !heightmapCoversBoard(heightmap, result)) {
    throw new Error(
      'The probed height map no longer covers this board, so it cannot be applied — but the ' +
        'isolation depth was calculated assuming it would be. Re-probe the surface ' +
        '(circuit_machine_probe_surface) before milling.'
    );
  }
  if (heightmap) {
    const offPlane = gridOffPlaneMm(heightmap);
    if (offPlane > 0.05) {
      throw new Error(
        `The loaded height map sits ${offPlane.toFixed(3)}mm off the work Z0 plane, so it no ` +
          'longer describes this setup. Re-probe the surface before milling.'
      );
    }
  }

  const gcode = webSerialManager.applyHeightmapToGcode(result.gcode, heightmap);
  const blocked = webSerialManager.jobBlockedReason(gcode);
  if (blocked) throw new Error(blocked);
  webSerialManager.setJobHeightmap(heightmap);
  await webSerialManager.startJob(gcode, {
    name: pcbJobName(cloudAutosave.getDocumentName()),
    // An agent never opens the CAM dialog, so the laminate is whatever was last
    // chosen there. It is a property of what is in the machine rather than of
    // this board, and recording it is the difference between a run that says
    // what it cut and one that says nothing.
    settings: pcbRunSettings({
      materialId: loadSelectedMaterialId(),
      options,
      result,
    }),
  });

  const levelled = heightmap
    ? options.layers === 2
      ? 'top face levelled against the probed height map, bottom face unlevelled'
      : 'levelled against the probed height map'
    : 'not levelled';
  return {
    summary:
      `Milling a ${result.boardWidthMm.toFixed(1)} x ${result.boardHeightMm.toFixed(1)}mm board: ` +
      `${result.components.length} components, ${result.traces.length} traces, ` +
      `${result.drills.length} drills, ${levelled}. ` +
      `Estimated ${Math.round(result.cycleTimeSec / 60)} minutes.`,
  };
}

/**
 * Probes the board surface and keeps the map for the next mill.
 *
 * Volt's own, rather than one of the shared verbs: the grid it produces is
 * checked against a set of rules that only mean anything for a copper-clad
 * board, and those live in the manager.
 */
async function probeBoardSurface(args: Record<string, unknown>): Promise<unknown> {
  const { nodes, edges } = currentCircuit;
  if (nodes.length === 0) throw new Error('There is no board on the canvas to probe.');
  const layout = await layoutForCircuitAsync(nodes, edges);
  const bounds = layout.error ? null : boardProbeBounds(layout);
  if (!bounds) throw new Error('There is no board on the canvas to probe.');

  const grid = await webSerialManager.probeSurfaceMesh({
    minX: bounds.minX,
    minY: bounds.minY,
    maxX: bounds.maxX,
    maxY: bounds.maxY,
    cols: typeof args.cols === 'number' ? args.cols : undefined,
    rows: typeof args.rows === 'number' ? args.rows : undefined,
  });
  setActiveHeightmap(grid);

  const zs = grid.points.flat().map(p => p.z);
  return {
    ok: true,
    cols: grid.gridX,
    rows: grid.gridY,
    spanMm: Math.max(...zs) - Math.min(...zs),
    // The number the depth budget is actually spent against.
    repeatabilityMm: grid.verifyDeviationMm,
  };
}

/**
 * Volt's full machine command set, keyed by the bridge command names.
 *
 * Built once. The shared handlers read the machine live, and the two things
 * that do change — the circuit and the height map — are pointed at from above.
 */
export function createVoltMachineHandlers(): Record<
  string,
  (args: Record<string, unknown>) => Promise<unknown>
> {
  const shared = createMachineHandlers({
    machine: webSerialManager,
    gate: machineArming,
    options: {
      runJob: millCurrentBoard,
      jobBounds: boardBounds,
      listDevices: async () => {
        const devices = await fetchMachineDevices();
        return devices.map(d => ({ id: d.deviceId, name: d.name, online: d.online }));
      },
    },
  });

  return {
    MACHINE_STATUS: shared.status,
    MACHINE_SETTINGS: shared.settings,
    MACHINE_LIST_DEVICES: shared.devices,
    MACHINE_ARM: shared.arm,
    MACHINE_DISARM: shared.disarm,
    MACHINE_CONNECT: shared.connect,
    MACHINE_DISCONNECT: shared.disconnect,
    MACHINE_JOG: shared.jog,
    MACHINE_HOME: shared.home,
    MACHINE_UNLOCK: shared.unlock,
    MACHINE_GOTO_ORIGIN: shared.goto_origin,
    MACHINE_ZERO_XY: shared.zero_xy,
    MACHINE_FRAME_JOB: shared.frame_job,
    MACHINE_TRIM: shared.trim,
    MACHINE_PAUSE: shared.pause,
    MACHINE_RESUME: shared.resume,
    MACHINE_CANCEL: shared.cancel,
    MACHINE_ESTOP: shared.estop,
    MILL_PCB: shared.run_job,

    /**
     * Sets work Z0 on the copper with the continuity clip, or on a touch plate.
     *
     * Volt's own rather than a shared verb, because the two surfaces mean
     * different things: a plate stops the tool one plate-thickness above the
     * copper, and passing the wrong thickness — or none — puts every cut in the
     * job out by that difference.
     */
    MACHINE_ZERO_Z: async (args: Record<string, unknown>) => {
      machineArming.requireArmed('zero_z');
      machineArming.noteAgentCommand('zero_z', args.touchPlateMm ? `plate=${args.touchPlateMm}` : 'on surface');
      // Checked rather than cast. `as number` is a compiler instruction and
      // nothing at run time: a `surfaceOffsetMm` of "0.1" would have been
      // coerced by the arithmetic downstream and put every cut in the job out
      // by a tenth, and one of "abc" would have reached the controller as
      // `ZNaN`. Refusing costs nothing here — the machine has not moved.
      const surfaceOffsetMm = requireNumber(args, 'surfaceOffsetMm', { default: 0 })!;
      const touchPlateMm = requireNumber(args, 'touchPlateMm');
      if (touchPlateMm !== undefined) {
        await webSerialManager.zeroZ(touchPlateMm, surfaceOffsetMm);
      } else {
        await webSerialManager.zeroZOnSurface(surfaceOffsetMm);
      }
      await webSerialManager.refreshPosition();
      return {
        ...describeMachine(webSerialManager, machineArming),
        // How far the two stabs of the probe disagreed: the machine's own
        // repeatability at the one place everything else is referenced to.
        zeroScatterMm: webSerialManager.getState().zeroZScatterMm,
      };
    },

    /**
     * Picks a board that stopped short back up from a line: the Run From panel.
     * `status.interruption` says where it stopped and suggests a line a little
     * before that. Starting from the top instead would recut every pass already
     * done at whatever Z0 is now.
     *
     * Returns once the stream is under way, like mill_pcb; refusals that come
     * before the first line — the travel of what is left, above all — are
     * reported here rather than lost.
     */
    MACHINE_RESUME_FROM_LINE: async (args: Record<string, unknown>) => {
      machineArming.requireArmed('resume_from_line');
      refuseWhileJobHoldsMachine(webSerialManager, 'resume from a line');
      const fromLine = requireNumber(args, 'fromLine') ?? null;
      const problem = runFromLineProblem(fromLine, webSerialManager.getState().totalLines || undefined);
      if (problem) throw new Error(problem);
      const refused = webSerialManager.startBlockedReason([]);
      if (refused) throw new Error(refused);
      machineArming.noteAgentCommand('resume_from_line', `line=${fromLine}`);
      const running = webSerialManager.runFromLine(fromLine!, { isLaser: false });
      const early = await Promise.race([
        running.then(() => null, (err: unknown) => (err instanceof Error ? err.message : String(err))),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 0)),
      ]);
      if (early) throw new Error(early);
      running.catch(() => { /* reported on the machine state as lastError */ });
      return { ...describeMachine(webSerialManager, machineArming), message: `Running from line ${fromLine}.` };
    },

    /** What a run from a line would send before the program picks up. Read-only, so never gated. */
    MACHINE_PREVIEW_RESUME: async (args: Record<string, unknown>) => {
      const fromLine = requireNumber(args, 'fromLine') ?? null;
      const problem = runFromLineProblem(fromLine, webSerialManager.getState().totalLines || undefined);
      if (problem) throw new Error(problem);
      return describeResumePreview(webSerialManager.previewRunFromLine(fromLine!));
    },

    MACHINE_PROBE_SURFACE: async (args: Record<string, unknown>) => {
      machineArming.requireArmed('probe_surface');
      refuseWhileJobHoldsMachine(webSerialManager, 'probe the surface');
      machineArming.noteAgentCommand('probe_surface');
      return probeBoardSurface(args);
    },
  };
}

const INTERNAL_TO_MCP_TOOL: Record<string, string> = {
  run_job: 'circuit_mill_pcb',
  frame_job: 'circuit_machine_frame_job',
  probe_surface: 'circuit_machine_probe_surface',
  resume_from_line: 'circuit_machine_resume_from_line',
  zero_xy: 'circuit_machine_zero_xy',
  zero_z: 'circuit_machine_zero_z',
  goto_origin: 'circuit_machine_goto_origin',
  jog: 'circuit_machine_jog',
  home: 'circuit_machine_home',
  unlock: 'circuit_machine_unlock',
  arm: 'circuit_machine_arm',
};

/**
 * Rewrites shared @physbox-io/machining error messages so Volt MCP callers
 * see exact `circuit_*` tool names and clear non-circular refusal wording.
 */
export function formatMachineError(cmd: string, message: string): string {
  if (cmd === 'MACHINE_ARM' && /not armed, so "arm" was refused/i.test(message)) {
    return 'The machine cannot be armed remotely by an agent — ask the person at the machine to click ARM in the app.';
  }
  let out = message.replace(/\bcall machine_connect\b/g, 'call circuit_machine_connect');
  out = out.replace(/so "([a-z_]+)" was refused/g, (_m, verb: string) => {
    const tool = INTERNAL_TO_MCP_TOOL[verb] ?? `circuit_machine_${verb}`;
    return `so "${tool}" was refused`;
  });
  return out;
}
