import { Suspense, lazy, useState, useCallback, useRef, useEffect, useMemo } from 'react';
import {
  applyNodeChanges,
  applyEdgeChanges,
  addEdge,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  ReactFlowProvider,
} from '@xyflow/react';
import '@xyflow/react/dist/style.css';

import { generateSpiceNetlist } from './utils/spice';
import { decodeServoAngle } from './utils/netlist/parts/servo';
import { readEndState } from './utils/simState';
import { parseEngValue } from './utils/engValue';
import { getEffectiveMcuConfig } from './utils/mcuConfig';
import { buildNetlistResultIndex, findNetGraph } from './utils/netlistResult';
import { isPhysical } from './utils/pcbNets';
import { isPortConnected } from './utils/graphTopology';
import {
  copySelection,
  duplicateSelection,
  pasteClipboard,
  rotateSelectedNodes,
  type ClipboardContents,
} from './utils/selectionEdit';
import { QuickAddPalette } from './components/QuickAddPalette';
import { assignDesignators, getNodeDefaultName } from './utils/nodeNaming';
import { createPortal } from 'react-dom';
import {
  buildShareLink,
  readShareLink,
  clearShareFragment,
  buildAccountShareLink,
  canShareViaAccount,
  shareTokenInUrl,
  readAccountShareLink,
  clearShareToken,
  ShareTooLargeError,
  type ShareLink,
} from './utils/shareLink';
import { revokeShare, isProRequired } from './utils/apiClient';
import { SIGN_IN_REQUESTED_EVENT, SIGNED_IN_EVENT, useSuiteDarkMode } from '@physbox-io/ui';
import { MachineStatusBar } from './components/MachineStatusBar';
import { JobInterruptions } from './components/JobInterruptions';
import { Play, Square, Trash2, Info, Menu, Settings, Save, Download, Upload, Undo, Redo, Crosshair, Sparkles, Sun, Moon, Zap, Activity, Hammer, PanelRight, Share2, Copy, Check, Gauge, Waves, SlidersHorizontal, Cable, FolderOpen, ChevronDown } from 'lucide-react';
import { firstBrowserTab, type CircuitBrowserTab } from './utils/recentCircuits';
import { watchForInterruptedJob } from './utils/jobRestore';
import { playbackTicker } from './utils/playbackTicker';
import { presets, DEFAULT_PRESET_KEY } from './utils/presets';
import { EdgePathProvider } from './components/AuraEdge';
import { UserProfileButton } from './components/UserProfileButton';
import { AgentMachineBanner } from './components/AgentMachineBanner';
import { JobCompleteNotice } from './components/JobCompleteNotice';
import { loadSettings, saveSettings, loadMachiningSettings, loadLayoutSnapshot, type CircuitPreset } from './utils/storage';
import { loadCamSetup } from './utils/pcbTooling';
import { cloudAutosave } from './utils/cloudDocuments';
import { usePresets } from './hooks/usePresets';
import { useCircuitHistory } from './hooks/useCircuitHistory';
import { useUnsavedWorkPrompt } from './hooks/useUnsavedWorkPrompt';
import { useNoteCards } from './hooks/useNoteCards';
import { useCircuitFile } from './hooks/useCircuitFile';
import { Logo } from './components/Logo';
import { Sidebar } from './components/Sidebar';
import { PropertiesPanel } from './components/PropertiesPanel';
import { FlowArea } from './components/FlowArea';
import { useHil } from './hooks/useHil';
import { useMeshLink } from './hooks/useMeshLink';
import { MeshLinkContext } from './components/meshLinkContext';
import { captureCavityFragment } from './utils/meshCavity';
import { readElectromech } from './utils/electromechReadouts';
import { CanvasStateProvider } from './components/canvasState';
import type { SpiceComplexResult, SpiceResult } from './types/simulation';
import type { PwlPoint } from './types/nodes';
import { runSketches, type PWLPoint } from './utils/mcu';
import { NumberInput } from '@physbox-io/ui';
import type { Advisory } from './types/advisories';
import { sortAdvisories } from './types/advisories';
import { runErc } from './utils/erc';
import { AC_DRIVE_TYPES, buildProbePoints } from './utils/probePoints';
import { estimateBjtCollectorCurrent, estimateDiodeCurrent, estimateZenerCurrent } from './utils/deviceModels';

const NETLIST_FIELDS = [
  'amplification', 'amplitude', 'bf', 'capacitance', 'code', 'coldR', 'currentLimit',
  'detentTorque', 'driverModel', 'dutyCycle', 'frequency', 'friction', 'gearRatio', 'holdingTorque', 'i2t',
  'inductance', 'inertia', 'isOpen', 'k', 'kp', 'kt', 'l_pri', 'l_pri_label', 'l_sec',
  'l_sec_label', 'label', 'lightLevel', 'lightSensitivity', 'loadTorque', 'mcuConfig',
  'microsteps', 'mode', 'photodiodeMode', 'pins', 'position', 'pwlData', 'r_dark',
  'rating', 'ratedCurrent', 'rdsOn', 'resistance', 'rotorTeeth', 'v_drop', 'voltage',
  'vto', 'waveform', 'windingL', 'windingR', 'shaftJoint', 'channel', 'gain', 'offset',
  'threshold', 'hysteresis', 'high', 'low',
  'driverModel', 'enclosure', 're', 'le', 'bl', 'mms', 'cms', 'rms', 'sd',
  'boxVolume', 'portLength', 'portRadius', 'boxLeakQ',
  'carrierFreqHz', 'scaledCarrierHz', 'signalLevelDbm', 'modFreqHz', 'modDepth',
  'freqDevHz', 'noiseFloorDbmHz', 'noiseEnabled', 'pathLossDb', 'sourceImpedanceOhm',
  'antennaType', 'antennaFreqHz', 'symbolRateHz', 'constellation', 'conversionLossDb',
  'z0', 'td', 'tdNs', 'minCapacitance', 'maxCapacitance', 'dcr', 'ic', 'model',
  'pdMode', 'fMin', 'fMax', 'divideN', 'vdd', 'fCenter', 'kvco', 'vcoWaveform', 'dcOffset',
  'outputStage', 'hysteresisMv', 'vHigh', 'regModel', 'vOut', 'vDropout', 'iLimit',
  'rOn', 'rOff', 'vThreshold', 'coilR', 'vPullIn', 'vDropOut', 'contactR', 'ctr', 'vLed',
  'vGateTrigger', 'iHoldMa', 'vClamp', 'bidirectional', 'modulus', 'vThresholdHigh',
  'vThresholdLow', 'manualMode', 'logicHigh', 'piezoMode', 'resonantFreq', 'capacitanceNf',
  'sensorMode', 'tapVoltage', 'tapTimeMs', 'vibrationFreq', 'minPulseMs', 'maxPulseMs',
  'thermistorType', 'r25', 'beta', 'temperatureC', 'darkCurrentNa', 'common', 'switchType',
  'polarized',
] as const;

function fingerprintPwl(pts: unknown[]): string {
  const n = pts.length;
  if (n === 0) return '0';
  const idxs = [0, n >> 2, n >> 1, (3 * n) >> 2, n - 1];
  const sample = idxs.map(i => {
    const p = pts[i] as { t?: number; v?: number } | undefined;
    return `${p?.t ?? ''}:${p?.v ?? ''}`;
  }).join(',');
  return `${n}:${sample}`;
}

function computeNetlistSignature(nodes: Node[], edges: Edge[]): string {
  const parts: string[] = [];
  for (const n of nodes) {
    parts.push(n.id, n.type ?? '');
    const d = n.data as Record<string, unknown> | undefined;
    for (const k of NETLIST_FIELDS) {
      const v = d?.[k];
      if (v === undefined) continue;
      if (k === 'pwlData' && Array.isArray(v)) {
        parts.push(k, fingerprintPwl(v));
      } else {
        parts.push(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
      }
    }
  }
  for (const e of edges) {
    parts.push(e.source, e.sourceHandle ?? '', e.target, e.targetHandle ?? '');
  }
  return parts.join('|');
}
import { checkComponentRatings } from './utils/powerRatings';
import {
  SpiceRunError,
  explainSpiceFailure,
  messagesFromError,
  summariseSpiceWarnings,
  type SpiceAnalysisKind,
} from './utils/simDiagnostics';
import { readOperatingPoint, computeRfLoadMetrics } from './utils/analysisResults';
import { unpackResult } from './utils/simTransfer';
import { withoutRunReadings, stripNodesForSave, stripEdgesForSave } from './utils/runReadings';
import { AdvisoryPanel } from './components/AdvisoryPanel';
import type { StepOverride, SweepParams } from './components/BodePanel';
import { parseVoltDeepLink, stripVoltDeepLinkSearch, START_TOUR_EVENT } from './utils/deepLink';
import { applyParameterValue, buildSweepableTargets } from './utils/parameterSweep';

const ExportPcbModal = lazy(() =>
  import('./components/ExportPcbModal').then(m => ({ default: m.ExportPcbModal }))
);
const DocsModal = lazy(() =>
  import('./components/DocsModal').then(m => ({ default: m.DocsModal }))
);
const BodePanel = lazy(() =>
  import('./components/BodePanel').then(m => ({ default: m.BodePanel }))
);
const AICopilotPanel = lazy(() => import('./components/AICopilotPanel'));
const CircuitBrowser = lazy(() =>
  import('./components/CircuitBrowser').then(m => ({ default: m.CircuitBrowser }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then(m => ({ default: m.SettingsModal }))
);
const NoteCardOverlay = lazy(() =>
  import('./components/NoteCardOverlay').then(m => ({ default: m.NoteCardOverlay }))
);
const ProbeTooltip = lazy(() =>
  import('./components/ProbeTooltip').then(m => ({ default: m.ProbeTooltip }))
);
const WelcomeTourOverlay = lazy(() =>
  import('./components/WelcomeTourOverlay').then(m => ({ default: m.WelcomeTourOverlay }))
);
const McpBridgeMount = lazy(() => import('./components/McpBridgeMount'));



let simulationWorker: Worker | null = null;
type SpiceRun<T> = { result: T; messages: string[] };
type PendingSim = {
  resolve: (res: SpiceRun<never>) => void;
  reject: (err: unknown) => void;
  timer?: ReturnType<typeof setTimeout>;
};
const pendingSimulations = new Map<string, PendingSim>();
const DEFAULT_WORKER_TIMEOUT_MS = 60_000;

const getSimulationWorker = () => {
  if (!simulationWorker) {
    simulationWorker = new Worker(new URL('./workers/simulation.worker.ts', import.meta.url), { type: 'module' });
    simulationWorker.onmessage = (evt) => {
      const { type, id, result, ok, error, messages } = evt.data;
      if (type === 'RESULT') {
        const pending = pendingSimulations.get(id);
        if (pending) {
          if (pending.timer !== undefined) clearTimeout(pending.timer);
          pendingSimulations.delete(id);
          if (ok) {
            pending.resolve({ result: unpackResult(result), messages: messages ?? [] } as SpiceRun<never>);
          } else {
            pending.reject(new SpiceRunError(error, messages));
          }
        }
      }
    };
    simulationWorker.onerror = (err) => {
      console.error("[SimulationWorker] General error:", err);
      terminateWorker();
    };
  }
  return simulationWorker;
};

const terminateWorker = (reason = "Simulation worker terminated.") => {
  if (simulationWorker) {
    simulationWorker.terminate();
    simulationWorker = null;
  }
  for (const pending of pendingSimulations.values()) {
    if (pending.timer !== undefined) clearTimeout(pending.timer);
    pending.reject(new SpiceRunError(reason, [reason]));
  }
  pendingSimulations.clear();
};

/**
 * One solve.
 *
 * `analysis` is what the netlist ends in, and the worker checks the plot it got
 * back against it — a circuit ngspice refuses resolves with the *previous*
 * run's data rather than rejecting, and only the analysis name tells the two
 * apart. `messages` is whatever the solver said on the way, which is empty on
 * almost every run and is the whole story on the ones where it is not.
 */
const runSimInWorker = <T = SpiceResult,>(
  netlist: string,
  analysis: SpiceAnalysisKind = 'tran',
  timeoutMs?: number,
): Promise<SpiceRun<T>> => {
  return new Promise((resolve, reject) => {
    const id = Math.random().toString(36).slice(2);
    const effectiveTimeoutMs = timeoutMs ?? DEFAULT_WORKER_TIMEOUT_MS;
    const entry: PendingSim = {
      resolve: resolve as (res: SpiceRun<never>) => void,
      reject,
    };
    if (effectiveTimeoutMs > 0 && Number.isFinite(effectiveTimeoutMs)) {
      entry.timer = setTimeout(() => {
        if (!pendingSimulations.has(id)) return;
        pendingSimulations.delete(id);
        // Synchronous WASM calls block the worker's event loop, so the only way
        // to abort a wedged solve is to terminate the worker from the main thread.
        terminateWorker('TIMED_OUT');
        reject(new SpiceRunError('TIMED_OUT', ['TIMED_OUT']));
      }, effectiveTimeoutMs);
    }
    pendingSimulations.set(id, entry);
    try {
      const worker = getSimulationWorker();
      worker.postMessage({ type: 'RUN', id, netlist, analysis, timeoutMs: effectiveTimeoutMs });
    } catch (err) {
      if (entry.timer !== undefined) clearTimeout(entry.timer);
      pendingSimulations.delete(id);
      reject(err);
    }
  });
};


/**
 * How a part is named in a warning: what it was renamed to, else the
 * designator the canvas gave it. A warning that says "node_17" is a warning
 * about a thing nobody can find on the schematic.
 */
const makeNameOf = (nodes: Node[]) => {
  const map = assignDesignators(nodes);
  const byId = new Map(nodes.map(n => [n.id, n]));
  return (nodeId: string) => {
    const node = byId.get(nodeId);
    const custom = node?.data?.name;
    if (typeof custom === 'string' && custom.trim()) return custom.trim();
    return map[nodeId] || getNodeDefaultName(nodeId, node?.type ?? '');
  };
};

export default function App() {
  // ── Initialise from localStorage (once, not on every render) ────────────────
  const [savedSettings] = useState(() => loadSettings());

  const [darkMode, toggleDarkMode] = useSuiteDarkMode('circuit_dark_mode');

  const initialPresetKey = useMemo(() => {
    const p = parseVoltDeepLink(window.location.search)?.preset;
    return p && presets[p] ? p : DEFAULT_PRESET_KEY;
  }, []);

  const [nodes, setNodes] = useState<Node[]>(() => presets[initialPresetKey].nodes);
  const [edges, setEdges] = useState<Edge[]>(() => presets[initialPresetKey].edges);
  const [isSimulating, setIsSimulating] = useState(false);
  const isSimulatingRef = useRef(false);
  useEffect(() => { isSimulatingRef.current = isSimulating; }, [isSimulating]);
  const [mcpActiveCount, setMcpActiveCount] = useState(0);
  const [isSpiceRunning, setIsSpiceRunning] = useState(false);
  const [simLength, setSimLength] = useState(() => {
    const val = savedSettings.simLength;
    return val === 0.05 ? 1.0 : (val ?? 1.0);
  });
  const [simResolution, setSimResolution] = useState<'normal' | 'high'>(savedSettings.simResolution ?? 'normal');
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  /** The circuit browser (open, examples), and the tab it is on. */
  const [browserTab, setBrowserTab] = useState<CircuitBrowserTab | null>(null);
  const [showAICopilot, setShowAICopilot] = useState(false);
  const [isPcbModalOpen, setIsPcbModalOpen] = useState(false);
  /**
   * Whether to show the machine dialog on its own, with no board panel behind
   * it. Set by the spanner in the status bar, which is pressed about the
   * machine rather than about the board; cleared by the print icon, which is
   * pressed about the board.
   */
  const [pcbModalOnMachine, setPcbModalOnMachine] = useState(false);
  const openMachineModal = useCallback(() => {
    setPcbModalOnMachine(true);
    setIsPcbModalOpen(true);
  }, []);
  /*
   * A resumed job brings back the window that mills it, with its live
   * progress, as Etch's Make panel does. Left as it is if it is already open,
   * in either mode.
   */
  const showMillWindow = useCallback(() => {
    if (isPcbModalOpen) return;
    setPcbModalOnMachine(false);
    setIsPcbModalOpen(true);
  }, [isPcbModalOpen]);
  // A job the last page left unfinished comes back in the mill window, on its Run From.
  useEffect(
    () =>
      watchForInterruptedJob(() => {
        setPcbModalOnMachine(false);
        setIsPcbModalOpen(true);
      }),
    []
  );

  const [showAura, setShowAura] = useState(savedSettings.showAura ?? false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(window.innerWidth > 1024);
  // A palette entry tapped on a touch device, waiting for FlowArea to place it
  // at the middle of the canvas. `seq` makes two taps of the same part two
  // distinct requests rather than one unchanged object the effect ignores.
  const [pickedPart, setPickedPart] = useState<{ type: string; label?: string; seq: number } | null>(null);
  const clearPickedPart = useCallback(() => setPickedPart(null), []);
  const readNoteCardRect = useCallback(
    () => document.querySelector('[data-note-card]')?.getBoundingClientRect() ?? null,
    [],
  );
  const selectedNode = useMemo(() => nodes.find(n => n.selected) ?? null, [nodes]);
  const selectedPhysicalCount = useMemo(
    () => nodes.filter(n => n.selected && isPhysical(n.type)).length,
    [nodes]
  );
  const [isPropertiesRequested, setIsPropertiesRequested] = useState(false);
  const isPropertiesOpen = isPropertiesRequested && selectedNode !== null;
  const [probeMode, setProbeMode] = useState(false);
  const [probeData, setProbeData] = useState<{
    netName: string;
    voltage: number;
    history?: number[];
    timePoints?: number[];
    maxV?: number;
    minV?: number;
    avgV?: number;
    x: number;
    y: number;
  } | null>(null);
  const simResultRef = useRef<{ portToNet: Record<string, string>; result: SpiceResult } | null>(null);

  /*
   * What the app has to say about the circuit, in three streams that share one
   * panel in the status bar.
   *
   * `checkAdvisories` is the rules and ratings check and belongs to the circuit
   * as drawn, so it survives a run being stopped. `runAdvisories` belongs to
   * the last solve and is cleared when a new one starts — a convergence
   * complaint about a circuit that has since been rewired is just noise.
   */
  const [ratingAdvisories, setRatingAdvisories] = useState<Advisory[]>([]);
  const [ratedSignature, setRatedSignature] = useState('');
  const [runAdvisories, setRunAdvisories] = useState<Advisory[]>([]);

  /*
   * The DC overlay: a second, independent solve.
   *
   * Nothing about Run changes when this is on. It is a `.op` of the same
   * circuit whose answers are painted onto the wires, so the quiescent voltages
   * can be read without scrubbing a transient waveform to find them.
   */
  const [dcMode, setDcMode] = useState(false);
  const [isBodeOpen, setIsBodeOpen] = useState(false);
  const [bodeStepMode, setBodeStepMode] = useState(false);
  const [initialConditions, setInitialConditions] = useState<Record<string, number>>({});
  
  const nodesRef = useRef(nodes);
  const edgesRef = useRef(edges);
  useEffect(() => { nodesRef.current = nodes; }, [nodes]);
  useEffect(() => { edgesRef.current = edges; }, [edges]);
  // Read from HIL callbacks that outlive the render they were created in, so it
  // is a ref rather than a dependency — written from an effect below, because a
  // write during render is a side effect React is entitled to run twice.
  const selectedPresetRef = useRef('');

  const { runningRef: hilRunningRef, start: startHil, stop: stopHil } = useHil({
    nodes, nodesRef, edgesRef, setNodes, selectedPresetRef, setInitialConditions, setRunAdvisories,
    solve: async (netlist, timeoutMs) => (await runSimInWorker(netlist, 'tran', timeoutMs)).result,
    onRunEnded: () => {
      setIsSimulating(false);
      setIsSpiceRunning(false);
    },
  });

  const meshLink = useMeshLink({
    nodesRef, edgesRef, setNodes, setRunAdvisories,
    solve: async (netlist, timeoutMs) => (await runSimInWorker(netlist, 'tran', timeoutMs)).result,
    onRunEnded: () => {
      setIsSimulating(false);
      setIsSpiceRunning(false);
    },
  });
  const meshLinkInfo = useMemo(
    () => ({ status: meshLink.status, channels: meshLink.channels, scene: meshLink.scene, read: meshLink.read }),
    [meshLink.status, meshLink.channels, meshLink.scene, meshLink.read],
  );

  const simSeqRef = useRef(0);

  const stopSimulation = () => {
    simSeqRef.current++;
    if (simInFlightRef.current) {
      terminateWorker('Simulation cancelled.');
    }
    setIsSimulating(false);
    setIsSpiceRunning(false);
    playbackTicker.stop();
    setProbeData(null);

    stopHil();
    meshLink.stop();

    setNodes(nds => nds.map(n => {
      if (n.type === 'led') {
        return { ...n, data: { ...n.data, brightness: 0, current_array: undefined, time_points: undefined } };
      }
      if (n.type === 'speaker' || n.type === 'piezo' || n.type === 'scope') {
        return { ...n, data: { ...n.data, voltageData: undefined } };
      }
      if (n.type === 'rgb_led') {
        return { ...n, data: { ...n.data, rBrightness: 0, gBrightness: 0, bBrightness: 0 } };
      }
      if (n.type === 'heltec_v4') {
        return { ...n, data: { ...n.data, isConnected: false } };
      }
      return n;
    }));
    setEdges(eds => eds.map(e => ({
      ...e,
      className: '',
      animated: false,
      data: { ...e.data, current_array: undefined, time_points: undefined }
    })));
  };

  /*
   * Before the presets and the file hooks, which tell it when the circuit was
   * loaded, saved or imported: its stack is what "unsaved" is measured against.
   */
  const { undo, redo, canUndo, canRedo, markLoaded, markSaved, markUnsaved, hasUnsavedWork } =
    useCircuitHistory({ nodes, edges, isSimulating, stopSimulation, setNodes, setEdges });
  useUnsavedWorkPrompt(hasUnsavedWork);

  const {
    selectedPreset,
    clearSelectedPreset,
    userPresets,
    loadPreset,
    isSaveDialogOpen,
    setIsSaveDialogOpen,
    saveDialogName,
    setSaveDialogName,
    savePreset,
    savePresetByName,
    saveError,
    deleteUserPreset,
    renamePreset,
    duplicatePreset,
    allPresets,
    applyPreset,
    currentCircuit,
  } = usePresets({ nodes, edges, setNodes, setEdges, setInitialConditions, setSimLength, stopSimulation, markLoaded, markSaved, markUnsaved, isSimulating, hasUnsavedWork, initialPreset: initialPresetKey });

  useEffect(() => {
    selectedPresetRef.current = selectedPreset;
  }, [selectedPreset]);
  // For Ctrl+O, which picks the browser's first tab from them.
  const userPresetsRef = useRef(userPresets);
  useEffect(() => { userPresetsRef.current = userPresets; }, [userPresets]);
  const closeBrowser = useCallback(() => setBrowserTab(null), []);

  const { noteCards, editingCardId, toggleEdit, toggleMinimize, updateMarkdown, closeCard, moveCard, addCard } = useNoteCards({ selectedPreset, userPresets });

  // Auto-close sidebar on small screens
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth <= 1024) {
        setIsSidebarOpen(false);
      } else {
        setIsSidebarOpen(true);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Defer SPICE simulation worker preload until idle so it doesn't compete with
  // initial paint; skip eager preload on constrained connections.
  useEffect(() => {
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conn?.saveData || conn?.effectiveType === '2g' || conn?.effectiveType === 'slow-2g') {
      return;
    }
    const preload = () => {
      try {
        const worker = getSimulationWorker();
        worker.postMessage({ type: 'INIT' });
      } catch (e) {
        console.error('[App] Failed to preload simulation worker:', e);
      }
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (w.requestIdleCallback) {
      const id = w.requestIdleCallback(preload, { timeout: 2500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = setTimeout(preload, 1500);
    return () => clearTimeout(timer);
  }, []);

  /*
   * Cloud auto-save.
   *
   * Below is the app's existing settings autosave — preferences, kept locally. This
   * is the circuit itself, which has never been persisted anywhere: presets are
   * saved on purpose, and closing the tab has always lost whatever was on the
   * canvas.
   *
   * Serialised in the same `CircuitPreset` shape `usePresets.savePreset` builds, so
   * an auto-saved circuit and a hand-saved one are the same thing — including the
   * CAM settings, because a board is milled with the trace width it was routed for.
   *
   * `cloudAutosave` does nothing unless the account is signed in with Pro, it
   * coalesces and debounces, and every local path is untouched — so nothing here is
   * load-bearing for keeping work.
   */
  useEffect(() => {
    const name = userPresets[selectedPreset]?.name?.replace(/^User:\s*/, '') || 'Untitled circuit';
    cloudAutosave.schedule(name, {
      name: `User: ${name}`,
      nodes: stripNodesForSave(nodes),
      edges: stripEdgesForSave(edges),
      pcbOptions: loadMachiningSettings(),
      // The routed board travels too. Laying one out is a search against the
      // clock, so it comes out worse on slower hardware — carrying it is what
      // lets a board be laid out on one machine and milled from another.
      pcbLayout: loadLayoutSnapshot(),
      // The bit and laminate behind the settings above, as the hand-save carries them.
      camSetup: loadCamSetup(),
      // Carried through for the same reason the hand-save carries it: a circuit
      // restored from the account should still explain itself.
      noteCard: userPresets[selectedPreset]?.noteCard,
    });
  }, [nodes, edges, selectedPreset, userPresets]);

  // ── Auto-save settings ──────────────────────────────────────────────────────
  useEffect(() => { saveSettings({ showAura }); }, [showAura]);
  useEffect(() => { saveSettings({ simResolution }); }, [simResolution]);
  useEffect(() => {
    if (simLength <= 0.05) return;
    const t = setTimeout(() => saveSettings({ simLength }), 500);
    return () => clearTimeout(t);
  }, [simLength]);

  const onNodesChange = useCallback(
    (changes: NodeChange[]) => setNodes((nds) => {
      // Block structural changes (add/remove) while a simulation is running: HIL in
      // particular caches things like the connected-pin Set on the assumption that
      // circuit topology doesn't change mid-run (see hilConnectedPinsCacheRef), and
      // removing a node out from under an in-flight netlist/portToNet mapping would
      // produce stale net references. Position/selection/dimension changes are still
      // allowed — those don't affect the netlist.
      const filtered = hilRunningRef.current || isSimulatingRef.current
        ? changes.filter(c => c.type !== 'remove')
        : changes;
      return applyNodeChanges(filtered, nds);
    }),
    [hilRunningRef]
  );
  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => setEdges((eds) => {
      const filtered = hilRunningRef.current || isSimulatingRef.current
        ? changes.filter(c => c.type !== 'remove')
        : changes;
      return applyEdgeChanges(filtered, eds);
    }),
    [hilRunningRef]
  );

  const onConnect = useCallback(
    (params: Connection) => {
      if (hilRunningRef.current || isSimulatingRef.current) return;
      const sourcePort = `${params.source}-${params.sourceHandle || 'out'}`;
      const targetPort = `${params.target}-${params.targetHandle || 'in'}`;
      if (isPortConnected(sourcePort, targetPort, nodes, edges)) {
        alert("Connection is redundant (these points are already electrically connected).");
        return;
      }
      setEdges((eds) => addEdge(params, eds));
    },
    [nodes, edges, hilRunningRef]
  );





  /** True while a solve is in flight, so live re-runs queue instead of piling up. */
  const simInFlightRef = useRef(false);
  const autoRerunTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSimOptsRef = useRef<{ simLength?: number; simResolution?: 'normal' | 'high' } | undefined>(undefined);

  const runSimulation = async (
    nodesOverride?: Node[],
    customICs?: Record<string, number>,
    edgesOverride?: Edge[],
    simOptions?: { simLength?: number; simResolution?: 'normal' | 'high'; maxTimestep?: number; uic?: boolean }
  ) => {
    const seq = ++simSeqRef.current;
    if (autoRerunTimerRef.current) {
      clearTimeout(autoRerunTimerRef.current);
      autoRerunTimerRef.current = null;
    }
    simInFlightRef.current = true;
    const activeEdges = edgesOverride || edges;
    const activeSimLength =
      typeof simOptions?.simLength === 'number' && Number.isFinite(simOptions.simLength) && simOptions.simLength > 0
        ? simOptions.simLength
        : simLength;
    const activeSimResolution: 'normal' | 'high' =
      simOptions?.simResolution === 'high' || simOptions?.simResolution === 'normal'
        ? simOptions.simResolution
        : simResolution;
    if (typeof simOptions?.simLength === 'number' && Number.isFinite(simOptions.simLength) && simOptions.simLength > 0 && simOptions.simLength !== simLength) {
      setSimLength(simOptions.simLength);
    }
    if ((simOptions?.simResolution === 'high' || simOptions?.simResolution === 'normal') && simOptions.simResolution !== simResolution) {
      setSimResolution(simOptions.simResolution);
    }
    lastSimOptsRef.current = { simLength: activeSimLength, simResolution: activeSimResolution };
    try {
      const baseNodes = nodesOverride || nodes;
      const currentNodes = baseNodes.map(n => n.type === 'mcu' ? { ...n, data: { ...n.data, state: undefined } } : n);
      setNodes(currentNodes);
      // A circuit bound to a linked Mesh scene runs in lock step with it until stopped.
      if (meshLink.wouldDrive(currentNodes)) {
        if (meshLink.runningRef.current) return { ok: true };
        setIsSpiceRunning(true);
        setIsSimulating(true);
        meshLink.start(currentNodes);
        return { ok: true };
      }
      const heltecNode = currentNodes.find(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false);
      if (heltecNode) {
        if (hilRunningRef.current) {
          // HIL pipeline is already active — starting a second one would double up
          // repl_input traffic to the device and stall both, so no-op instead.
          return { ok: true };
        }
        setIsSpiceRunning(true);
        setIsSimulating(true);
        if (!startHil(heltecNode)) {
          setIsSpiceRunning(false);
          setIsSimulating(false);
          return {
            ok: false,
            error: 'HIL_START_FAILED',
            diagnosis: { title: 'Hardware-in-the-Loop did not start', detail: 'Could not start the HIL session for the Heltec board.' },
          };
        }
        return { ok: true };
      }

      setIsSpiceRunning(true);
      setIsSimulating(true);
      // Whatever the last solve complained about was about the last circuit.
      setRunAdvisories([]);
      // Yield one frame so React paints the "SPICE Simulating" notice without adding 50ms latency.
      await new Promise(resolve => setTimeout(resolve, 0));
      if (seq !== simSeqRef.current) {
        return {
          ok: false,
          error: 'SUPERSEDED',
          diagnosis: { title: 'Simulation superseded', detail: 'A newer simulation run or circuit edit started before this solve began.' },
        };
      }

      const sketches = runSketches(currentNodes, activeSimLength);
      let mcuLogs = sketches.logs;
      const firstPass = generateSpiceNetlist(currentNodes, activeEdges, {
        simLength: activeSimLength,
        simResolution: activeSimResolution,
        mcuDrives: sketches.drives,
        initialConditions: customICs !== undefined ? customICs : initialConditions,
        maxTimestep: simOptions?.maxTimestep,
        uic: simOptions?.uic,
        autoOscillatorKick: true,
      });
      let netlist = firstPass.netlist;
      let portToNet = firstPass.portToNet;
      let netlistPins = firstPass.pins;
      
      const mcuNodes = currentNodes.filter(n => n.type === 'mcu');
      const needsTwoPass = mcuNodes.some(n => {
        const code = (n.data.code as string) || "pinMode('D0', 'OUTPUT');\nwhile(true) {\n  digitalWrite('D0', 1);\n  sleep(500);\n  digitalWrite('D0', 0);\n  sleep(500);\n}";
        return code.includes('Read');
      });

      const firstRun = await runSimInWorker(netlist);
      if (seq !== simSeqRef.current) {
        return {
          ok: false,
          error: 'SUPERSEDED',
          diagnosis: { title: 'Simulation superseded', detail: 'A newer simulation run or circuit edit started before this solve began.' },
        };
      }
      let result = firstRun.result;
      let runMessages = firstRun.messages;

      if (needsTwoPass) {
         const pass1Index = buildNetlistResultIndex(result);
         const mcuWaveforms: Record<string, Record<string, PWLPoint[]>> = {};
         for (const mcu of mcuNodes) {
           mcuWaveforms[mcu.id] = {};
           const mcuPins = getEffectiveMcuConfig(mcu.data).pins;
           for (const pin of mcuPins) {
             const pinId = pin.id;
             const net = portToNet[`${mcu.id}-${pinId}`];
             const graph = findNetGraph(result, net, pass1Index);
             if (graph) {
               mcuWaveforms[mcu.id][pinId] = graph.timestamps_ms.map((t: number, i: number) => ({
                 t, v: graph.voltage_levels[i]
               }));
             }
           }
         }
         
         // Pass 1 ran each sketch to the end of the run. Pass 2 replays the
         // same window against the inputs pass 1 measured, so it starts the
         // sketch again rather than resuming it a whole run later.
         for (const mcu of mcuNodes) mcu.data.state = undefined;
         const replay = runSketches(currentNodes, activeSimLength, mcuWaveforms);
         mcuLogs = replay.logs;
         const pass2 = generateSpiceNetlist(currentNodes, activeEdges, {
           simLength: activeSimLength,
           simResolution: activeSimResolution,
           mcuDrives: replay.drives,
           initialConditions: customICs !== undefined ? customICs : initialConditions,
           maxTimestep: simOptions?.maxTimestep,
           uic: simOptions?.uic,
           autoOscillatorKick: true,
         });
         netlist = pass2.netlist;
         portToNet = pass2.portToNet;
         netlistPins = pass2.pins;
         const secondRun = await runSimInWorker(netlist);
         if (seq !== simSeqRef.current) {
        return {
          ok: false,
          error: 'SUPERSEDED',
          diagnosis: { title: 'Simulation superseded', detail: 'A newer simulation run or circuit edit started before this solve began.' },
        };
      }
         result = secondRun.result;
         runMessages = secondRun.messages;
      }
      
      const resultIndex = buildNetlistResultIndex(result);
      const findGraph = (netName: string) => findNetGraph(result, netName, resultIndex);

      const updatedNodes = currentNodes.map(n => {
        const newNode: Node = { ...n };
        newNode.data = { ...newNode.data };
        
        const v1Net = portToNet[`${n.id}-in`] || portToNet[`${n.id}-pos`] || portToNet[`${n.id}-anode`] || portToNet[`${n.id}-c`];
        const v2Net = portToNet[`${n.id}-out`] || portToNet[`${n.id}-neg`] || portToNet[`${n.id}-gnd`] || portToNet[`${n.id}-cathode`] || portToNet[`${n.id}-e`];
        const v1G = findGraph(v1Net);
        const v2G = findGraph(v2Net) || (v1G ? { voltage_levels: new Array(v1G.voltage_levels.length).fill(0) } : null);
        
        if (n.type === 'voltage' || n.type === 'acvoltage' || n.type === 'signalgen') {
          const vBranch = findGraph(`i(v_${n.id})`);
          if (vBranch) {
            const curArr = vBranch.voltage_levels.map(v => Math.abs(v));
            newNode.data = { ...newNode.data, current_array: curArr, time_points: vBranch.timestamps_ms };
          }
        } else if (n.type === 'inductor') {
          const lBranch = findGraph(`i(l_${n.id})`);
          if (lBranch) {
            const curArr = lBranch.voltage_levels.map(v => Math.abs(v));
            newNode.data = { ...newNode.data, current_array: curArr, time_points: lBranch.timestamps_ms };
          }
        } else if (n.type === 'dcmotor') {
          const mBranch = findGraph(`i(l_${n.id}_p1)`);
          if (mBranch) {
            const curArr = mBranch.voltage_levels.map(v => Math.abs(v));
            newNode.data = { ...newNode.data, current_array: curArr, time_points: mBranch.timestamps_ms };
          }
        } else if (n.type === 'capacitor' && v1G && v2G) {
          const C = parseEngValue(String(n.data.label || '10u')) || 1e-5;
          const ts = v1G.timestamps_ms;
          const v1 = v1G.voltage_levels;
          const v2 = v2G.voltage_levels;
          const curArr = ts.map((_t, i) => {
            if (ts.length < 2) return 0;
            const i0 = i === 0 ? 0 : i - 1;
            const i1 = i === 0 ? 1 : i;
            const dtSec = (ts[i1] - ts[i0]) * 1e-3;
            if (!(dtSec > 0)) return 0;
            const dv = (v1[i1] - (v2[i1] || 0)) - (v1[i0] - (v2[i0] || 0));
            return Math.abs(C * (dv / dtSec));
          });
          newNode.data = { ...newNode.data, current_array: curArr, time_points: ts };
        } else if (n.type === 'fuse' && v1G && v2G) {
          const gGraph = findGraph(`int_${n.id}_g`);
          const curArr = v1G.voltage_levels.map((v, i) => {
            const dv = Math.abs(v - (v2G.voltage_levels[i] || 0));
            const g = gGraph ? Math.max(0, gGraph.voltage_levels[i] ?? 0) : (1 / 0.05);
            return dv * g;
          });
          newNode.data = { ...newNode.data, current_array: curArr, time_points: v1G.timestamps_ms };
        } else if (n.type === 'diode' && v1G && v2G) {
          const vf = Number(n.data.v_drop);
          const vDrop = Number.isFinite(vf) && vf > 0 ? vf : 0.7;
          const curArr = v1G.voltage_levels.map((v, i) => {
            const dv = v - (v2G.voltage_levels[i] || 0);
            return estimateDiodeCurrent(dv, vDrop);
          });
          newNode.data = { ...newNode.data, current_array: curArr, time_points: v1G.timestamps_ms };
        } else if (n.type === 'zener' && v1G && v2G) {
          const rawVz = Number(n.data.zenerVoltage ?? n.data.v_breakdown);
          const vz = (Number.isFinite(rawVz) && rawVz > 0 ? rawVz : parseEngValue(String(n.data.label || '5.1V'))) || 5.1;
          const curArr = v1G.voltage_levels.map((v, i) => {
            const dv = v - (v2G.voltage_levels[i] || 0);
            return estimateZenerCurrent(dv, vz);
          });
          newNode.data = { ...newNode.data, current_array: curArr, time_points: v1G.timestamps_ms };
        } else if (n.type === 'multimeter') {
          if (n.data.mode === 'current') {
            const currentGraph = findGraph(`i(v_ammeter_${n.id})`);
            if (currentGraph) {
              newNode.data = {
                ...newNode.data,
                current_array: currentGraph.voltage_levels.map(v => Math.abs(v)),
                time_points: currentGraph.timestamps_ms,
              };
            }
          } else if (v1G && v2G) {
            // Voltage mode has a 1G shunt — report real ~nA current, not V / 1k.
            const curArr = v1G.voltage_levels.map((v, i) => Math.abs(v - (v2G.voltage_levels[i] || 0)) / 1e9);
            newNode.data = { ...newNode.data, current_array: curArr, time_points: v1G.timestamps_ms };
          }
        } else if (n.type === 'npn' || n.type === 'pnp') {
          const vcG = findGraph(portToNet[`${n.id}-c`]);
          const vbG = findGraph(portToNet[`${n.id}-b`]);
          const veG = findGraph(portToNet[`${n.id}-e`]);
          const refG = vcG || vbG || veG;
          if (refG) {
            const len = refG.timestamps_ms.length;
            const curArr = new Array<number>(len);
            for (let i = 0; i < len; i++) {
              const vc = vcG ? (vcG.voltage_levels[i] ?? 0) : 0;
              const vb = vbG ? (vbG.voltage_levels[i] ?? 0) : 0;
              const ve = veG ? (veG.voltage_levels[i] ?? 0) : 0;
              curArr[i] = estimateBjtCollectorCurrent(n.type, n.data, vc, vb, ve);
            }
            newNode.data = { ...newNode.data, current_array: curArr, time_points: refG.timestamps_ms };
          }
        } else if (
          v1G && v2G &&
          n.type !== 'netlabel' && n.type !== 'powerrail' && n.type !== 'ground' &&
          n.type !== 'mountinghole' && n.type !== 'via' && n.type !== 'pinheader' &&
          n.type !== 'cutout' && n.type !== 'scope' && n.type !== 'sevenseg'
        ) {
          let R = 1000;
          if (n.type === 'resistor') {
            R = parseEngValue(String(n.data.label || '1k')) || 1000;
          } else if (n.type === 'potentiometer') {
            R = parseEngValue(String(n.data.label || '10k')) || 10000;
          } else if (n.type === 'speaker') {
            const imp = Number(n.data.impedance);
            R = Number.isFinite(imp) && imp > 0 ? imp : 8;
          } else if (n.type === 'switch') {
            const isOpen = n.data.isOpen !== false;
            R = isOpen ? 1e12 : 0.01; 
          } else if (n.type === 'led') {
            R = 100;
          }
          const curArr = v1G.voltage_levels.map((v, i) => Math.abs(v - (v2G.voltage_levels[i] || 0)) / (R || 1));
          newNode.data = { ...newNode.data, current_array: curArr, time_points: v1G.timestamps_ms };
        }

        // 2. Component-specific logic
        if (n.type === 'led') {
          const intNet = `int_led_${n.id}`;
          const anodeGraph = findGraph(portToNet[`${n.id}-anode`]);
          const intGraph = findGraph(intNet);
          let brightness = 0;
          let isExploded = !!n.data.isExploded;
          if (!isExploded && anodeGraph && intGraph) {
            const curArray = [];
            let maxI = 0;
            for (let i = 0; i < anodeGraph.timestamps_ms.length; i++) {
              const I = Math.abs(anodeGraph.voltage_levels[i] - intGraph.voltage_levels[i]); 
              curArray.push(I);
              if (I > maxI) maxI = I;
            }
            const max_allowed = Number(n.data.max_current || 20) / 1000;
            if (maxI > max_allowed * 1.5) isExploded = true;
            else if (maxI > 0.0005) brightness = Math.min(1, maxI / max_allowed);
            newNode.data = { ...newNode.data, brightness, isExploded, current_array: curArray, time_points: anodeGraph.timestamps_ms };
          }
        } else if (n.type === 'multimeter') {
          const calcRms = (arr: number[] | null): number => {
            if (!arr || arr.length === 0) return 0;
            let sum = 0;
            let count = 0;
            for (let i = 0; i < arr.length; i++) {
              const v = arr[i];
              if (typeof v === 'number' && !isNaN(v)) { sum += v * v; count++; }
            }
            return count > 0 ? Math.sqrt(sum / count) : 0;
          };
          if (n.data.mode === 'current') {
            const currentGraph = findGraph(`i(v_ammeter_${n.id})`);
            const valCurrent = currentGraph ? currentGraph.voltage_levels[currentGraph.voltage_levels.length - 1] : 0;
            const timePoints = currentGraph ? currentGraph.timestamps_ms : null;
            const cArr = currentGraph ? currentGraph.voltage_levels : null;
            newNode.data = {
              ...newNode.data,
              voltage: n.data.isRms && cArr ? calcRms(cArr) : valCurrent,
              voltage_array: cArr,
              time_points: timePoints
            };
          } else {
            const vPos = findGraph(portToNet[`${n.id}-pos`]);
            const vNeg = findGraph(portToNet[`${n.id}-neg`]);
            const valPos = vPos ? vPos.voltage_levels[vPos.voltage_levels.length - 1] : 0;
            const valNeg = vNeg ? vNeg.voltage_levels[vNeg.voltage_levels.length - 1] : 0;
            const timePoints = vPos ? vPos.timestamps_ms : (vNeg ? vNeg.timestamps_ms : null);
            const vArr = vPos && vNeg 
              ? vPos.voltage_levels.map((v, i) => v - (vNeg.voltage_levels[i] || 0))
              : (vPos ? vPos.voltage_levels : (vNeg ? vNeg.voltage_levels.map(v => -v) : null));
            newNode.data = { 
              ...newNode.data, 
              voltage: n.data.isRms && vArr ? calcRms(vArr) : (valPos - valNeg),
              voltage_array: vArr,
              time_points: timePoints
            };
          }
        } else if (n.type === 'scope') {
          const ch1 = findGraph(portToNet[`${n.id}-ch1`]);
          const ch2 = findGraph(portToNet[`${n.id}-ch2`]);
          const gnd = findGraph(portToNet[`${n.id}-gnd`]);
          let vd1: PwlPoint[] = [];
          let vd2: PwlPoint[] = [];
          if (ch1) vd1 = ch1.timestamps_ms.map((t, i) => ({ t, v: ch1.voltage_levels[i] - (gnd ? gnd.voltage_levels[i] : 0) }));
          if (ch2) vd2 = ch2.timestamps_ms.map((t, i) => ({ t, v: ch2.voltage_levels[i] - (gnd ? gnd.voltage_levels[i] : 0) }));
          newNode.data = { ...newNode.data, voltageData1: vd1, voltageData2: vd2 };
        } else if (n.type === 'speaker') {
          const graph = findGraph(portToNet[`${n.id}-in`]);
          const gnd = findGraph(portToNet[`${n.id}-gnd`]);
          let vd: PwlPoint[] = [];
          if (graph) vd = graph.timestamps_ms.map((t, i) => ({ t, v: graph.voltage_levels[i] - (gnd ? gnd.voltage_levels[i] : 0) }));
          newNode.data = { ...newNode.data, voltageData: vd };
        } else if (n.type === 'piezo') {
          const pos = findGraph(portToNet[`${n.id}-pos`]);
          const neg = findGraph(portToNet[`${n.id}-neg`]);
          const base = pos ?? neg;
          let vd: PwlPoint[] = [];
          if (base) {
            vd = base.timestamps_ms.map((t, i) => ({
              t,
              v: (pos ? pos.voltage_levels[i] : 0) - (neg ? neg.voltage_levels[i] : 0),
            }));
          }
          newNode.data = { ...newNode.data, voltageData: vd };
        } else if (n.type === 'servo') {
          const pwm = findGraph(portToNet[`${n.id}-pwm`]);
          const gnd = findGraph(portToNet[`${n.id}-gnd`]);
          if (pwm) {
            const pts: PwlPoint[] = pwm.timestamps_ms.map((t, i) => ({
              t,
              v: pwm.voltage_levels[i] - (gnd ? gnd.voltage_levels[i] : 0),
            }));
            const angle = decodeServoAngle(
              pts,
              Number(n.data.minPulseMs) || 1.0,
              Number(n.data.maxPulseMs) || 2.0,
            );
            if (angle !== null) {
              newNode.data = { ...newNode.data, servoAngleDeg: angle };
            }
          }
        } else if (n.type === 'rgb_led') {
          const safeId = n.id.replace(/[^a-zA-Z0-9_]/g, '_');
          const isCommonAnode = n.data.common === 'anode';
          const commonG = isCommonAnode ? findGraph(portToNet[`${n.id}-common`]) : null;
          const brightnessFor = (ch: 'r' | 'g' | 'b') => {
            const pinG = isCommonAnode ? commonG : findGraph(portToNet[`${n.id}-${ch}`]);
            const intG = findGraph(`int_rgb_${safeId}_${ch}`);
            if (!pinG || !intG || pinG.voltage_levels.length === 0) return 0;
            let maxI = 0;
            for (let i = 0; i < pinG.voltage_levels.length; i++) {
              const cur = Math.abs(pinG.voltage_levels[i] - (intG.voltage_levels[i] ?? 0));
              if (cur > maxI) maxI = cur;
            }
            return maxI > 0.0005 ? Math.min(1, maxI / 0.02) : 0;
          };
          newNode.data = {
            ...newNode.data,
            rBrightness: brightnessFor('r'),
            gBrightness: brightnessFor('g'),
            bBrightness: brightnessFor('b'),
          };
        } else if (n.type === 'antenna_tx') {
          const graph = findGraph(portToNet[`${n.id}-in`]);
          const gnd = findGraph(portToNet[`${n.id}-gnd`]);
          if (graph) {
            const volts = graph.voltage_levels.map((v, i) => v - (gnd ? gnd.voltage_levels[i] : 0));
            const r = Number(n.data.resistance) || 50;
            const x = Number(n.data.reactance) || 0;
            const rf = computeRfLoadMetrics(volts, r, x, 50);
            newNode.data = {
              ...newNode.data,
              rfPowerDbm: rf.powerDbm,
              rfPowerMw: rf.powerMw,
              vswr: rf.vswr,
              vPeak: rf.vPeak,
            };
          }
        } else if (n.type === 'mcu') {
          newNode.data.logs = mcuLogs[n.id];
        } else if (n.type === 'dcmotor' || n.type === 'stepper' || n.type === 'fuse') {
          const measured = readElectromech(n, result);
          if (measured) newNode.data = { ...newNode.data, ...measured };
        } else if (n.type === 'sevenseg') {
          const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
          const commonGraph = findGraph(portToNet[`${n.id}-common`]);
          const segmentVoltages: Record<string, number> = {};
          const segmentVoltageArrays: Record<string, number[]> = {};
          let timePoints: number[] = [];
          
          segs.forEach(s => {
            const segGraph = findGraph(portToNet[`${n.id}-${s}`]);
            if (segGraph) {
              if (timePoints.length === 0) timePoints = segGraph.timestamps_ms;
              const diffs = segGraph.voltage_levels.map((v, i) => v - (commonGraph ? commonGraph.voltage_levels[i] : 0));
              segmentVoltageArrays[s] = diffs;
              segmentVoltages[s] = diffs.length > 0 ? diffs[diffs.length - 1] : 0;
            } else {
              segmentVoltages[s] = 0;
              segmentVoltageArrays[s] = [];
            }
          });
          newNode.data = { ...newNode.data, segmentVoltages, segmentVoltageArrays, timePoints };
        }
        
        return newNode;
      });

      const updatedById = new Map(updatedNodes.map(n => [n.id, n]));
      setNodes(prev => prev.map(cur => {
        const solved = updatedById.get(cur.id);
        if (!solved) return cur;
        // Preserve any UI/display-only edits (e.g. scope vDiv/tDiv/showFFT, drag position)
        // that landed while the async SPICE solve was in flight.
        const curData = cur.data as Record<string, unknown>;
        return {
          ...cur,
          data: {
            ...solved.data,
            vDiv: curData.vDiv,
            tDiv: curData.tDiv,
            showFFT: curData.showFFT,
            showPeriod: curData.showPeriod,
            width: curData.width,
            height: curData.height,
            muted: curData.muted,
          },
        };
      }));
      simResultRef.current = { portToNet, result };

      /*
       * The checks, on the run that just finished.
       *
       * Deliberately after the canvas has been updated rather than before the
       * solve: the rules check needs the pin list the netlist was built from,
       * and the ratings check needs the currents the run produced. Neither of
       * them can stop or change a run, which is the point — the waveform is
       * still on screen, and this only says what it cost.
       */
      const nameOfUpdated = makeNameOf(updatedNodes);
      const nextRatingAdvisories = checkComponentRatings({
        nodes: updatedNodes,
        portToNet,
        result,
        nameOf: nameOfUpdated,
      });
      setRatingAdvisories(nextRatingAdvisories);
      setRatedSignature(computeNetlistSignature(updatedNodes, activeEdges));

      const warning = summariseSpiceWarnings(runMessages);
      const nextRunAdvisories: Advisory[] = warning
        ? [{
            id: 'run:warnings',
            severity: 'warning',
            title: 'The solver had something to say about this run',
            detail: warning,
          }]
        : [];
      setRunAdvisories(nextRunAdvisories);

      const nextErcAdvisories = runErc({
        nodes: updatedNodes,
        pins: netlistPins,
        portToNet,
        nameOf: nameOfUpdated,
      });
      const combinedAdvisories = sortAdvisories([
        ...nextRunAdvisories,
        ...nextErcAdvisories,
        ...nextRatingAdvisories,
      ]);

      const updatedEdges = activeEdges.map(e => {
        const srcNode = updatedNodes.find(n => n.id === e.source);
        const tgtNode = updatedNodes.find(n => n.id === e.target);
        const isScopeProbe = srcNode?.type === 'scope' || tgtNode?.type === 'scope';
        let curArr = isScopeProbe ? undefined : (srcNode?.data.current_array || tgtNode?.data.current_array);
        let tPts = isScopeProbe ? undefined : (srcNode?.data.time_points || tgtNode?.data.time_points);
        
        if (!curArr) {
          const netName = portToNet[`${e.target}-${e.targetHandle}`] || portToNet[`${e.source}-${e.sourceHandle}`];
          const vG = findNetGraph(result, netName);
          if (vG) {
            // High-impedance scope probes draw ~V / 10M; other logic/unattributed edges use 10k virtual impedance
            const virtualR = isScopeProbe ? 1e7 : 10000;
            curArr = vG.voltage_levels.map((v: number) => Math.abs(v) / virtualR);
            tPts = vG.timestamps_ms;
          }
        }

        return { 
          ...e, 
          data: { ...e.data, current_array: curArr, time_points: tPts } 
        };
      });
      setEdges(updatedEdges);
      
      // Save final voltages for initial conditions in subsequent interactive runs
      const nextICs = readEndState(result, customICs !== undefined ? customICs : initialConditions);
      setInitialConditions(nextICs);

      setIsSpiceRunning(false);
      playbackTicker.start(activeSimLength * 1000);
      
      return {
        ok: true,
        nodes: updatedNodes,
        edges: updatedEdges,
        portToNet,
        advisories: combinedAdvisories,
        ercAdvisories: nextErcAdvisories,
        ratingAdvisories: nextRatingAdvisories,
        runAdvisories: nextRunAdvisories,
        rawResult: result
      };
      
    } catch (e) {
      if (seq !== simSeqRef.current) {
        return {
          ok: false,
          error: 'SUPERSEDED',
          diagnosis: { title: 'Simulation superseded', detail: 'A newer simulation run or circuit edit started before this solve finished.' },
        };
      }
      console.error("Simulation failed:", e);
      setIsSpiceRunning(false);
      setIsSimulating(false);
      /*
       * A failed run used to end here, with a line in the console.
       *
       * The Play button clicked, the badge cleared, and nothing on the canvas
       * changed — which is indistinguishable from a circuit that simulates to
       * nothing. The reason ngspice gave is turned into the one thing most
       * likely to fix it and put where it can be read.
       */
      const explained = explainSpiceFailure(messagesFromError(e));
      const failAdvisory: Advisory = { id: 'run:failed', severity: 'error', ...explained };
      setRunAdvisories([failAdvisory]);
      const baseNodes = nodesOverride || nodes;
      let currentErc: Advisory[] = [];
      try {
        const { portToNet: ptn, pins } = generateSpiceNetlist(
          baseNodes, activeEdges, { simLength: activeSimLength, simResolution: activeSimResolution, analysis: { kind: 'op' } },
        );
        currentErc = runErc({ nodes: baseNodes, pins, portToNet: ptn, nameOf: makeNameOf(baseNodes) });
      } catch {
        // Ignore secondary ERC netlist failure when solver already failed.
      }
      return {
        ok: false,
        error: e instanceof Error ? e.message : String(e),
        diagnosis: explained,
        advisories: sortAdvisories([failAdvisory, ...currentErc]),
        ercAdvisories: currentErc,
      };
    } finally {
      if (seq === simSeqRef.current) {
        simInFlightRef.current = false;
      }
      // Values moved on while this solve was running; take the newest ones via
      // runSimulationRef so we never re-simulate a stale closure.
      if (rerunPendingRef.current) {
        rerunPendingRef.current = false;
        if (isSimulatingRef.current && !hilRunningRef.current) {
          setTimeout(() => void runSimulationRef.current(undefined, undefined, undefined, lastSimOptsRef.current), 0);
        }
      }
    }
  };

  /*
   * Back to t=0 with the circuit intact — Mesh's Reset, for a schematic.
   *
   * Stopping a run leaves its results painted on the canvas: node voltages, LED
   * brightness, scope traces, MCU logs and the per-edge currents. That is what
   * you want when you pause to read them, and wrong when you want a clean slate
   * — an agent inspecting the circuit after a stop cannot tell a stale waveform
   * from a fresh one. This strips exactly the fields the run writes and leaves
   * everything a person set.
   */
  const resetSimulation = () => {
    stopSimulation();
    setInitialConditions({});
    // Reset is a clean slate, and what the last run complained about belongs to
    // the last run. The rules check is not cleared: it is about the circuit as
    // drawn, which reset does not change.
    setRunAdvisories([]);
    setRatingAdvisories([]);
    setNodes(nds => nds.map(n => ({ ...n, data: withoutRunReadings(n.data as Record<string, unknown>, n.type) })));
    setEdges(eds => eds.map(e => {
      if (!e.data) return e;
      const { current_array: _ca, time_points: _tp, ...kept } = e.data as Record<string, unknown>;
      return { ...e, data: kept };
    }));
  };

  /*
   * Clear initial conditions on structural changes.
   *
   * Compared during render rather than cleared from an effect: the conditions
   * belong to a particular circuit, and from an effect the first render after a
   * part is added still carries the previous circuit's operating point — which
   * is what a re-run launched in that same frame would have solved from.
   */
  const structuralKey = `${nodes.length}:${edges.length}`;
  const [seenStructuralKey, setSeenStructuralKey] = useState(structuralKey);
  if (seenStructuralKey !== structuralKey) {
    setSeenStructuralKey(structuralKey);
    setInitialConditions({});
  }

  /*
   * `runSimulation` closes over most of this component, so it is a new function
   * on every render. A callback that named it as a dependency would be rebuilt
   * on every render too — and React Flow re-registers every node's handlers when
   * one is. Held here instead, and read at the moment it is called.
   */
  const runSimulationRef = useRef(runSimulation);
  useEffect(() => {
    runSimulationRef.current = runSimulation;
  });

  // Apply deep-link URL query parameters (`?preset=...&open=...&run=1`) once on mount.
  useEffect(() => {
    const link = parseVoltDeepLink(window.location.search);
    if (!link) return;
    if (link.preset) loadPreset(link.preset);
    if (link.tour) window.dispatchEvent(new CustomEvent(START_TOUR_EVENT));
    if (link.open === 'pcb') {
      setTimeout(() => {
        setPcbModalOnMachine(false);
        setIsPcbModalOpen(true);
      }, 60);
    } else if (link.open === 'bode') {
      setTimeout(() => {
        setBodeStepMode(false);
        setIsBodeOpen(true);
      }, 60);
    }
    if (link.run) {
      setTimeout(() => {
        setInitialConditions({});
        void runSimulationRef.current(undefined, {});
      }, 120);
    }
    window.history.replaceState(null, '', stripVoltDeepLinkSearch(window.location.href));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /*
   * Node data the netlist is actually built from.
   *
   * Listed rather than hashing the whole of `data` because the simulation
   * writes its results back onto the nodes — voltages, LED brightness, MCU pin
   * state — and a signature that included those would re-trigger on its own
   * output and never settle. Everything here is something a person sets; the
   * two fields the netlist reads that the run also writes, `pinVoltages` and
   * `state`, are deliberately absent.
   */
  const netlistSignature = useMemo(
    () => computeNetlistSignature(nodes, edges),
    [nodes, edges],
  );

  /*
   * Re-run while the simulation is up and someone is changing a value.
   *
   * Waiting for the mouse to come up makes a scrub feel disconnected from the
   * thing it is driving — the point of dragging a frequency is watching the
   * trace follow. A quarter of a second is short enough to track a drag and
   * long enough that a solve is not started for every pixel.
   *
   * Not a dependency on `isSimulating`: this fires on a change of values, and
   * having it fire on the run starting would re-solve the circuit that had just
   * been solved. HIL drives its own cadence over the wire and is left alone.
   */
  const rerunPendingRef = useRef(false);
  useEffect(() => {
    // A linked run reads values live each slice, so it needs no re-run either.
    if (!isSimulatingRef.current || hilRunningRef.current || meshLink.runningRef.current) return;
    const t = setTimeout(() => {
      autoRerunTimerRef.current = null;
      if (!isSimulatingRef.current || hilRunningRef.current || meshLink.runningRef.current) return;
      if (simInFlightRef.current) {
        // A solve is already running; take the newest values when it lands.
        rerunPendingRef.current = true;
        return;
      }
      void runSimulation(undefined, undefined, undefined, lastSimOptsRef.current);
    }, 250);
    autoRerunTimerRef.current = t;
    return () => {
      clearTimeout(t);
      if (autoRerunTimerRef.current === t) autoRerunTimerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netlistSignature]);

  /*
   * The circuit's shape, without solving it.
   *
   * An operating-point netlist built with the sketch left unrun: the cards are
   * thrown away and only the two by-products are kept — which port is on which
   * net, and the list of device terminals the builder asked for. Both are what
   * the rules check reads, and both are exact by construction, because they
   * come from the same function that writes the netlist rather than from a
   * second description of the same parts that could drift away from it.
   *
   * Keyed on the netlist signature, so it is rebuilt when the circuit changes
   * and not when a run writes its results back onto the nodes.
   */
  const topology = useMemo(() => {
    try {
      const { portToNet, pins } = generateSpiceNetlist(
        nodes, edges, { simLength, simResolution, analysis: { kind: 'op' } },
      );
      return { portToNet, pins };
    } catch {
      // A circuit the builder cannot describe is one the solver will complain
      // about in a moment, in better words than anything that could be said here.
      return { portToNet: {} as Record<string, string>, pins: [] };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [netlistSignature, simLength, simResolution]);

  /*
   * The rules check, on every edit rather than on every run.
   *
   * A floating pin is a fact about the drawing, so it is worth knowing before
   * anything is solved — that is what makes it a pre-flight check rather than a
   * post-mortem. It is a pure function of the circuit, so it is derived rather
   * than stored, and there is no way for it to be left showing an answer to a
   * circuit that has since been rewired.
   */
  const ercAdvisories = useMemo(
    () => runErc({ nodes, pins: topology.pins, portToNet: topology.portToNet, nameOf: makeNameOf(nodes) }),
    [nodes, topology],
  );

  /*
   * The ratings check belongs to a run, and the run belongs to a circuit. When
   * the circuit moves on, last run's dissipation figures are about a part that
   * may no longer carry that current — dropped during render for the same
   * reason the initial conditions above are.
   */
  if (ratedSignature !== netlistSignature) {
    setRatedSignature(netlistSignature);
    if (ratingAdvisories.length > 0) setRatingAdvisories([]);
  }

  const advisories = useMemo(
    () => sortAdvisories([...runAdvisories, ...ercAdvisories, ...ratingAdvisories]),
    [runAdvisories, ercAdvisories, ratingAdvisories],
  );

  /*
   * The DC overlay.
   *
   * A `.op` is one solve of one instant, so it is cheap enough to re-take as
   * values are scrubbed and there is nothing to play back. It writes only
   * `dcVoltage` onto one wire per net, which is a field the transient path
   * never reads and never clears, so the two overlays coexist rather than
   * taking turns.
   */
  const paintDcVoltages = useCallback((volts: Record<string, number> | null) => {
    const currentEdges = edgesRef.current;
    const portToNet = topology.portToNet;
    const byEdge = new Map<string, number | undefined>();
    const claimed = new Set<string>();
    if (volts) {
      // One chip per net. Every wire on a rail carries the same voltage, and a
      // number repeated down the length of it is not more information.
      for (const e of [...currentEdges].sort((a, b) => a.id.localeCompare(b.id))) {
        const net = portToNet[`${e.source}-${e.sourceHandle || 'out'}`]
          ?? portToNet[`${e.target}-${e.targetHandle || 'in'}`];
        if (!net || net === '0' || claimed.has(net)) continue;
        const v = volts[net.toLowerCase()];
        if (v === undefined) continue;
        claimed.add(net);
        byEdge.set(e.id, v);
      }
    }
    setEdges(eds => {
      let changed = false;
      const next = eds.map(e => {
        const want = byEdge.get(e.id);
        const have = (e.data as { dcVoltage?: number } | undefined)?.dcVoltage;
        if (want === have) return e;
        changed = true;
        return { ...e, data: { ...e.data, dcVoltage: want } };
      });
      return changed ? next : eds;
    });
  }, [setEdges, topology]);

  const dcSeqRef = useRef(0);
  useEffect(() => {
    // Turning the overlay off clears it from the toggle, not from here: this
    // effect exists to take a measurement, and wiping the canvas is something
    // the person did rather than something that fell out of a render.
    if (!dcMode || hilRunningRef.current) return;
    const seq = ++dcSeqRef.current;
    const t = setTimeout(async () => {
      try {
        const { netlist } = generateSpiceNetlist(
          nodesRef.current, edgesRef.current, { simLength, simResolution, analysis: { kind: 'op' } },
        );
        const { result } = await runSimInWorker<SpiceResult>(netlist, 'op', 20_000);
        if (seq !== dcSeqRef.current) return;
        paintDcVoltages(readOperatingPoint(result));
        setRunAdvisories(prev => (prev.some(a => a.id === 'dc:failed') ? prev.filter(a => a.id !== 'dc:failed') : prev));
      } catch (e) {
        if (seq !== dcSeqRef.current) return;
        paintDcVoltages(null);
        const explained = explainSpiceFailure(messagesFromError(e));
        setRunAdvisories(prev => [
          ...prev.filter(a => a.id !== 'dc:failed'),
          { id: 'dc:failed', severity: 'warning', title: `DC voltages: ${explained.title}`, detail: explained.detail },
        ]);
      }
    }, 200);
    return () => clearTimeout(t);
  }, [dcMode, netlistSignature, simLength, simResolution, paintDcVoltages, hilRunningRef]);

  /*
   * A small-signal sweep of the circuit as drawn.
   *
   * The chosen source is given a 1V AC magnitude and every other source keeps
   * its own card, which is what makes them contribute nothing — a source with
   * no AC magnitude has one of zero. So nothing about the circuit is edited to
   * take the measurement, and there is nothing to put back afterwards.
   */
  const runAcSweep = useCallback(async (params: SweepParams): Promise<SpiceComplexResult> => {
    const targetNodes = params.overrideStep
      ? applyParameterValue(
          nodesRef.current,
          params.overrideStep.nodeId,
          params.overrideStep.param,
          params.overrideStep.value,
        )
      : nodesRef.current;
    const { netlist } = generateSpiceNetlist(
      targetNodes,
      edgesRef.current,
      {
        simLength,
        simResolution,
        analysis: {
          kind: 'ac',
          sourceNodeId: params.sourceNodeId,
          fStart: params.fStart,
          fStop: params.fStop,
          pointsPerDecade: params.pointsPerDecade,
        },
      },
    );
    try {
      const { result } = await runSimInWorker<SpiceComplexResult>(netlist, 'ac', 30_000);
      return result;
    } catch (e) {
      const { title, detail } = explainSpiceFailure(messagesFromError(e));
      throw new Error(`${title}\n\n${detail}`, { cause: e });
    }
  }, [simLength, simResolution]);

  const runTransientStep = useCallback(async (overrideStep?: StepOverride): Promise<SpiceResult> => {
    const steppedNodes = overrideStep
      ? applyParameterValue(nodesRef.current, overrideStep.nodeId, overrideStep.param, overrideStep.value)
      : nodesRef.current;
    const cleanNodes = steppedNodes.map(n =>
      n.type === 'mcu' ? { ...n, data: { ...n.data, state: undefined } } : n,
    );
    const sketches = runSketches(cleanNodes, simLength);
    const { netlist } = generateSpiceNetlist(
      cleanNodes,
      edgesRef.current,
      { simLength, simResolution, mcuDrives: sketches.drives },
    );
    try {
      const { result } = await runSimInWorker<SpiceResult>(netlist, 'tran', 30_000);
      return result;
    } catch (e) {
      const { title, detail } = explainSpiceFailure(messagesFromError(e));
      throw new Error(`${title}\n\n${detail}`, { cause: e });
    }
  }, [simLength, simResolution]);

  const runOperatingPoint = useCallback(async (overrideStep?: StepOverride) => {
    const targetNodes = overrideStep
      ? applyParameterValue(nodesRef.current, overrideStep.nodeId, overrideStep.param, overrideStep.value)
      : nodesRef.current;
    const { netlist, portToNet, pins } = generateSpiceNetlist(
      targetNodes,
      edgesRef.current,
      { simLength, simResolution, analysis: { kind: 'op' } },
    );
    try {
      const { result, messages } = await runSimInWorker<SpiceResult>(netlist, 'op', 20_000);
      const voltages = readOperatingPoint(result);
      const portVoltages: Record<string, number> = {};
      for (const [port, net] of Object.entries(portToNet)) {
        if (net === '0') {
          portVoltages[port] = 0;
        } else {
          const v = voltages[net.toLowerCase()];
          if (v !== undefined) portVoltages[port] = v;
        }
      }
      const nameOf = makeNameOf(targetNodes);
      const erc = runErc({ nodes: targetNodes, pins, portToNet, nameOf });
      const warning = summariseSpiceWarnings(messages);
      const runAdv: Advisory[] = warning
        ? [{ id: 'op:warnings', severity: 'warning', title: 'The solver had something to say about this operating point', detail: warning }]
        : [];
      return {
        ok: true as const,
        voltages,
        portVoltages,
        portToNet,
        probePoints: buildProbePoints(pins, nameOf),
        advisories: sortAdvisories([...runAdv, ...erc]),
      };
    } catch (e) {
      const explained = explainSpiceFailure(messagesFromError(e));
      return {
        ok: false as const,
        error: `${explained.title}: ${explained.detail}`,
        diagnosis: explained,
      };
    }
  }, [simLength, simResolution]);

  const sweepSources = useMemo(() => {
    const nameOf = makeNameOf(nodes);
    return nodes
      .filter(n => AC_DRIVE_TYPES.has(n.type ?? ''))
      .map(n => ({ id: n.id, label: nameOf(n.id) }));
  }, [nodes]);

  const sweepableTargets = useMemo(
    () => buildSweepableTargets(nodes, makeNameOf(nodes)),
    [nodes],
  );

  /*
   * Where a sweep can be measured: one entry per net, named after a pin on it,
   * because "the output of U1" is how someone says which node they mean and
   * `N7` is not. Scope channels sort first — a scope on the canvas is someone
   * having already said where they are looking.
   */
  const probePoints = useMemo(
    () => buildProbePoints(topology.pins, makeNameOf(nodes)),
    [nodes, topology],
  );

  const selectNodeById = useCallback((nodeId: string) => {
    setNodes(nds => nds.map(n => (n.id === nodeId ? { ...n, selected: true } : n.selected ? { ...n, selected: false } : n)));
    setIsPropertiesRequested(true);
  }, [setNodes]);

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    if (node.type === 'switch') {
      setNodes((nds) => {
        const nextNodes = nds.map((n) => {
          if (n.id === node.id) {
            return { ...n, data: { ...n.data, isOpen: n.data.isOpen === false } };
          }
          return n;
        });
        
        // Auto-re-trigger simulation with the NEW state
        if (isSimulating) {
          setTimeout(() => runSimulationRef.current(nextNodes, initialConditions), 50);
        }
        return nextNodes;
      });
    }
  }, [setNodes, isSimulating, initialConditions]);



  /*
   * Canvas hotkeys.
   *
   * Placing and turning parts is most of a capture session, and every one of
   * those actions used to be a trip to the properties drawer and back. The
   * clipboard is this app's own — a React ref rather than the system
   * clipboard — so that copying a part cannot interfere with copying the value
   * out of a properties field, and pasting cannot try to make a circuit out of
   * whatever text happens to be on the system clipboard.
   */
  /*
   * Reference designators, numbered per letter across the whole canvas, so no
   * symbol can derive its own: R3 is R3 only relative to the other resistors.
   * Computed once here and read by the symbols through a context, and by the
   * properties panel and the board exporter directly.
   */
  const designators = useMemo(() => assignDesignators(nodes), [nodes]);

  const clipboardRef = useRef<ClipboardContents>({ nodes: [], edges: [] });
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);

  const rotateSelected = useCallback(() => {
    setNodes(nds => rotateSelectedNodes(nds));
  }, [setNodes]);

  const copySelected = useCallback(() => {
    clipboardRef.current = copySelection(nodesRef.current, edgesRef.current);
  }, []);

  const pasteClipboardNodes = useCallback(() => {
    if (isSimulatingRef.current) return;
    if (!clipboardRef.current.nodes.length) return;
    const next = pasteClipboard(nodesRef.current, edgesRef.current, clipboardRef.current);
    setNodes(next.nodes);
    setEdges(next.edges);
  }, [setNodes, setEdges]);

  const duplicateSelected = useCallback(() => {
    if (isSimulatingRef.current) return;
    const next = duplicateSelection(nodesRef.current, edgesRef.current);
    setNodes(next.nodes);
    setEdges(next.edges);
  }, [setNodes, setEdges]);

  const deleteSelected = useCallback(() => {
    if (isSimulatingRef.current) return;
    setNodes(nds => nds.filter(n => !n.selected));
    setEdges(eds => eds.filter(e => !e.selected));
  }, [setNodes, setEdges]);

  // Keyboard Shortcuts Handler (Undo / Redo / Delete / Deselect)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isMac = navigator.platform.toUpperCase().indexOf('MAC') >= 0;
      const isModifier = isMac ? e.metaKey : e.ctrlKey;

      // Ctrl/Cmd+S updates the open saved circuit, or asks for a name when there is
      // none; Ctrl/Cmd+Shift+S always asks. Caught even in a text field, where the
      // browser's own Ctrl+S would save the page as HTML.
      if (isModifier && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        const saved = selectedPreset ? userPresets[selectedPreset] : undefined;
        const name = saved ? saved.name.replace(/^User:\s*/, '') : '';
        if (saved && !e.shiftKey) {
          savePresetByName(name);
        } else {
          setSaveDialogName(name);
          setIsSaveDialogOpen(true);
        }
        return;
      }

      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) {
        return;
      }

      if (isModifier && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          if (canRedo) redo();
        } else {
          if (canUndo) undo();
        }
        return;
      }

      // The browser's own Ctrl+O would open a file as a page and leave the app.
      if (isModifier && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        setBrowserTab(firstBrowserTab(userPresetsRef.current));
        return;
      }

      if (isModifier && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        if (canRedo) redo();
        return;
      }

      if (isModifier && e.key.toLowerCase() === 'c') {
        copySelected();
        return;
      }

      if (isModifier && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        pasteClipboardNodes();
        return;
      }

      if (isModifier && e.key.toLowerCase() === 'd') {
        // The browser's own Ctrl+D bookmarks the page, which is never what it
        // means over a schematic.
        e.preventDefault();
        duplicateSelected();
        return;
      }

      if (!isModifier && !e.altKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        rotateSelected();
        return;
      }

      // The two launcher keys other schematic editors use: `/` because it is
      // one key, Shift+A because that is what it is in KiCad.
      if (!isModifier && !e.altKey && (e.key === '/' || (e.shiftKey && e.key.toLowerCase() === 'a'))) {
        e.preventDefault();
        setIsQuickAddOpen(true);
        return;
      }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        deleteSelected();
        return;
      }

      if (e.key === 'Escape') {
        setIsQuickAddOpen(false);
        if (probeMode) {
          setProbeMode(false);
          setProbeData(null);
        }
        setNodes(nds => nds.map(n => n.selected ? { ...n, selected: false } : n));
        setEdges(eds => eds.map(edge => edge.selected ? { ...edge, selected: false } : edge));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    deleteSelected, undo, redo, canUndo, canRedo, probeMode,
    rotateSelected, copySelected, pasteClipboardNodes, duplicateSelected,
    selectedPreset, userPresets, savePresetByName, setSaveDialogName, setIsSaveDialogOpen,
  ]);

  const { exportJson, importJson } = useCircuitFile({ nodes, edges, setNodes, setEdges, stopSimulation, markLoaded });

  /*
   * Sharing the circuit as a link.
   *
   * Volt could already hand artwork to Etch by link and had no way to hand a
   * circuit to a person. The only way to give someone a board was the JSON
   * file, which is a file: it goes in an email, not in a message, and the
   * person on the other end has to save it, find it and import it.
   */
  const [share, setShare] = useState<ShareLink | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareCopied, setShareCopied] = useState(false);
  const [shareTooBig, setShareTooBig] = useState<ShareTooLargeError | null>(null);
  const [shareBusy, setShareBusy] = useState(false);

  const copyShareLink = useCallback(async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
    } catch {
      // No clipboard on an insecure origin, and none in some embedded views.
      // The link is in a selectable field beside this for exactly that case.
      setShareCopied(false);
    }
  }, []);

  /**
   * Copies a link that opens this circuit in someone else's browser.
   *
   * `currentCircuit` is the same builder the save dialog uses, so a link, a
   * saved circuit and a cloud revision all carry the same thing — including
   * the board settings it was routed with. Nothing is uploaded: the circuit is
   * inside the link, which is why there is no account and nothing to expire.
   *
   * Copied as it is built rather than merely displayed: the reason anyone
   * presses this is to paste it somewhere, and a panel that shows kilobytes of
   * base64 and invites you to select it by hand is not a share button.
   */
  /** The circuit as it would be shared, built the same way the save builds it. */
  const circuitToShare = useCallback(
    () => currentCircuit((userPresets[selectedPreset] ?? allPresets[selectedPreset])?.name ?? 'Shared circuit'),
    [currentCircuit, userPresets, allPresets, selectedPreset]
  );

  const handleShare = useCallback(async () => {
    setShareError(null);
    setShareTooBig(null);
    setShareCopied(false);
    try {
      const link = await buildShareLink(circuitToShare());
      setShare(link);
      await copyShareLink(link.url);
    } catch (e) {
      setShare(null);
      /*
       * A circuit too big for a link is an ordinary outcome for a board with
       * firmware on it, not an error to apologise for — so it is kept apart
       * from a real failure. The panel turns it into the offer that solves it.
       */
      if (e instanceof ShareTooLargeError) setShareTooBig(e);
      else setShareError(e instanceof Error ? e.message : 'That circuit could not be made into a link.');
    }
  }, [circuitToShare, copyShareLink]);

  /**
   * Leaves the circuit with the account and copies the short link for it.
   *
   * Offered only after the link-sized route has failed. It is the heavier
   * option — it needs an account, and it puts a copy of the circuit on a server
   * — and offering it first would make an account look required for something
   * that almost never needs one.
   */
  const handleAccountShare = useCallback(async () => {
    setShareError(null);
    setShareBusy(true);
    try {
      const link = await buildAccountShareLink(circuitToShare());
      setShareTooBig(null);
      setShare(link);
      await copyShareLink(link.url);
    } catch (e) {
      setShareError(
        isProRequired(e)
          ? 'Sharing from your account needs PhysBox Pro.'
          : e instanceof Error
            ? e.message
            : 'That circuit could not be shared from your account.'
      );
    } finally {
      setShareBusy(false);
    }
  }, [circuitToShare, copyShareLink]);

  /*
   * Signing in was the answer to "this circuit is too big for a link", so the
   * share is finished off rather than leaving the panel sitting there with the
   * same button on it — the person already said what they wanted.
   */
  useEffect(() => {
    const done = (e: Event) => {
      if ((e as CustomEvent<{ reason?: string }>).detail?.reason !== 'share') return;
      void handleAccountShare();
    };
    window.addEventListener(SIGNED_IN_EVENT, done);
    return () => window.removeEventListener(SIGNED_IN_EVENT, done);
  }, [handleAccountShare]);

  /** Turns off a link that points at the account. A link with the circuit inside it cannot be recalled. */
  const handleStopSharing = useCallback(async (token: string) => {
    setShareBusy(true);
    const ok = await revokeShare(token);
    setShareBusy(false);
    if (!ok) {
      setShareError('That link could not be turned off. Try again in a moment.');
      return;
    }
    setShare(null);
    setShareCopied(false);
  }, []);

  /**
   * A circuit arriving by link — one this app made, from the share button.
   *
   * Declinable, and the fragment stays in the URL until it is accepted: it
   * replaces what is on the canvas, so "no" has to mean "not now" rather than
   * throwing the shared circuit away.
   */
  /**
   * Puts a shared circuit on the canvas, however the link carried it.
   *
   * Through `applyPreset`, the one sequence that applies a circuit to the app.
   * The link is taken out of the address bar only on a yes: there is nowhere to
   * put a shared circuit alongside the open one, so declining has to mean "not
   * now" rather than "thrown away".
   */
  const openSharedCircuit = useCallback((circuit: CircuitPreset): boolean => {
    const name = circuit.name?.replace(/^User:\s*/, '') || 'a shared circuit';
    if (
      nodes.length > 0 &&
      !window.confirm(
        `Open "${name}"?\n\n` +
          'This replaces the circuit on the canvas. Save it first if you want it back.\n' +
          'Cancel keeps it — the link stays in the address bar, so you can reload to open it later.'
      )
    ) {
      return false;
    }
    clearShareFragment();
    clearShareToken();
    applyPreset(circuit);
    return true;
  }, [nodes.length, applyPreset]);

  /**
   * A circuit arriving as a token — the account route, for circuits too big for
   * a link. It lands through `openSharedCircuit`, the same way a fragment does.
   */
  useEffect(() => {
    const token = shareTokenInUrl();
    if (!token) return;
    readAccountShareLink(token)
      .then((circuit) => openSharedCircuit(circuit))
      .catch((err) => {
        clearShareToken();
        setShareError(err?.message || 'That shared link could not be opened.');
      });
    // Once, on mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    readShareLink()
      .then((circuit) => {
        if (!circuit) return;
        const name = circuit.name?.replace(/^User:\s*/, '') || 'a shared circuit';
        void name;
        openSharedCircuit(circuit);
      })
      .catch((err) => {
        clearShareFragment();
        setShareError(err?.message || 'That link could not be read.');
      });
    // Once, on mount: opening the circuit takes the fragment out of the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A cavity Mesh measured, handed over unlinked: kept for the speaker inspector to apply.
  useEffect(() => { captureCavityFragment(); }, []);

  const mcpOnTransactionStart = useCallback(() => setMcpActiveCount(prev => prev + 1), []);
  const mcpOnTransactionEnd = useCallback(() => setMcpActiveCount(prev => Math.max(0, prev - 1)), []);

  /*
   * Memoised: the value is read by every symbol on the canvas, so a fresh object
   * on each render of App would re-render all of them for nothing.
   */
  const canvasState = useMemo(() => ({ isSimulating, simLength, showAura }), [isSimulating, simLength, showAura]);

  return (
    /*
      `h-dvh`, not `h-screen`: on a phone `100vh` is the viewport measured with
      the URL bar hidden, so the status bar along the bottom — probe toggle,
      duration, resolution — sat underneath the browser chrome and could not be
      reached. On a desktop the two are the same number.
    */
    <MeshLinkContext.Provider value={meshLinkInfo}>
    <CanvasStateProvider value={canvasState}>
    <div className={`flex flex-col h-dvh w-full transition-colors duration-200 ${darkMode ? 'dark bg-slate-950 text-slate-100' : 'bg-slate-50 text-slate-900'} font-sans overflow-hidden`}>
      {/*
        Below `lg` the bar wraps onto as many rows as it needs instead of
        squeezing everything onto one. Written as `max-lg:` overrides on top of
        the classes that were already here, so at desktop width this element
        carries exactly what it carried before.
      */}
      <header className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 md:px-6 py-1.5 flex items-center justify-between shadow-xs z-10 transition-colors max-lg:flex-wrap max-lg:justify-start max-lg:gap-y-1.5 max-lg:px-2">
        <div className="flex items-center gap-2 md:gap-4 min-w-0 max-lg:w-full">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-850 rounded-md lg:hidden text-slate-650 dark:text-slate-400 cursor-pointer"
            title="Toggle Menu"
          >
            <Menu size={20} />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <Logo />
            {/* The mark alone identifies the app on a phone; the wordmark,
                badge and tagline are the first thing to give up the width. */}
            <div className="hidden md:block">
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight text-slate-900 dark:text-white font-sans">
                  PhysBox: <span className="text-emerald-600 dark:text-emerald-400 font-normal">Volt</span>
                </h1>
                <span className="text-[10px] uppercase font-mono px-1.5 py-0.5 rounded bg-cyan-100 dark:bg-cyan-950/80 border border-cyan-200 dark:border-cyan-800/50 text-cyan-700 dark:text-cyan-300">
                  Circuit Studio
                </span>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">SPICE Simulation &amp; HIL Studio</p>
            </div>
          </div>
          <div className="h-6 w-px bg-slate-200 dark:bg-slate-800 hidden lg:block"></div>
          
          {/* Preset Selector */}
          <div data-tour="preset-picker" className="flex items-center min-w-0 max-lg:flex-1 bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700/60 shadow-inner">
            {/* The open circuit's name, and the way to every other one. A button
                rather than the <select> it replaced: that listed forty-odd
                examples and every saved circuit in one column, with no search. */}
            <button
              onClick={() => setBrowserTab(firstBrowserTab(userPresets))}
              className="flex items-center gap-1.5 min-w-0 lg:w-[16rem] max-lg:flex-1 px-2 py-1 rounded-md text-xs font-medium text-slate-700 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
              title="Open a circuit or an example (Ctrl+O)"
              aria-label="Open circuit"
            >
              <FolderOpen className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-slate-400" />
              <span className="truncate flex-1 text-left">
                {userPresets[selectedPreset]
                  ? `💾 ${userPresets[selectedPreset].name.replace(/^User:\s*/, '')}`
                  : presets[selectedPreset]?.name ?? 'Open a circuit…'}
              </span>
              <ChevronDown className="w-3 h-3 shrink-0 text-slate-400" />
            </button>
            {selectedPreset && userPresets[selectedPreset] && (
              <>
                <button
                  onClick={() => {
                    const name = userPresets[selectedPreset].name.replace(/^User:\s*/, '');
                    savePresetByName(name);
                  }}
                  className="flex items-center justify-center p-1 rounded-md text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors focus:outline-none cursor-pointer"
                  title={`Update circuit "${userPresets[selectedPreset].name.replace(/^User:\s*/, '')}"`}
                >
                  <Save className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => {
                    if (window.confirm(`Are you sure you want to delete the circuit "${userPresets[selectedPreset].name}"?`)) {
                      deleteUserPreset(selectedPreset);
                    }
                  }}
                  className="flex items-center justify-center p-1 rounded-md text-red-500 hover:bg-red-50 dark:hover:bg-red-950/50 transition-colors focus:outline-none cursor-pointer"
                  title={`Delete circuit "${userPresets[selectedPreset].name}"`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>
        </div>
        
        {/*
          Simulation, files and utilities. Below `lg` this takes a row of its
          own and wraps within it rather than dropping buttons: everything here
          is either a file operation or a simulation control, and deciding on
          the user's behalf that they won't want to export a netlist or mill a
          PCB from a phone is how a mobile layout ends up being a demo of the
          app rather than the app.
        */}
        <div className="flex items-center gap-2 md:gap-3 min-w-0 max-lg:w-full max-lg:flex-wrap max-lg:justify-between max-lg:gap-y-1.5">
          {/* Simulation Controller Block */}
          <div data-tour="sim-run" className="flex items-center shrink-0 bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700/60 shadow-inner">
            <button 
              onClick={() => { setInitialConditions({}); runSimulation(undefined, {}); }}
              disabled={isSimulating}
              className={`flex items-center justify-center gap-1.5 px-3 py-1 rounded-md font-semibold text-xs transition-all disabled:opacity-50 flex-shrink-0 cursor-pointer ${
                isSimulating
                  ? 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-500'
                  : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100'
              }`}
              title="Simulate"
            >
              <Play className="w-3 h-3 text-emerald-500 dark:text-emerald-400" />
              <span className="hidden md:inline">Run</span>
            </button>

            <button 
              onClick={stopSimulation}
              disabled={!isSimulating}
              className={`flex items-center justify-center gap-1.5 px-3 py-1 rounded-md font-semibold text-xs transition-all disabled:opacity-50 flex-shrink-0 cursor-pointer ${
                isSimulating
                  ? 'bg-red-500 hover:bg-red-650 text-white shadow-xs'
                  : 'hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-650 dark:text-slate-455'
              }`}
              title="Stop"
            >
              <Square className="w-3 h-3" />
              <span className="hidden md:inline">Stop</span>
            </button>
          </div>

          {/* Make: the same control, in the same place, in every PhysBox app. */}
          <div data-tour="make-btn" className="flex items-center shrink-0 bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700/60 shadow-inner">
            <button
              onClick={() => {
                setPcbModalOnMachine(false);
                setIsPcbModalOpen(true);
              }}
              className="flex items-center justify-center gap-1.5 px-3 py-1 rounded-md font-semibold text-xs hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-100 transition-all cursor-pointer"
              title="Lay out the board and mill it"
            >
              <Hammer className="w-3 h-3 text-amber-500 dark:text-amber-400" />
              <span className="hidden md:inline">Make</span>
            </button>
          </div>

          {/* Files & Actions Segmented Group */}
          <div className="flex items-center max-md:flex-1 max-md:min-w-0 max-md:overflow-x-auto max-md:[scrollbar-width:none] max-md:[&::-webkit-scrollbar]:hidden [&>*]:shrink-0 bg-slate-100 dark:bg-slate-800/80 p-0.5 rounded-lg border border-slate-200/80 dark:border-slate-700/60 shadow-inner">
            <button 
              onClick={() => {
                // Always "Save As": the disk icon beside the circuit's name is the one that
                // overwrites the selected preset in place.
                setSaveDialogName(
                  selectedPreset && userPresets[selectedPreset]
                    ? userPresets[selectedPreset].name.replace(/^User:\s*/, '')
                    : ''
                );
                setIsSaveDialogOpen(true);
              }}
              className="flex items-center justify-center p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-650 dark:text-slate-300 transition-colors focus:outline-none cursor-pointer"
              title="Save circuit as…"
            >
              <Save className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={deleteSelected}
              disabled={isSimulating}
              className="flex items-center justify-center p-1 rounded-md hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500 disabled:opacity-30 disabled:hover:bg-transparent transition-colors focus:outline-none cursor-pointer"
              title={isSimulating ? "Stop the simulation to edit the circuit." : "Delete Selected (Delete / Backspace)"}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={exportJson}
              className="flex items-center justify-center p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-650 dark:text-slate-300 transition-colors focus:outline-none cursor-pointer"
              title="JSON"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={importJson}
              className="flex items-center justify-center p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-655 dark:text-slate-300 transition-colors focus:outline-none cursor-pointer"
              title="Import JSON"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>

            {/* Share: a link with the circuit inside it. Next to the exports
                because it is one — the same circuit as the JSON file,
                addressed to a browser instead of a disk. */}
            <button
              onClick={handleShare}
              className="flex items-center justify-center p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-sky-600 dark:text-sky-400 transition-colors focus:outline-none cursor-pointer"
              title="Copy a share link — the circuit travels inside it"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={undo}
              disabled={!canUndo}
              className="flex items-center justify-center p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-655 dark:text-slate-300 disabled:opacity-30 disabled:hover:bg-transparent transition-colors focus:outline-none cursor-pointer"
              title="Undo (Ctrl+Z)"
            >
              <Undo className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={redo}
              disabled={!canRedo}
              className="flex items-center justify-center p-1 rounded-md hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-655 dark:text-slate-300 disabled:opacity-30 disabled:hover:bg-transparent transition-colors focus:outline-none cursor-pointer"
              title="Redo (Ctrl+Y)"
            >
              <Redo className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-5 w-px bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

          {/* Right Utilities (Dark Mode, Docs, Settings, Copilot, GitHub) */}
          <div className="flex flex-wrap items-center justify-end gap-1.5 max-sm:gap-1 md:gap-2 max-w-full">
            {/* Dark Mode Toggle */}
            <button
              onClick={toggleDarkMode}
              className="flex items-center justify-center w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus:outline-none flex-shrink-0 cursor-pointer shadow-xs"
              title={darkMode ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500 dark:text-indigo-400" />}
            </button>

            {/*
              Properties inspector — a permanent column at `lg`, a drawer below
              it, opened from here. The mirror of the components hamburger on
              the other end of the bar: one button for the palette going in, one
              for the inspector coming out. Disabled with nothing selected,
              because the inspector has nothing to show until then.
            */}
            <button
              onClick={() => setIsPropertiesRequested(!isPropertiesOpen)}
              disabled={!selectedNode}
              className={`lg:hidden flex items-center justify-center w-8 h-8 rounded-full border transition-colors focus:outline-none flex-shrink-0 cursor-pointer shadow-xs disabled:opacity-40 disabled:cursor-not-allowed ${
                isPropertiesOpen
                  ? 'bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950 dark:border-emerald-700 dark:text-emerald-400'
                  : 'border-slate-200 dark:border-slate-700 text-slate-650 dark:text-slate-300 bg-white dark:bg-slate-900'
              }`}
              title={selectedNode ? 'Properties' : 'Select a component to see its properties'}
            >
              <PanelRight className="w-4 h-4" />
            </button>

            {/* Docs (Info) */}
            <button
              onClick={() => setIsDocsOpen(true)}
              className="flex items-center justify-center w-8 h-8 rounded-full border border-indigo-200 dark:border-indigo-850 text-indigo-655 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/30 hover:bg-indigo-100 dark:hover:bg-indigo-900/40 transition-colors focus:outline-none flex-shrink-0 cursor-pointer shadow-xs"
              title="Documentation"
            >
              <Info className="w-4 h-4" />
            </button>

            {/* Settings */}
            <button
              onClick={() => setIsSettingsOpen(!isSettingsOpen)}
              className={`flex items-center justify-center w-8 h-8 rounded-full border transition-colors focus:outline-none flex-shrink-0 cursor-pointer shadow-xs ${
                isSettingsOpen 
                  ? 'bg-emerald-100 border-emerald-400 text-emerald-700 dark:bg-emerald-950 dark:border-emerald-700 dark:text-emerald-400' 
                  : 'border-slate-200 dark:border-slate-700 text-slate-650 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>

            {/* AI Copilot Expert */}
            <button
              onClick={() => setShowAICopilot(!showAICopilot)}
              className={`flex items-center justify-center w-8 h-8 rounded-full border transition-colors focus:outline-none flex-shrink-0 cursor-pointer shadow-xs ${
                showAICopilot 
                  ? 'bg-purple-100 border-purple-400 text-purple-750 dark:bg-purple-955 dark:border-purple-700 dark:text-purple-400' 
                  : 'border-purple-200 dark:border-purple-800 text-purple-655 dark:text-purple-450 bg-purple-50 dark:bg-purple-950/30 hover:bg-purple-100 dark:hover:bg-purple-900/40'
              }`}
              title="AI Copilot"
            >
              <Sparkles className="w-4 h-4" />
            </button>

            {/* Whether Claude may move the machine — see AgentMachineBanner */}
            <AgentMachineBanner />

            {/* User Profile & Cloud Sync */}
            <UserProfileButton />

            {/* GitHub link */}
            <a
              href="https://github.com/physbox-io/volt"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors focus:outline-none flex-shrink-0 cursor-pointer shadow-xs"
              title="View on GitHub"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.403 5.403 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65-.17.6-.22 1.23-.15 1.85v4"/><path d="M9 18c-4.51 2-5-2-7-2"/></svg>
            </a>
          </div>
        </div>
      </header>

      <div className="flex flex-1 relative min-h-0 overflow-hidden">
        <Sidebar
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          onPickPart={(type, label) => setPickedPart(prev => ({ type, label, seq: (prev?.seq ?? 0) + 1 }))}
          onAddNoteCard={addCard}
        />

        {isQuickAddOpen && (
          <QuickAddPalette
            onPick={(type, label) => setPickedPart(prev => ({ type, label, seq: (prev?.seq ?? 0) + 1 }))}
            onClose={() => setIsQuickAddOpen(false)}
          />
        )}
        
        {/* Floating Status Indicators */}
        <div className="absolute top-4 left-1/2 transform -translate-x-1/2 z-20 flex flex-col gap-2 pointer-events-none items-center">
          {isSpiceRunning && (
            <div className="bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800/80 px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-2.5 text-xs font-semibold backdrop-blur-md transition-all duration-300 pointer-events-auto">
              <div className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </div>
              <Activity className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="tracking-wide">SPICE Simulating</span>
            </div>
          )}
          {mcpActiveCount > 0 && (
            <div className="bg-white/90 dark:bg-slate-900/90 text-slate-800 dark:text-slate-100 border border-slate-200/80 dark:border-slate-800/80 px-3.5 py-1.5 rounded-full shadow-md flex items-center gap-2.5 text-xs font-semibold backdrop-blur-md transition-all duration-300 pointer-events-auto">
              <div className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </div>
              <Zap className="w-3.5 h-3.5 text-emerald-500 dark:text-emerald-400" />
              <span className="tracking-wide">MCP Active</span>
            </div>
          )}
        </div>

        <EdgePathProvider edges={edges}>
          <ReactFlowProvider>
            <FlowArea
            nodes={nodes} edges={edges}
            designators={designators}
            fitKey={selectedPreset}
            hasNoteCard={noteCards.length > 0}
            noteCardRect={readNoteCardRect}
            setNodes={setNodes} setEdges={setEdges}
            onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={onConnect}
            onNodeClick={onNodeClick}
            isSimulating={isSimulating}
            pickedPart={pickedPart}
            onPickedPartPlaced={clearPickedPart}
            probeMode={probeMode}
            onEdgeProbe={(edgeId: string, event: React.MouseEvent) => {
              if (!probeMode || !simResultRef.current) return;
              const { portToNet, result } = simResultRef.current;
              const edge = edges.find(e => e.id === edgeId);
              if (!edge) return;
              const srcPort = `${edge.source}-${edge.sourceHandle || 'out'}`;
              const netName = portToNet[srcPort] || 'unknown';
              // Find voltage
              let voltage = 0;
              let history: number[] = [];
              let timePoints: number[] = [];
              let maxV = 0;
              let minV = 0;
              let avgV = 0;
              if (result?.variableNames && result?.data) {
                const search = netName.toLowerCase();
                const idx = result.variableNames.findIndex((v: string) => v.toLowerCase() === search || v.toLowerCase() === `v(${search})`);
                if (idx !== -1 && result.data[idx]) {
                  const vals = result.data[idx].values;
                  voltage = vals[vals.length - 1];
                  history = vals;
                  maxV = Math.max(...vals);
                  minV = Math.min(...vals);
                  const sum = vals.reduce((a: number, b: number) => a + b, 0);
                  avgV = sum / vals.length;
                  
                  if (result.data[0]) {
                    timePoints = result.data[0].values.map((t: number) => t * 1000);
                  }
                }
              }
              setProbeData({ netName, voltage, history, timePoints, maxV, minV, avgV, x: event.clientX, y: event.clientY });
            }}
          />
        </ReactFlowProvider>
      </EdgePathProvider>
        {/* Dimmer behind the inspector drawer. Only exists below `lg`, where the
            inspector is an overlay; tapping the circuit puts it away. */}
        {isPropertiesOpen && selectedNode && (
          <div
            className="lg:hidden absolute inset-0 z-[105] bg-slate-950/30"
            onClick={() => setIsPropertiesRequested(false)}
          />
        )}
        {selectedNode && (
          <PropertiesPanel
            selectedNode={selectedNode}
            selectedPhysicalCount={selectedPhysicalCount}
            designator={designators[selectedNode.id]}
            setNodes={setNodes}
            setEdges={setEdges}
            isSimulating={isSimulating}
            runSimulation={(...args) => runSimulationRef.current(...args)}
            simLength={simLength}
            isOpen={isPropertiesOpen}
            onClose={() => setIsPropertiesRequested(false)}
          />
        )}
        {noteCards.length > 0 && (
          <Suspense fallback={null}>
            {noteCards.map(card => (
              <NoteCardOverlay
                key={card.id}
                card={card}
                isEditing={editingCardId === card.id}
                onToggleEdit={() => toggleEdit(card.id)}
                onToggleMinimize={() => toggleMinimize(card.id)}
                onMarkdownChange={(md) => updateMarkdown(card.id, md)}
                onClose={() => closeCard(card.id)}
                onMove={(x, y) => moveCard(card.id, x, y)}
              />
            ))}
          </Suspense>
        )}
        {showAICopilot && (
          <Suspense fallback={null}>
            <AICopilotPanel
              nodes={nodes}
              edges={edges}
              setNodes={setNodes}
              setEdges={setEdges}
              onClose={() => setShowAICopilot(false)}
            />
          </Suspense>
        )}
        {isPcbModalOpen && (
          <Suspense fallback={null}>
            <ExportPcbModal
              onClose={() => setIsPcbModalOpen(false)}
              nodes={nodes}
              edges={edges}
              machineOnly={pcbModalOnMachine}
            />
          </Suspense>
        )}
        {/* Share link report.

            Portalled to the body rather than rendered where it is used: the
            header is a stacking context of its own, so every z-index inside it
            is only a rank among its siblings and a note card at z-[100] sits on
            top of the panel whatever number it carries. z-[105] puts it above
            the cards and below the dialogs.

            The link is in a selectable field as well as on the clipboard: a
            clipboard write is refused on an insecure origin, and a share button
            that silently did nothing is indistinguishable from one that
            worked. */}
        {(share || shareError || shareTooBig) &&
          createPortal(
            <div className="fixed top-16 right-4 max-lg:top-1/2 max-lg:right-1/2 max-lg:translate-x-1/2 max-lg:-translate-y-1/2 z-[105] w-[28rem] max-w-[90vw] p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl text-xs">
              <div className="flex items-start justify-between gap-3">
                <p className="font-bold text-slate-800 dark:text-slate-100">
                  {shareTooBig
                    ? 'This circuit is too big to put in a link'
                    : shareError
                      ? 'This circuit could not be shared as a link'
                      : shareCopied
                        ? 'Link copied'
                        : 'Share link'}
                </p>
                <button
                  onClick={() => {
                    setShare(null);
                    setShareError(null);
                    setShareTooBig(null);
                  }}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-white font-bold cursor-pointer px-1"
                  title="Dismiss"
                >
                  ✕
                </button>
              </div>

              {shareError && (
                <p className="mt-1.5 text-[11px] text-amber-700 dark:text-amber-400">{shareError}</p>
              )}

              {/* The offer, not an apology. The thing that fixes a circuit too
                  big for a link is an account, and this is the moment it is
                  worth having one — so it is asked for here rather than left to
                  be found behind the avatar in the corner. */}
              {shareTooBig && (
                <div className="mt-1.5 space-y-2">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{shareTooBig.message}</p>
                  {canShareViaAccount() ? (
                    <>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Your account can hold it instead, and the link becomes a short one.
                      </p>
                      <button
                        onClick={handleAccountShare}
                        disabled={shareBusy}
                        className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-semibold cursor-pointer transition-colors"
                      >
                        <Share2 className="w-3 h-3" />
                        {shareBusy ? 'Storing the circuit…' : 'Share from your account'}
                      </button>
                    </>
                  ) : (
                    <>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300">
                        Sign in and your account can hold the circuit instead — the link becomes a
                        short one, anyone can open it without an account, and you can turn it off
                        later. It is free; there is nothing to buy.
                      </p>
                      <button
                        onClick={() =>
                          window.dispatchEvent(
                            new CustomEvent(SIGN_IN_REQUESTED_EVENT, { detail: { reason: 'share' } })
                          )
                        }
                        className="w-full flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer transition-colors"
                      >
                        Sign in to share this circuit
                      </button>
                    </>
                  )}
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Or export JSON and send the file.
                  </p>
                </div>
              )}

              {share && (
                <>
                  <div className="mt-2 flex items-center gap-1.5">
                    <input
                      readOnly
                      value={share.url}
                      onFocus={(e) => e.currentTarget.select()}
                      className="flex-1 min-w-0 px-2 py-1 rounded-md bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 font-mono text-[10px] outline-none"
                    />
                    <button
                      onClick={() => copyShareLink(share.url)}
                      className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-md bg-sky-600 hover:bg-sky-500 text-white font-semibold cursor-pointer transition-colors"
                      title="Copy link"
                    >
                      {shareCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {shareCopied ? 'Copied' : 'Copy'}
                    </button>
                    {share.travelsWell && typeof navigator !== 'undefined' && 'share' in navigator && (
                      <button
                        onClick={() => {
                          void navigator.share({ title: 'Volt circuit', url: share.url }).catch(() => {
                            // Cancelled, or refused for a URL this long. The copy is already made.
                          });
                        }}
                        className="shrink-0 flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-semibold cursor-pointer transition-colors"
                        title="Send it to a message, a post or another app"
                      >
                        <Share2 className="w-3 h-3" />
                        Send
                      </button>
                    )}
                  </div>
                  <ul className="mt-1.5 space-y-1 text-[11px] text-slate-500 dark:text-slate-400 list-disc list-inside">
                    {share.notes.map((n, i) => (
                      <li key={i}>{n}</li>
                    ))}
                  </ul>
                  {/* Only for a link that points at the account. A link with the
                      circuit inside it is already out there and cannot be
                      recalled; offering to turn one off would be a lie. */}
                  {share.token && (
                    <button
                      onClick={() => handleStopSharing(share.token!)}
                      disabled={shareBusy}
                      className="mt-2 text-[11px] text-red-600 dark:text-red-400 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      {shareBusy ? 'Turning it off…' : 'Stop sharing this link'}
                    </button>
                  )}
                </>
              )}
            </div>,
            document.body
          )}

        <Suspense fallback={null}>
          {isDocsOpen && <DocsModal onClose={() => setIsDocsOpen(false)} />}
          {isSettingsOpen && (
            <SettingsModal
              onClose={() => setIsSettingsOpen(false)}
              showAura={showAura}
              setShowAura={setShowAura}
            />
          )}
          {browserTab !== null && (
            <CircuitBrowser
              tab={browserTab}
              onTab={setBrowserTab}
              onClose={closeBrowser}
              userPresets={userPresets}
              selectedPreset={selectedPreset}
              onLoad={loadPreset}
              onRename={renamePreset}
              onDuplicate={duplicatePreset}
              onDelete={deleteUserPreset}
              onImportJson={importJson}
            />
          )}
        </Suspense>

        {/* Save Circuit Dialog */}
        {isSaveDialogOpen && (
          <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[110] flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 shadow-2xl max-w-md w-full p-6 flex flex-col gap-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <Save className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800 dark:text-slate-200 text-base">Save Circuit</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">Give your circuit a name to save it locally</p>
                </div>
              </div>
              <input
                autoFocus
                type="text"
                placeholder="e.g. Astable Multivibrator"
                value={saveDialogName}
                onChange={(e) => setSaveDialogName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') savePreset();
                  if (e.key === 'Escape') setIsSaveDialogOpen(false);
                }}
                className="w-full px-3 py-2 border border-slate-200 dark:border-slate-800 rounded-lg text-sm outline-none focus:ring-2 focus:ring-emerald-500 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-100"
              />
              {saveError && <p role="alert" className="text-xs text-red-600 dark:text-red-400">{saveError}</p>}
              <div className="flex justify-end gap-2 text-xs">
                <button
                  onClick={() => setIsSaveDialogOpen(false)}
                  className="px-4 py-2 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors font-semibold"
                >
                  Cancel
                </button>
                <button
                  onClick={savePreset}
                  disabled={!saveDialogName.trim()}
                  className="px-4 py-2 font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed rounded-lg transition-colors"
                >
                  Save
                </button>
              </div>
            </div>
          </div>
        )}

        <Suspense fallback={null}>
          {isBodeOpen && (
            <BodePanel
              key={bodeStepMode ? 'step' : 'bode'}
              sources={sweepSources}
              probePoints={probePoints}
              sweepableTargets={sweepableTargets}
              runSweep={runAcSweep}
              runTransientStep={runTransientStep}
              initialStepMode={bodeStepMode}
              darkMode={darkMode}
              onClose={() => setIsBodeOpen(false)}
            />
          )}

          {/* Probe Tooltip */}
          {probeData && (
            <ProbeTooltip probeData={probeData} isSimulating={isSimulating} onClose={() => setProbeData(null)} />
          )}
        </Suspense>
      </div>

      {/* Bottom Status Bar matching Etch */}
      {/*
        Below `lg` the bar wraps rather than squeezing. Probe mode, duration and
        resolution are what a run is defined by, so none of it is something to
        drop on a narrow screen.
      */}
      <footer className="h-8 shrink-0 w-full bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800/80 px-4 flex items-center justify-between z-20 text-[11px] text-slate-500 dark:text-slate-400 font-mono select-none transition-colors max-lg:h-auto max-lg:flex-wrap max-lg:justify-start max-lg:px-2 max-lg:py-1 max-lg:gap-x-3 max-lg:gap-y-1">
        {/* Left: ways of looking at the circuit, and what Volt noticed about it */}
        <div data-tour="inspect-bar" className="flex items-center gap-3 max-lg:w-full max-lg:overflow-x-auto max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden [&>*]:shrink-0">
          <button
            onClick={() => { setProbeMode(!probeMode); setProbeData(null); }}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
              probeMode
                ? 'bg-violet-600 border-violet-650 text-white font-semibold shadow-xs'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
            title="Probe Mode — click a wire to inspect voltage"
          >
            <Crosshair className="w-3.5 h-3.5" />
            <span>Probe</span>
          </button>

          {/*
            Two more ways of looking at the same circuit, beside the one that
            was already here. Neither touches Run: DC paints the bias point onto
            the wires from its own one-shot solve, and the sweep is taken in a
            panel of its own. Turn both off and the app is what it was.
          */}
          <button
            onClick={() => {
              const next = !dcMode;
              setDcMode(next);
              if (!next) {
                paintDcVoltages(null);
                setRunAdvisories(prev => prev.filter(a => a.id !== 'dc:failed'));
              }
            }}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
              dcMode
                ? 'bg-sky-600 border-sky-650 text-white font-semibold shadow-xs'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
            title="DC operating point — the steady voltage on every wire, without scrubbing a waveform to find it"
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>DC</span>
          </button>

          <button
            onClick={() => {
              if (isBodeOpen && !bodeStepMode) {
                setIsBodeOpen(false);
              } else {
                setBodeStepMode(false);
                setIsBodeOpen(true);
              }
            }}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
              isBodeOpen && !bodeStepMode
                ? 'bg-violet-600 border-violet-650 text-white font-semibold shadow-xs'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
            title="Frequency response — a small-signal sweep, plotted as magnitude and phase"
          >
            <Waves className="w-3.5 h-3.5" />
            <span>Bode</span>
          </button>

          <button
            onClick={() => {
              if (isBodeOpen && bodeStepMode) {
                setIsBodeOpen(false);
              } else {
                setBodeStepMode(true);
                setIsBodeOpen(true);
              }
            }}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
              isBodeOpen && bodeStepMode
                ? 'bg-violet-600 border-violet-650 text-white font-semibold shadow-xs'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
            title="Parameter sweep — step a component value across a range or list and compare overlaid AC or transient curves"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Step</span>
          </button>

          <button
            onClick={() => {
              if (meshLink.status === 'closed') {
                if (!meshLink.open()) alert('The browser blocked the Mesh window. Allow pop-ups for this site and try again.');
              } else {
                stopSimulation();
                meshLink.close();
              }
            }}
            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px] transition-colors cursor-pointer ${
              meshLink.status === 'linked'
                ? 'bg-amber-500 border-amber-600 text-white font-semibold shadow-xs'
                : 'bg-slate-100 dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
            title={meshLink.status === 'linked'
              ? `Linked to ${meshLink.scene || 'a Mesh scene'}: motors bound to its joints turn them, Mesh signals read it. Click to unlink.`
              : 'Open Mesh and link to its scene: bind a motor to a joint, or a Mesh signal to a joint angle or a contact'}
          >
            <Cable className="w-3.5 h-3.5" />
            <span>{meshLink.status === 'linked' ? 'Mesh linked' : meshLink.status === 'opening' ? 'Opening Mesh…' : 'Link Mesh'}</span>
          </button>

          <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
            <span>Nodes: {nodes.length}</span>
            <span>·</span>
            <span>Wires: {edges.length}</span>
          </div>

          <AdvisoryPanel advisories={advisories} onSelectNode={selectNodeById} />
        </div>

        {/* Right: Simulation Parameters (Duration & Resolution) */}
        <div className="flex items-center gap-x-3 max-lg:w-full max-lg:overflow-x-auto max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden [&>*]:shrink-0">
          {/* The mill that cuts the board this schematic becomes. */}
          <MachineStatusBar onOpenMachine={openMachineModal} />

          <div className="w-px h-3 bg-slate-200 dark:bg-slate-800 max-lg:hidden" />

          {/* Duration Block */}
          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ${nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? 'opacity-50 cursor-not-allowed' : ''}`}>
            <label htmlFor="bottom-duration" className="text-slate-500 dark:text-slate-400 font-semibold leading-none">
              Duration:
            </label>
            <NumberInput
              id="bottom-duration"
              min={0.1}
              step={0.1}
              value={nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? 0.05 : simLength}
              disabled={nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false)}
              onChange={v => setSimLength(v)}
                      className={`w-12 text-[11px] leading-none border-none bg-transparent focus:ring-0 text-right font-medium text-slate-900 dark:text-slate-100 p-0 ${nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? 'cursor-not-allowed' : ''}`}
              title={nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? "Locked to 50ms transient slices in Hardware-in-the-Loop mode." : "Simulation duration in seconds"}
                    />
            <span className="text-slate-500 dark:text-slate-400 leading-none">{nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? 's (HIL)' : 's'}</span>
          </div>

          {/* Resolution Block */}
          <div className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 ${nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? 'opacity-50 cursor-not-allowed' : ''}`}>
            <label htmlFor="bottom-res" className="text-slate-500 dark:text-slate-400 font-semibold leading-none">
              Res:
            </label>
            <select
              id="bottom-res"
              value={simResolution}
              disabled={nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false)}
              onChange={e => setSimResolution(e.target.value as 'normal' | 'high')}
              className={`bg-transparent border-none text-slate-900 dark:text-slate-100 text-[11px] leading-none focus:ring-0 font-medium cursor-pointer p-0 ${nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? 'cursor-not-allowed' : ''}`}
              title={nodes.some(n => n.type === 'heltec_v4' && n.data?.hilEnabled !== false) ? "Locked in Hardware-in-the-Loop mode." : "Solver timestep resolution"}
            >
              <option value="normal" className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">Normal</option>
              <option value="high" className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300">High</option>
            </select>
          </div>
        </div>
      </footer>
      {/* A job that ran to its last line, wherever it was started from. */}
      <JobInterruptions onResumed={showMillWindow} />
      <JobCompleteNotice />
      <Suspense fallback={null}>
        <WelcomeTourOverlay />
        <McpBridgeMount
          nodes={nodes}
          edges={edges}
          isSimulating={isSimulating}
          selectedPreset={selectedPreset}
          probeMode={probeMode}
          advisories={advisories}
          designators={designators}
          runSimulation={runSimulation}
          stopSimulation={stopSimulation}
          resetSimulation={resetSimulation}
          runOperatingPoint={runOperatingPoint}
          runAcSweep={runAcSweep}
          runTransientStep={runTransientStep}
          sweepableTargets={sweepableTargets}
          probePoints={probePoints}
          sweepSources={sweepSources}
          setProbeMode={setProbeMode}
          setNodes={setNodes}
          setEdges={setEdges}
          loadPreset={loadPreset}
          clearSelectedPreset={clearSelectedPreset}
          onTransactionStart={mcpOnTransactionStart}
          onTransactionEnd={mcpOnTransactionEnd}
        />
      </Suspense>
    </div>
    </CanvasStateProvider>
    </MeshLinkContext.Provider>
  );
}
