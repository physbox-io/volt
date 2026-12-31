import { memo, useState, useCallback, useEffect, useMemo, useRef, useContext, type DragEvent, type Dispatch, type SetStateAction } from 'react';
import {
  ReactFlow,
  Controls,
  Background,
  ViewportPortal,
  type Node,
  type Edge,
  type OnConnect,
  type OnConnectStart,
  type OnConnectEnd,
  type OnNodesChange,
  type OnEdgesChange,
  useReactFlow,
  useUpdateNodeInternals,
  ConnectionMode,
  getNodesBounds,
} from '@xyflow/react';

import { ResistorNode } from './nodes/ResistorNode';
import { VoltageNode } from './nodes/VoltageNode';
import { GroundNode } from './nodes/GroundNode';
import { LEDNode } from './nodes/LEDNode';
import { CapacitorNode } from './nodes/CapacitorNode';
import { Timer555Node } from './nodes/Timer555Node';
import { OpAmpNode } from './nodes/OpAmpNode';
import { MultimeterNode } from './nodes/MultimeterNode';
import { SignalGeneratorNode } from './nodes/SignalGeneratorNode';
import { ScopeNode } from './nodes/ScopeNode';
import { SpeakerNode } from './nodes/SpeakerNode';
import { MicrophoneNode } from './nodes/MicrophoneNode';
import { NpnNode } from './nodes/NpnNode';
import { PnpNode } from './nodes/PnpNode';
import { NmosNode } from './nodes/NmosNode';
import { PmosNode } from './nodes/PmosNode';
import { DiodeNode } from './nodes/DiodeNode';
import { ZenerDiodeNode } from './nodes/ZenerDiodeNode';
import { ACVoltageNode } from './nodes/ACVoltageNode';
import { MicrocontrollerNode } from './nodes/MicrocontrollerNode';
import { HeltecV4Node } from './nodes/HeltecV4Node';
import { nodeRegistry } from './nodes/registry';
import { AndNode } from './nodes/AndNode';
import { OrNode } from './nodes/OrNode';
import { NotNode } from './nodes/NotNode';
import { NandNode } from './nodes/NandNode';
import { NorNode } from './nodes/NorNode';
import { XorNode } from './nodes/XorNode';
import { InductorNode } from './nodes/InductorNode';
import { SwitchNode } from './nodes/SwitchNode';
import { PotentiometerNode } from './nodes/PotentiometerNode';
import { SevenSegmentNode } from './nodes/SevenSegmentNode';
import { CurrentSourceNode } from './nodes/CurrentSourceNode';
import { TransformerNode } from './nodes/TransformerNode';
import { DFlipFlopNode } from './nodes/DFlipFlopNode';
import { LDRNode } from './nodes/LDRNode';
import { PinBoxNode } from './nodes/PinBoxNode';
import { JunctionNode } from './nodes/JunctionNode';
import { PinHeaderNode } from './nodes/PinHeaderNode';
import { ViaNode } from './nodes/ViaNode';
import { MountingHoleNode } from './nodes/MountingHoleNode';
import { JumperNode } from './nodes/JumperNode';
import { CutoutNode } from './nodes/CutoutNode';
import { NetLabelNode } from './nodes/NetLabelNode';
import { PowerRailNode } from './nodes/PowerRailNode';
import { RfSourceNode } from './nodes/RfSourceNode';
import { AntennaTxNode } from './nodes/AntennaTxNode';
import { VaractorNode } from './nodes/VaractorNode';
import { VarcapNode } from './nodes/VarcapNode';
import { CrystalNode } from './nodes/CrystalNode';
import { TlineNode } from './nodes/TlineNode';
import { NjfNode, PjfNode } from './nodes/JfetNode';
import { RfMixerNode } from './nodes/RfMixerNode';
import { PllNode } from './nodes/PllNode';
import { VcoNode } from './nodes/VcoNode';
import { ComparatorNode } from './nodes/ComparatorNode';
import { VoltageRegulatorNode } from './nodes/VoltageRegulatorNode';
import { AnalogSwitchNode } from './nodes/AnalogSwitchNode';
import { RelayNode } from './nodes/RelayNode';
import { OptocouplerNode } from './nodes/OptocouplerNode';
import { BridgeRectifierNode } from './nodes/BridgeRectifierNode';
import { ScrNode, TriacNode } from './nodes/ThyristorNode';
import { TvsDiodeNode } from './nodes/TvsDiodeNode';
import { CounterNode } from './nodes/CounterNode';
import { ShiftRegisterNode } from './nodes/ShiftRegisterNode';
import { BcdDecoderNode } from './nodes/BcdDecoderNode';
import { SchmittNode } from './nodes/SchmittNode';
import { JkFlipFlopNode } from './nodes/JkFlipFlopNode';
import { ClockSourceNode } from './nodes/ClockSourceNode';
import { PiezoNode } from './nodes/PiezoNode';
import { ServoNode } from './nodes/ServoNode';
import { ThermistorNode } from './nodes/ThermistorNode';
import { PhotodiodeNode } from './nodes/PhotodiodeNode';
import { RgbLedNode } from './nodes/RgbLedNode';
import { AuraEdge } from './AuraEdge';
import { EdgePathContext, useEdgePaths, useHoveredEdgeId } from './edgePathContext';
import { findNearestEdgeAtPoint, getHandleCoord } from '../utils/nodeGeometry';
import { computeBranchDots } from '../utils/branchDots';
import { isPortConnected, mergeOverlappingNodesAndJunctions, splitEdgesOnOverlappingNodes, simplifyEdges } from '../utils/graphTopology';
import type { AnyNodeData } from '../types/nodes';
import { nextNetLabelName } from '../utils/netNaming';
import { DesignatorContext } from './nodes/designatorContext';

const edgeTypes = {
  aura: AuraEdge,
  smoothstep: AuraEdge,
  straight: AuraEdge,
  step: AuraEdge,
};

const nodeTypes = {
  resistor: ResistorNode,
  voltage: VoltageNode,
  ground: GroundNode,
  led: LEDNode,
  capacitor: CapacitorNode,
  timer555: Timer555Node,
  lm386: PinBoxNode,
  opamp: OpAmpNode,
  multimeter: MultimeterNode,
  signalgen: SignalGeneratorNode,
  scope: ScopeNode,
  speaker: SpeakerNode,
  microphone: MicrophoneNode,
  npn: NpnNode,
  pnp: PnpNode,
  nmos: NmosNode,
  pmos: PmosNode,
  diode: DiodeNode,
  zener: ZenerDiodeNode,
  acvoltage: ACVoltageNode,
  mcu: MicrocontrollerNode,
  heltec_v4: HeltecV4Node,
  and: AndNode,
  or: OrNode,
  not: NotNode,
  nand: NandNode,
  nor: NorNode,
  xor: XorNode,
  inductor: InductorNode,
  switch: SwitchNode,
  potentiometer: PotentiometerNode,
  sevenseg: SevenSegmentNode,
  currentsource: CurrentSourceNode,
  transformer: TransformerNode,
  dff: DFlipFlopNode,
  ldr: LDRNode,
  dcmotor: PinBoxNode,
  stepper: PinBoxNode,
  stepdriver: PinBoxNode,
  hbridge: PinBoxNode,
  fuse: PinBoxNode,
  meshsignal: PinBoxNode,
  junction: JunctionNode,
  pinheader: PinHeaderNode,
  via: ViaNode,
  mountinghole: MountingHoleNode,
  jumper: JumperNode,
  cutout: CutoutNode,
  netlabel: NetLabelNode,
  powerrail: PowerRailNode,
  rf_source: RfSourceNode,
  antenna_tx: AntennaTxNode,
  varactor: VaractorNode,
  varcap: VarcapNode,
  crystal: CrystalNode,
  tline: TlineNode,
  njf: NjfNode,
  pjf: PjfNode,
  rf_mixer: RfMixerNode,
  pll: PllNode,
  vco: VcoNode,
  comparator: ComparatorNode,
  vreg: VoltageRegulatorNode,
  analog_switch: AnalogSwitchNode,
  relay: RelayNode,
  optocoupler: OptocouplerNode,
  bridge_rect: BridgeRectifierNode,
  scr: ScrNode,
  triac: TriacNode,
  tvs: TvsDiodeNode,
  counter: CounterNode,
  shift_reg: ShiftRegisterNode,
  bcd_decoder: BcdDecoderNode,
  schmitt_inv: SchmittNode,
  jk_ff: JkFlipFlopNode,
  clock: ClockSourceNode,
  piezo: PiezoNode,
  servo: ServoNode,
  thermistor: ThermistorNode,
  photodiode: PhotodiodeNode,
  rgb_led: RgbLedNode,
};

let nodeId = 1;

/** One frozen empty table, so a canvas with no designators re-renders no more
 *  often than one with them. */
const EMPTY_DESIGNATORS: Record<string, string> = {};

export interface FlowAreaProps {
  nodes: Node[];
  edges: Edge[];
  setNodes: Dispatch<SetStateAction<Node[]>>;
  setEdges: Dispatch<SetStateAction<Edge[]>>;
  onNodesChange: OnNodesChange;
  onEdgesChange: OnEdgesChange;
  onConnect: OnConnect;
  onNodeClick: (event: React.MouseEvent, node: Node) => void;
  /** Clicking a wire reads its voltage instead of selecting it. */
  probeMode?: boolean;
  onEdgeProbe?: (edgeId: string, event: React.MouseEvent) => void;
  isSimulating?: boolean;
  /** Changes when a different circuit is loaded, which is what re-fits the view. */
  fitKey?: string;
  hasNoteCard?: boolean;
  /** Read live rather than passed, so the fit leaves room for a card that moved. */
  noteCardRect?: () => DOMRect | null;
  /** Every part's reference designator, keyed by node id (see App). */
  designators?: Record<string, string>;
  /** A palette entry tapped on a touch device, to be dropped at the middle. */
  pickedPart?: { type: string; label?: string; seq: number } | null;
  onPickedPartPlaced?: () => void;
}

const DEFAULT_EDGE_OPTIONS = { type: 'aura' } as const;
const SNAP_GRID: [number, number] = [4, 4];
const PRO_OPTIONS = { hideAttribution: true } as const;

export const FlowArea = memo(function FlowArea({
  nodes, edges, setNodes, setEdges, onNodesChange, onEdgesChange, onConnect, onNodeClick,
  probeMode, onEdgeProbe, isSimulating, fitKey, hasNoteCard, noteCardRect,
  pickedPart, onPickedPartPlaced, designators,
}: FlowAreaProps) {
  const reactFlowWrapper = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition, getViewport, setViewport, getNodes, getInternalNode } = useReactFlow();

  // Handle coordinates as React Flow actually measured them in the DOM.
  // The hand-maintained table in nodeGeometry only approximates instrument
  // pins (scope/multimeter/MCU resolve to the node center), so anything doing
  // proximity tests against pins goes through this instead.
  const measuredHandleCoord = useCallback((node: Node, handleId: string) => {
    const internal = getInternalNode(node.id);
    const hb = internal?.internals?.handleBounds;
    const all = [...(hb?.source ?? []), ...(hb?.target ?? [])];
    const h = all.find(hh => (hh.id ?? null) === handleId) ?? all[0];
    if (internal && h) {
      return {
        x: internal.internals.positionAbsolute.x + h.x + h.width / 2,
        y: internal.internals.positionAbsolute.y + h.y + h.height / 2,
      };
    }
    return getHandleCoord(node, handleId);
  }, [getInternalNode]);
  /*
    React Flow measures a node's handles once and caches the result, so a part
    that moves its pins - a resistor turned on end, a header rotated so its pads
    face the other way, a header given another column - kept drawing its wires
    to where the pins used to be: the symbol turned and the wires stayed put.
    Re-measure whenever the layout inputs of a node change; `updateNodeInternals`
    is the only way to tell React Flow its cached bounds are stale.
  */
  const updateNodeInternals = useUpdateNodeInternals();
  const handleLayoutRef = useRef<Record<string, string>>({});
  useEffect(() => {
    const seen: Record<string, string> = {};
    const stale: string[] = [];
    for (const n of nodes as Node[]) {
      const d = n.data as Record<string, unknown> | undefined;
      // Everything a node's handle positions are computed from.
      const layout = JSON.stringify([d?.orientation ?? null, d?.rows ?? null, d?.cols ?? null, d?.mcuConfig ?? null]);
      seen[n.id] = layout;
      const prev = handleLayoutRef.current[n.id];
      if (prev !== undefined && prev !== layout) stale.push(n.id);
    }
    handleLayoutRef.current = seen;
    if (!stale.length) return;
    /*
      The pins must not be mid-animation when this runs: React Flow measures
      them where it finds them, so a transition on the handles' transform gets
      photographed part-way and the wires settle beside the leads. index.css
      keeps `transform` out of the handle transition for that reason.
      Measuring here read a half-turned node - bounds five pixels out, which is
      exactly the width of a handle - and the wires met the symbol just beside
      its leads. By the next frame the node has re-rendered.
    */
    updateNodeInternals(stale);
  }, [nodes, updateNodeInternals]);

  // Supplied by App so FlowArea doesn't need to know how note cards are rendered.
  // Held in a ref, and written from an effect rather than during render, so that
  // a parent handing over a fresh closure every render does not re-frame the
  // canvas underneath whoever is drawing on it.
  const cardRectRef = useRef<(() => DOMRect | null) | null>(null);
  useEffect(() => {
    cardRectRef.current = noteCardRect ?? null;
  }, [noteCardRect]);

  // `fitView` as a prop only runs on mount, so every preset after the first was
  // framed by whatever fit the *previous* circuit — usually a zoomed-in corner
  // with wires running off every edge. Re-frame whenever the circuit identity
  // changes (not on node drags, which keep the same fitKey).
  //
  // This centres into an explicit rect rather than calling fitView, because the
  // note card is a 300px overlay pinned top-right: fitView's asymmetric padding
  // shrinks the circuit but still centres it across the whole pane, so a tall
  // circuit slides back under the card.
  useEffect(() => {
    if (!nodes.length) return;
    // One frame's delay: custom nodes must measure before their extents are known.
    const raf = requestAnimationFrame(() => {
      const pane = reactFlowWrapper.current;
      if (!pane) return;
      const paneRect = pane.getBoundingClientRect();
      const bounds = getNodesBounds(getNodes());
      if (!bounds.width || !bounds.height) return;

      const M = 24;
      const cardRect = hasNoteCard ? cardRectRef.current?.() : null;

      const frame = (reserveRight: number) => {
        const availW = Math.max(80, paneRect.width - M * 2 - reserveRight);
        const availH = Math.max(80, paneRect.height - M * 2);
        const zoom = Math.min(availW / bounds.width, availH / bounds.height, 1.5);
        return {
          zoom,
          x: M + (availW - bounds.width * zoom) / 2 - bounds.x * zoom,
          y: M + (availH - bounds.height * zoom) / 2 - bounds.y * zoom,
        };
      };

      // Prefer the whole pane; only give up the card's column when the circuit
      // would actually collide with it. (Dropping the circuit *below* the card
      // instead uses the width better, but pushes tall circuits off the bottom
      // — keeping everything on screen matters more than filling it.)
      let vp = frame(0);
      if (cardRect) {
        const right = paneRect.left + vp.x + (bounds.x + bounds.width) * vp.zoom;
        const top = paneRect.top + vp.y + bounds.y * vp.zoom;
        if (right > cardRect.left && top < cardRect.bottom) {
          vp = frame(paneRect.right - cardRect.left + 12);
        }
      }
      setViewport(vp, { duration: 200 });
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, hasNoteCard]);

  const edgePathStore = useContext(EdgePathContext);
  const setHoveredEdgeId = edgePathStore?.setHoveredEdgeId;
  const hoveredEdgeId = useHoveredEdgeId(edgePathStore);

  // T-taps where a same-net wire branches off a shared trunk (see branchDots.ts).
  const contextPaths = useEdgePaths(edgePathStore);
  /*
   * Every wire on this canvas is drawn by AuraEdge whatever it is called — the
   * four names in `edgeTypes` are historical. A preset or an older file can
   * carry an edge with no type at all, which React Flow would otherwise draw as
   * a plain bezier. App used to fix that by rewriting every edge's `type`
   * whenever the aura setting changed; the name is normalised here instead, on
   * the way to the canvas, and whether the glow is drawn is read from context.
   */
  const drawnEdges = useMemo(
    () => edges.map(e => (e.type && e.type in edgeTypes ? e : { ...e, type: 'aura' })),
    [edges],
  );

  const branchDots = useMemo(
    () => computeBranchDots(edges, contextPaths || {}),
    [edges, contextPaths]
  );

  const [previewJunction, setPreviewJunction] = useState<{ x: number; y: number } | null>(null);
  const connectingStartRef = useRef<{ nodeId: string; handleId: string; handleType: string } | null>(null);

  const onConnectStart = useCallback<OnConnectStart>((_event, { nodeId, handleId, handleType }) => {
    // React Flow allows all three to be null on a start it could not resolve;
    // every reader below re-checks, and the ref is cleared on connect end.
    connectingStartRef.current = { nodeId: nodeId ?? '', handleId: handleId ?? '', handleType: handleType ?? '' };
  }, []);

  const handleMouseMove = useCallback((event: React.MouseEvent) => {
    if (!connectingStartRef.current || !setHoveredEdgeId) {
      if (previewJunction) setPreviewJunction(null);
      if (hoveredEdgeId) setHoveredEdgeId(null);
      return;
    }

    const dropPoint = screenToFlowPosition({ x: event.clientX, y: event.clientY });
    const match = findNearestEdgeAtPoint(nodes, edges, dropPoint, connectingStartRef.current.nodeId, 16, contextPaths);

    if (match) {
      setPreviewJunction(match.projectionPoint);
      setHoveredEdgeId(match.edge.id);
    } else {
      setPreviewJunction(null);
      setHoveredEdgeId(null);
    }
  }, [nodes, edges, screenToFlowPosition, setHoveredEdgeId, hoveredEdgeId, previewJunction, contextPaths]);

  const onConnectEnd = useCallback<OnConnectEnd>((event) => {
    if (setHoveredEdgeId) setHoveredEdgeId(null);
    setPreviewJunction(null);

    if (!connectingStartRef.current) return;

    // Where the drop landed, in screen coordinates. Declared without the 0s
    // they never kept: every branch below either assigns both or returns.
    let clientX: number;
    let clientY: number;
    if ('clientX' in event) {
      clientX = event.clientX;
      clientY = event.clientY;
    } else if (event.changedTouches.length > 0) {
      clientX = event.changedTouches[0].clientX;
      clientY = event.changedTouches[0].clientY;
    } else {
      connectingStartRef.current = null;
      return;
    }

    // Check if clientX, clientY are within ReactFlow bounds
    if (!reactFlowWrapper.current) {
      connectingStartRef.current = null;
      return;
    }

    // Check if the drop target was a react-flow pane or canvas, or if it dropped on a handle/node
    const target = event.target as HTMLElement;
    const isPaneOrEdge = target.classList.contains('react-flow__pane') || 
                         target.classList.contains('react-flow__edge') || 
                         target.classList.contains('react-flow__edge-path') ||
                         target.closest('.react-flow__edge');
                         
    if (!isPaneOrEdge) {
      connectingStartRef.current = null;
      return;
    }

    // Convert drop coordinates to flow coordinates
    const dropPoint = screenToFlowPosition({ x: clientX, y: clientY });

    // Find if the drop point is close to any existing edge
    const edgeMatch = findNearestEdgeAtPoint(nodes, edges, dropPoint, connectingStartRef.current.nodeId, 16, contextPaths);
    const matchedEdge: Edge | null = edgeMatch?.edge ?? null;
    const projectionPoint = edgeMatch?.projectionPoint ?? { x: Math.round(dropPoint.x / 8) * 8, y: Math.round(dropPoint.y / 8) * 8 };

    if (matchedEdge) {
      // Check for redundancy first
      const draggedNodeId = connectingStartRef.current.nodeId;
      const draggedHandleId = connectingStartRef.current.handleId;
      const draggedHandleType = connectingStartRef.current.handleType;
      const draggedPort = `${draggedNodeId}-${draggedHandleId || (draggedHandleType === 'source' ? 'out' : 'in')}`;
      const sourcePortOfEdge = `${matchedEdge.source}-${matchedEdge.sourceHandle || 'out'}`;
      if (isPortConnected(draggedPort, sourcePortOfEdge, nodes, edges)) {
        alert("Connection is redundant (these points are already electrically connected).");
        connectingStartRef.current = null;
        return;
      }

      // Split the matchedEdge by creating a new junction node
      const junctionId = `junction-${Date.now()}`;
      const newJunctionNode: Node = {
        id: junctionId,
        type: 'junction',
        position: projectionPoint,
        data: {},
      };

      const edgeType = matchedEdge.type || 'aura';

      // Create new edges — preserve original edge type and style
      const edgeToJunction: Edge = {
        id: `e-${matchedEdge.source}-${junctionId}`,
        source: matchedEdge.source,
        sourceHandle: matchedEdge.sourceHandle,
        target: junctionId,
        targetHandle: 'in',
        type: edgeType,
      };

      const edgeFromJunction: Edge = {
        id: `e-${junctionId}-${matchedEdge.target}`,
        source: junctionId,
        sourceHandle: 'out',
        target: matchedEdge.target,
        targetHandle: matchedEdge.targetHandle,
        type: edgeType,
      };

      // Edge from the dragged handle to junction
      const newConnectionEdge: Edge = draggedHandleType === 'source' ? {
        id: `e-${draggedNodeId}-${junctionId}`,
        source: draggedNodeId,
        sourceHandle: draggedHandleId,
        target: junctionId,
        targetHandle: 'in',
        type: edgeType,
      } : {
        id: `e-${junctionId}-${draggedNodeId}`,
        source: junctionId,
        sourceHandle: 'out',
        target: draggedNodeId,
        targetHandle: draggedHandleId,
        type: edgeType,
      };

      // Update state
      setNodes(nds => [...nds, newJunctionNode]);
      setEdges(eds => [
        ...eds.filter(e => e.id !== matchedEdge.id),
        edgeToJunction,
        edgeFromJunction,
        newConnectionEdge
      ]);
    }

    connectingStartRef.current = null;
  }, [nodes, edges, setNodes, setEdges, screenToFlowPosition, setHoveredEdgeId, contextPaths]);

  const onDragOver = useCallback((event: DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'move';
  }, []);

  const addPart = useCallback(
    (type: string, label: string | undefined, position: { x: number; y: number }) => {
      const defaultDataFn = nodeRegistry[type]?.defaultData;
      /*
       * `isOn` is seeded on every part that has no `defaultData` of its own and
       * is read by nothing — a switch's own field is `isOpen`. It stays because
       * dropping it changes what a saved circuit contains, which is a migration
       * and not a tidy-up.
       */
      const initialData: AnyNodeData & { isOn?: boolean } =
        defaultDataFn ? defaultDataFn(label) : { label, isOn: false };

      const newNode: Node = {
        id: `${type}-${nodeId++}`,
        type,
        position,
        data: initialData,
      };

      setNodes(nds => {
        // Labels connect by name, so a new one takes a name nothing else on the
        // canvas is using — otherwise dropping a second flag shorts it to the
        // first before it has been named. Read off the current list inside the
        // updater rather than from the render's `nodes`, which would put every
        // node on this callback's dependencies and re-place a tapped part each
        // time the canvas changed.
        const data = type === 'netlabel'
          ? { ...initialData, net: nextNetLabelName(nds) }
          : initialData;
        return nds.concat({ ...newNode, data });
      });
    },
    [setNodes]
  );

  const onDrop = useCallback(
    (event: DragEvent) => {
      event.preventDefault();
      if (isSimulating) return;
      const type = event.dataTransfer.getData('application/reactflow');
      const label = event.dataTransfer.getData('application/reactflow-label');

      if (typeof type === 'undefined' || !type) {
        return;
      }

      addPart(type, label, screenToFlowPosition({ x: event.clientX, y: event.clientY }));
    },
    [screenToFlowPosition, addPart, isSimulating]
  );

  // A part tapped in the palette on a touch device, which has no drag-and-drop
  // and so no drop point. It lands in the middle of whatever the operator is
  // currently looking at, stepped a little each time so that tapping three
  // resistors in a row gives three resistors rather than one on top of two.
  const tapCascade = useRef(0);
  useEffect(() => {
    if (!pickedPart || isSimulating) return;
    const pane = reactFlowWrapper.current;
    if (!pane) return;
    const rect = pane.getBoundingClientRect();
    const step = tapCascade.current++ % 6;
    const centre = screenToFlowPosition({
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    });
    addPart(pickedPart.type, pickedPart.label, {
      x: Math.round((centre.x + step * 24) / 8) * 8,
      y: Math.round((centre.y + step * 24) / 8) * 8,
    });
    onPickedPartPlaced?.();
  }, [pickedPart, isSimulating, screenToFlowPosition, addPart, onPickedPartPlaced]);

  const onNodeDragStop = useCallback((_event: React.MouseEvent, draggedNode: Node) => {
    const updatedNodes = nodes.map(n => n.id === draggedNode.id ? draggedNode : n);
    const merged = mergeOverlappingNodesAndJunctions(updatedNodes, edges, measuredHandleCoord);
    const split = splitEdgesOnOverlappingNodes(merged.nodes, merged.edges, contextPaths);
    const simplifiedEdges = simplifyEdges(split.nodes, split.edges);
    
    setNodes(split.nodes);
    setEdges(simplifiedEdges);
  }, [nodes, edges, setNodes, setEdges, measuredHandleCoord, contextPaths]);

  const handleEdgeClick = useCallback((_: React.MouseEvent, edge: Edge) => {
    if (probeMode && onEdgeProbe) {
      onEdgeProbe(edge.id, _);
    }
  }, [probeMode, onEdgeProbe]);

  // Read viewport scale and offsets to position the preview dot overlay correctly
  const { zoom, x: vpX, y: vpY } = getViewport();

  const renderedNodes = useMemo(
    () =>
      nodes.map(n => {
        const simOnly = Boolean((n.data as Record<string, unknown> | undefined)?.excludeFromPcb);
        if (!simOnly) return n;
        const cls = n.className ? `${n.className} node-sim-only` : 'node-sim-only';
        return { ...n, className: cls };
      }),
    [nodes]
  );

  return (
    <DesignatorContext.Provider value={designators ?? EMPTY_DESIGNATORS}>
    <div 
      className="flex-1 h-full relative" 
      ref={reactFlowWrapper} 
      style={probeMode ? { cursor: 'crosshair' } : undefined}
      onMouseMove={handleMouseMove}
    >
      <ReactFlow
        nodes={renderedNodes}
        edges={drawnEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={onConnectStart}
        onConnectEnd={onConnectEnd}
        onNodeDragStop={onNodeDragStop}
        onDrop={onDrop}
        onDragOver={onDragOver}
        onNodeClick={onNodeClick}
        onEdgeClick={handleEdgeClick}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        nodesConnectable={!isSimulating}
        connectionMode={ConnectionMode.Loose}
        defaultEdgeOptions={DEFAULT_EDGE_OPTIONS}
        snapToGrid={true}
        snapGrid={SNAP_GRID}
        proOptions={PRO_OPTIONS}
        fitView
      >
        {/* Drafting grid: 16px reads as guidance, the 8px default read as noise.
            Parts still snap at 4px (every node box is a multiple of 8, so pins
            land on the grid). */}
        <Background color="#cbd5e1" gap={16} size={1} />
        <Controls />
        <ViewportPortal>
          {branchDots.map(d => (
            <div
              key={`${d.x},${d.y}`}
              className="absolute w-2 h-2 rounded-full bg-slate-700 dark:bg-slate-300 pointer-events-none"
              style={{ transform: `translate(${d.x - 4}px, ${d.y - 4}px)` }}
            />
          ))}
        </ViewportPortal>
      </ReactFlow>

      {/* Connection point drop preview dot */}
      {previewJunction && (
        <>
          <div 
            className="absolute w-4 h-4 rounded-full bg-emerald-500/40 animate-ping pointer-events-none z-50 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: previewJunction.x * zoom + vpX,
              top: previewJunction.y * zoom + vpY,
            }}
          />
          <div 
            className="absolute w-2.5 h-2.5 rounded-full bg-emerald-500 border border-white shadow-md pointer-events-none z-50 -translate-x-1/2 -translate-y-1/2"
            style={{
              left: previewJunction.x * zoom + vpX,
              top: previewJunction.y * zoom + vpY,
            }}
          />
        </>
      )}
    </div>
    </DesignatorContext.Provider>
  );
});
