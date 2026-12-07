// ---------------------------------------------------------------------------
// Schematic -> PCB Net Extraction
//
// Turns the React Flow graph into electrical nets (groups of pins that must be
// connected by copper) and decides which schematic symbols become physical
// parts on the board.
//
// Connectivity is delegated to buildPortAdjacency() in graphTopology.ts, which
// already handles junction pass-throughs and merges every ground symbol onto a
// virtual 'GND-global' port. That is the same graph the SPICE netlist is built
// from, so the board and the simulation agree on what is connected.
// ---------------------------------------------------------------------------

import type { Node, Edge } from '@xyflow/react';
import { buildPortAdjacency } from './graphTopology';
import type { ComponentFootprint } from './pcbFootprints';
import { getEffectiveMcuConfig, MCU_PRESETS } from './mcuConfig';
import { isVirtualPortKey, netKey, netNameFromVirtualPort } from './netNaming';
import type { RawNodeData } from '../types/nodes';
import {
  isLogicGateType,
  isPositiveSupplyRailName,
  normalizeLogicIcFamily,
  resolveLogicHandlePin,
  resolveLogicPowerNets,
} from './logicIcPackages';

export { resolveLogicPowerNets };

/** What a schematic symbol becomes on the physical board. */
export type NodeRole =
  /** A real part with a footprint (resistor, LED, IC...). */
  | 'component'
  /** A real part, but one the user wires the outside world to (sources, boards). */
  | 'connector'
  /** Merges nets but has no physical presence (ground, junction). */
  | 'virtual'
  /** Test equipment - excluded from the board entirely (scope, multimeter). */
  | 'instrument';

// A net label and a power rail are pure connectivity: they merge nets by name
// and never become a part on the board.
const VIRTUAL_TYPES = new Set(['ground', 'junction', 'netlabel', 'powerrail']);
const INSTRUMENT_TYPES = new Set(['scope', 'multimeter']);
const CONNECTOR_TYPES = new Set([
  'voltage',
  'acvoltage',
  'signalgen',
  'currentsource',
  'clock',
  'mcu',
  'heltec_v4',
]);

export function classifyNode(nodeType?: string): NodeRole {
  const t = (nodeType || '').toLowerCase();
  if (VIRTUAL_TYPES.has(t)) return 'virtual';
  if (INSTRUMENT_TYPES.has(t)) return 'instrument';
  if (CONNECTOR_TYPES.has(t)) return 'connector';
  return 'component';
}

/** True if the node is explicitly excluded from PCB export ("Sim only"). */
export function isExcludedFromPcb(node?: Pick<Node, 'data'> | null): boolean {
  return Boolean((node?.data as Record<string, unknown> | undefined)?.excludeFromPcb);
}

/** True if the node gets a footprint placed on the board. */
export function isPhysical(nodeType?: string): boolean {
  const role = classifyNode(nodeType);
  return role === 'component' || role === 'connector';
}

/** True if a specific node instance should be placed and routed on the PCB. */
export function isPhysicalNode(node?: Pick<Node, 'type' | 'data'> | null): boolean {
  return Boolean(node) && isPhysical(node!.type) && !isExcludedFromPcb(node);
}

/** A reference to one pin of one placed part. */
export interface PortRef {
  nodeId: string;
  handleId: string;
  /** Canonical port key, `${nodeId}-${handleId}` — matches graphTopology. */
  key: string;
}

export interface PcbNet {
  id: string;
  /** Display name: 'GND' for ground, a label's or rail's own name where one
   *  is on the net ('+5V', 'SDA'), otherwise N1, N2, ... */
  name: string;
  isGround: boolean;
  /** Pins on physical parts only. Virtual/instrument ports are stripped. */
  ports: PortRef[];
}

export interface NetExtractionResult {
  nets: PcbNet[];
  /** Port key -> net id, for every port on a physical part. */
  portToNet: Record<string, string>;
  warnings: string[];
}

function parsePortKey(key: string): { nodeId: string; handleId: string } | null {
  const idx = key.indexOf('-');
  if (idx <= 0) return null;
  return { nodeId: key.slice(0, idx), handleId: key.slice(idx + 1) };
}

/**
 * Groups ports into electrical nets via connected components over the
 * schematic's port adjacency graph.
 *
 * Nets that end up with fewer than two physical pins are dropped — they need
 * no copper (e.g. a net that only touches a multimeter probe).
 */
export function extractNets(nodes: Node[], edges: Edge[]): NetExtractionResult {
  const warnings: string[] = [];
  const adj = buildPortAdjacency(nodes, edges);

  const nodeById = new Map<string, Node>();
  nodes.forEach(n => nodeById.set(n.id, n));

  // Port keys use `${nodeId}-${handleId}`, and node ids may themselves contain
  // '-', so resolve the node by longest-matching-id rather than first dash.
  const resolvePort = (key: string): { nodeId: string; handleId: string } | null => {
    if (isVirtualPortKey(key)) return null;
    let best: { nodeId: string; handleId: string } | null = null;
    for (const id of nodeById.keys()) {
      if (key.startsWith(id + '-')) {
        if (!best || id.length > best.nodeId.length) {
          best = { nodeId: id, handleId: key.slice(id.length + 1) };
        }
      }
    }
    return best ?? parsePortKey(key);
  };

  const visited = new Set<string>();
  const rawGroups: { keys: string[]; touchesGround: boolean; names: string[] }[] = [];

  for (const start of Object.keys(adj)) {
    if (visited.has(start)) continue;
    const queue = [start];
    visited.add(start);
    const keys: string[] = [];
    const names = new Set<string>();
    let touchesGround = false;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      if (curr === 'GND-global') {
        touchesGround = true;
      } else if (isVirtualPortKey(curr)) {
        const name = netNameFromVirtualPort(curr);
        if (name) names.add(name);
      } else {
        keys.push(curr);
      }
      for (const nb of adj[curr] || []) {
        if (!visited.has(nb)) {
          visited.add(nb);
          queue.push(nb);
        }
      }
    }
    // Sorted so a net carrying two names is called the same thing on every
    // run, however the graph happened to be walked.
    rawGroups.push({ keys, touchesGround, names: [...names].sort() });
  }

  const nets: PcbNet[] = [];
  const portToNet: Record<string, string> = {};
  let netCounter = 0;

  /*
   * Net ids are what the router, the Gerber writer and the drill file all key
   * on, so two nets may not share one. A label is free to be called `N1`, and
   * `+5V` and `+5v` are one name but could arrive as two, so an id already
   * taken gets a suffix rather than quietly merging two nets in the exporter.
   */
  const usedIds = new Set<string>();
  const uniqueNetId = (base: string) => {
    let id = base;
    for (let n = 2; usedIds.has(id); n++) id = `${base}_${n}`;
    usedIds.add(id);
    return id;
  };
  usedIds.add('GND');

  const hasPhysicalLogicIc = nodes.some(n => isPhysicalNode(n) && isLogicGateType(n.type));
  const explicitLogicSupplyNames = new Set<string>();
  if (hasPhysicalLogicIc) {
    for (const n of nodes) {
      if (!isPhysicalNode(n) || !isLogicGateType(n.type)) continue;
      const d = (n.data ?? {}) as { vccNet?: string; gndNet?: string };
      if (typeof d.vccNet === 'string' && d.vccNet.trim()) {
        explicitLogicSupplyNames.add(d.vccNet.trim().toUpperCase());
      }
      if (typeof d.gndNet === 'string' && d.gndNet.trim()) {
        explicitLogicSupplyNames.add(d.gndNet.trim().toUpperCase());
      }
    }
  }

  for (const group of rawGroups) {
    const ports: PortRef[] = [];
    for (const key of group.keys) {
      const parsed = resolvePort(key);
      if (!parsed) continue;
      const node = nodeById.get(parsed.nodeId);
      if (!node) {
        warnings.push(`Net references unknown node '${parsed.nodeId}' — ignored.`);
        continue;
      }
      if (!isPhysicalNode(node)) continue;
      ports.push({ nodeId: parsed.nodeId, handleId: parsed.handleId, key });
    }

    if (ports.length === 0) continue;

    const isGround = group.touchesGround;
    const name = isGround ? 'GND' : (group.names[0] ?? '');
    const id = isGround ? 'GND' : uniqueNetId(name ? netKey(name) : `N${++netCounter}`);

    if (ports.length === 1 && !isGround) {
      // Keep single-pin power rails or DC voltage source positive terminals when
      // the circuit contains logic ICs whose implicit VCC/GND pins will attach to them.
      const solePort = ports[0];
      const soleNode = nodeById.get(solePort.nodeId);
      const isCandidateLogicSupply =
        hasPhysicalLogicIc &&
        (isPositiveSupplyRailName(name) ||
          explicitLogicSupplyNames.has(name.trim().toUpperCase()) ||
          ((soleNode?.type || '').toLowerCase() === 'voltage' &&
            solePort.handleId.toLowerCase() === 'pos'));
      if (!isCandidateLogicSupply) {
        // A single physical pin with nothing else on the net: nothing to route.
        warnings.push(
          `Net ${id} touches only one component pin (${ports[0].key}) — no copper needed.`
        );
        continue;
      }
    }

    const net: PcbNet = { id, name: name || id, isGround, ports };
    nets.push(net);
    ports.forEach(p => { portToNet[p.key] = id; });
  }

  // Ground net should sort first; it is usually the biggest and routed first.
  nets.sort((a, b) => (a.isGround === b.isGround ? 0 : a.isGround ? -1 : 1));

  return { nets, portToNet, warnings };
}

// ---------------------------------------------------------------------------
// Handle -> footprint pin mapping
// ---------------------------------------------------------------------------

/**
 * Ordered handle lists per node type. The index into the array is the index of
 * the footprint pad the handle maps to, used when the handle id does not
 * directly match a pad's pinNumber.
 *
 * Handle names mirror the getNet() calls in spice.ts, which is the de-facto
 * registry of pin names for each component type.
 */
const HANDLE_ORDER: Record<string, string[]> = {
  resistor: ['in', 'out'],
  capacitor: ['in', 'out'],
  inductor: ['in', 'out'],
  ldr: ['in', 'out'],
  switch: ['in', 'out', 'nc'],
  diode: ['anode', 'cathode'],
  zener: ['anode', 'cathode'],
  led: ['anode', 'cathode'],
  voltage: ['pos', 'neg'],
  acvoltage: ['pos', 'neg'],
  currentsource: ['pos', 'neg'],
  signalgen: ['out', 'gnd'],
  speaker: ['in', 'gnd'],
  microphone: ['out', 'gnd'],
  // POT-3PIN puts the wiper on the centre pad.
  potentiometer: ['in', 'wiper', 'out'],
  transformer: ['p1', 'p2', 's1', 's2'],
  dff: ['d', 'clk', 'q', 'qbar'],
  sevenseg: ['common', 'a', 'b', 'c', 'd', 'e', 'f', 'g'],
  and: ['in1', 'in2', 'out'],
  or: ['in1', 'in2', 'out'],
  nand: ['in1', 'in2', 'out'],
  nor: ['in1', 'in2', 'out'],
  xor: ['in1', 'in2', 'out'],
  not: ['in1', 'out'],
  schmitt_inv: ['in1', 'out'],
  // TO-92, flat face towards viewer: 1 = Emitter, 2 = Base, 3 = Collector.
  npn: ['e', 'b', 'c'],
  pnp: ['e', 'b', 'c'],
  // TO-220 power MOSFET: 1 = Gate, 2 = Drain, 3 = Source.
  nmos: ['g', 'd', 's'],
  pmos: ['g', 'd', 's'],
  mcu: ['D0', 'D1', 'D2', 'D3', 'GND', '5V', 'A1', 'A0'],
  heltec_v4: ['3V3', 'GND', 'GPIO_1', 'GPIO_3', 'GPIO_33', 'GPIO_36', 'GPIO_37', 'GPIO_41'],
  // Board-only parts. Pin headers and vias name their handles after the pad
  // number, so they resolve by direct match and need no entry here.
  jumper: ['a', 'b'],
  dcmotor: ['a', 'b'],
  stepper: ['a1', 'a2', 'b1', 'b2'],
  // RF & Radio components
  rf_source: ['out', 'gnd', 'mod_in'],
  antenna_tx: ['in', 'gnd'],
  crystal: ['in', 'out'],
  varcap: ['in', 'out'],
  varactor: ['anode', 'cathode'],
  njf: ['d', 's', 'g'],
  pjf: ['d', 's', 'g'],
  tline: ['in', 'gnd_in', 'out', 'gnd_out'],
  rf_mixer: ['rf_in', 'lo_in', 'if_out', 'gnd'],
  fuse: ['in', 'out'],
  meshsignal: ['out', 'gnd'],
  hbridge: ['vm', 'gnd', 'in1', 'in2', 'out1', 'out2'],
  // RF, Timing & Analog/Mixed-Signal ICs
  pll: ['ref', 'sig_in', 'vco_in', 'pc_out', 'vco_out', 'gnd'],
  vco: ['vctrl', 'out', 'gnd'],
  comparator: ['in_pos', 'in_neg', 'out', 'vcc', 'vee'],
  vreg: ['in', 'gnd', 'out'],
  analog_switch: ['in', 'out', 'ctrl', 'gnd'],
  // Power, Switching & Isolation
  relay: ['coil_pos', 'coil_neg', 'com', 'no', 'nc'],
  optocoupler: ['anode', 'cathode', 'emitter', 'collector'],
  bridge_rect: ['ac1', 'ac2', 'pos', 'neg'],
  scr: ['cathode', 'anode', 'gate'],
  triac: ['mt1', 'mt2', 'gate'],
  tvs: ['anode', 'cathode'],
  // Digital ICs (DIP-16: pins 1..8 left top->bottom, pins 9..16 right bottom->top)
  counter: ['clk', 'rst', '_nc3', '_nc4', '_nc5', '_nc6', '_nc7', '_nc8', '_nc9', 'rco', 'q3', 'q2', 'q1', 'q0'],
  shift_reg: ['ser', 'srclk', 'rclk', 'rst', '_nc5', '_nc6', '_nc7', '_nc8', 'q7', 'q6', 'q5', 'q4', 'q3', 'q2', 'q1', 'q0'],
  bcd_decoder: ['b0', 'b1', 'b2', 'b3', '_nc5', '_nc6', '_nc7', '_nc8', 'g', 'f', 'e', 'd', 'c', 'b', 'a'],
  jk_ff: ['j', 'clk', 'k', 'clr', 'q', 'qbar'],
  clock: ['out', 'gnd'],
  // Transducers & Sensors
  piezo: ['pos', 'neg'],
  servo: ['vcc', 'gnd', 'pwm'],
  thermistor: ['in', 'out'],
  photodiode: ['anode', 'cathode'],
  rgb_led: ['r', 'common', 'g', 'b'],
};

function buildHeltecV4PinOverride(): Record<string, string> {
  const map: Record<string, string> = {};
  const preset = MCU_PRESETS.find(p => p.key === 'heltec_v4');
  if (preset) {
    for (const pin of preset.config.pins) {
      if (pin.pinNumber === undefined) continue;
      const num = String(pin.pinNumber);
      map[pin.id] = num;
      if (pin.label) map[pin.label] = num;
    }
  }
  // Legacy / alias handle ids used by HeltecV4Node
  map['3V3'] ??= '1';
  map['GND'] = '2';
  map['GND_2'] = '20';
  map['GND2'] = '20';
  return map;
}

/**
 * Explicit handle -> pin number overrides, where a part's schematic handles do
 * not map onto consecutive footprint pads. Single op-amp in a DIP-8 is the
 * classic case (pins 1, 5 and 8 are unused).
 */
const HANDLE_PIN_OVERRIDE: Record<string, Record<string, string>> = {
  // Pololu stepper-driver carrier: 1 EN … 7 STEP, 8 DIR down one side;
  // 9 GND, 10 VDD, 11 1B, 12 1A, 13 2A, 14 2B, 15 GND, 16 VMOT up the other.
  stepdriver: {
    en: '1',
    step: '7',
    dir: '8',
    a2: '11',
    a1: '12',
    b1: '13',
    b2: '14',
    gnd: '15',
    vm: '16',
  },
  // Single op-amp in a DIP-8 (LM741: pins 1, 5, 8 unused).
  opamp: {
    in_inv: '2',
    in_non: '3',
    vee: '4',
    out: '6',
    vcc: '7',
  },
  // Standard 10-pin 7-segment display (5161AS / Kingbright SC56-11):
  // bottom row 1=e, 2=d, 3=COM, 4=c, 5=dp; top row 6=b, 7=a, 8=COM, 9=f, 10=g.
  sevenseg: {
    e: '1',
    d: '2',
    common: '3',
    c: '4',
    dp: '5',
    b: '6',
    a: '7',
    f: '9',
    g: '10',
  },
  // 7474-style D flip-flop in a DIP-14.
  dff: {
    d: '2',
    clk: '3',
    q: '5',
    qbar: '6',
  },
  // 6x6mm tact switch: pads 1/2 are one pole, 3/4 the other.
  switch: {
    in: '1',
    out: '3',
  },
  // LM393 dual comparator in DIP-8 (Channel A: 1=OUT, 2=IN-, 3=IN+, 4=VEE/GND, 8=VCC).
  comparator: {
    out: '1',
    in_neg: '2',
    in_pos: '3',
    vee: '4',
    vcc: '8',
  },
  // Optocoupler in DIP-8 across isolation barrier (1=A, 2=K, 5=E, 6=C).
  optocoupler: {
    anode: '1',
    cathode: '2',
    emitter: '5',
    collector: '6',
  },
  // 74HC595 8-bit SIPO shift register in DIP-16.
  shift_reg: {
    q1: '1',
    q2: '2',
    q3: '3',
    q4: '4',
    q5: '5',
    q6: '6',
    q7: '7',
    rst: '10',
    srclk: '11',
    rclk: '12',
    ser: '14',
    q0: '15',
  },
  // 74HC161 4-bit synchronous binary counter in DIP-16.
  counter: {
    rst: '1',
    clk: '2',
    q3: '11',
    q2: '12',
    q1: '13',
    q0: '14',
    rco: '15',
  },
  // CD4511 BCD-to-7-segment latch/decoder/driver in DIP-16.
  bcd_decoder: {
    b1: '1',
    b2: '2',
    b3: '6',
    b0: '7',
    e: '9',
    d: '10',
    c: '11',
    b: '12',
    a: '13',
    g: '14',
    f: '15',
  },
  // Heltec WiFi LoRa 32 V4 (all 36 pins from MCU_PRESETS.heltec_v4)
  heltec_v4: buildHeltecV4PinOverride(),
};

export interface PinMapping {
  pinNumber: string | number;
  padIndex: number;
}

/**
 * Resolves a schematic handle id to a specific pad on a footprint.
 *
 * Returns undefined when there is no defensible mapping. Callers must treat
 * that as an error and surface it — silently falling back to pad 0 (as the
 * original implementation did) shorts both ends of a two-pin part together.
 */
export function resolveHandleToPin(
  nodeType: string | undefined,
  handleId: string,
  footprint: ComponentFootprint,
  customNodeData?: RawNodeData
): PinMapping | undefined {
  const pads = footprint.pads;
  if (pads.length === 0) return undefined;

  const type = (nodeType || '').toLowerCase();
  const handle = (handleId || '').trim();

  // 0. Family-aware logic IC pinout mapping (74HC / CD4000 / 74LVC1G).
  if (isLogicGateType(type)) {
    const declaredFamily =
      typeof customNodeData?.icFamily === 'string'
        ? normalizeLogicIcFamily(customNodeData.icFamily)
        : undefined;
    const unitIndex =
      typeof (customNodeData as Record<string, unknown> | undefined)?.__logicUnitIndex === 'number'
        ? ((customNodeData as Record<string, unknown>).__logicUnitIndex as number)
        : 0;
    const logicPin = resolveLogicHandlePin(
      type,
      handle,
      declaredFamily,
      unitIndex,
      footprint.packageId
    );
    if (logicPin !== undefined) {
      const idx = pads.findIndex(p => String(p.pinNumber) === logicPin);
      if (idx >= 0) return { pinNumber: pads[idx].pinNumber, padIndex: idx };
    }
  }

  // 1. Explicit override table (only when the footprint actually contains the
  //    table's pin range; e.g. an 8-pin header on a heltec_v4 falls through to
  //    HANDLE_ORDER instead of mixing override and positional pad indices).
  //    Dual op-amps in DIP-8 (TL072, LM358, MCP6002, NE5532, OPA2134) use
  //    channel A on pins 1=OUT, 2=IN-, 3=IN+, 4=VEE, 8=VCC instead of LM741's 6=OUT, 7=VCC.
  const DUAL_OPAMP_MODELS = new Set(['tl072', 'lm358', 'mcp6002', 'ne5532', 'opa2134']);
  const opampModel = type === 'opamp' && typeof customNodeData?.model === 'string'
    ? customNodeData.model.trim().toLowerCase()
    : '';
  const mosModel = (type === 'nmos' || type === 'pmos') && typeof customNodeData?.model === 'string'
    ? customNodeData.model.trim().toLowerCase()
    : '';
  // Small-signal TO-92 / SOT-23 MOSFET pinouts differ from TO-220 (1=G, 2=D, 3=S):
  //   2N7000 (TO-92): 1=S, 2=G, 3=D
  //   BS170  (TO-92): 1=D, 2=G, 3=S
  //   BSS84  (SOT-23): 1=G, 2=S, 3=D
  const mosPinOverride: Record<string, string> | undefined =
    mosModel === '2n7000' ? { s: '1', g: '2', d: '3' }
      : mosModel === 'bs170' ? { d: '1', g: '2', s: '3' }
        : mosModel === 'bss84' ? { g: '1', s: '2', d: '3' }
          : undefined;
  const regModel = type === 'vreg' && typeof customNodeData?.regModel === 'string'
    ? customNodeData.regModel.trim().toLowerCase()
    : '';
  // LM317 (TO-220) and AMS1117-3.3 (SOT-223) use pin 1=ADJ/GND, 2=OUT, 3=IN
  // (unlike 78xx TO-220 which is 1=IN, 2=GND, 3=OUT).
  const vregPinOverride: Record<string, string> | undefined =
    (regModel === 'lm317' || regModel === 'ams1117_3v3')
      ? { gnd: '1', out: '2', in: '3' }
      : undefined;
  const isSpdtSwitch = type === 'switch' && customNodeData?.switchType === 'spdt';
  const overrideTable = (type === 'opamp' && DUAL_OPAMP_MODELS.has(opampModel))
    ? { out: '1', in_inv: '2', in_non: '3', vee: '4', vcc: '8' }
    : isSpdtSwitch
      ? undefined
      : vregPinOverride ?? mosPinOverride ?? HANDLE_PIN_OVERRIDE[type];
  if (overrideTable) {
    const maxPin = Math.max(
      0,
      ...Object.values(overrideTable).map(v => parseInt(v, 10)).filter(n => !Number.isNaN(n))
    );
    if (maxPin === 0 || pads.length >= maxPin) {
      const override = overrideTable[handle];
      if (override !== undefined) {
        const idx = pads.findIndex(p => String(p.pinNumber) === override);
        if (idx >= 0) return { pinNumber: pads[idx].pinNumber, padIndex: idx };
      }
    }
  }

  // 2. Direct match against a pad's pin number (555 '1'..'8', headers, pin names, etc).
  const direct = pads.findIndex(
    p => String(p.pinNumber).toLowerCase() === handle.toLowerCase()
  );
  if (direct >= 0) return { pinNumber: pads[direct].pinNumber, padIndex: direct };

  // 2b. MCU pin lookup (custom or default)
  if (type === 'mcu') {
    const mcuConfig = getEffectiveMcuConfig(customNodeData);
    const mcuPins = mcuConfig.pins;
    const pinIdx = mcuPins.findIndex(p =>
      p.id.toLowerCase() === handle.toLowerCase() || (p.label && p.label.toLowerCase() === handle.toLowerCase())
    );
    if (pinIdx >= 0) {
      const pin = mcuPins[pinIdx];
      // Try match by pin.pinNumber or pin.id
      if (pin.pinNumber !== undefined) {
        const pIdx = pads.findIndex(p => String(p.pinNumber).toLowerCase() === String(pin.pinNumber).toLowerCase());
        if (pIdx >= 0) return { pinNumber: pads[pIdx].pinNumber, padIndex: pIdx };
      }
      const idIdx = pads.findIndex(p => String(p.pinNumber).toLowerCase() === pin.id.toLowerCase());
      if (idIdx >= 0) return { pinNumber: pads[idIdx].pinNumber, padIndex: idIdx };
      // Try positional index
      if (pinIdx < pads.length) {
        return { pinNumber: pads[pinIdx].pinNumber, padIndex: pinIdx };
      }
    }
  }

  // 3. Positional mapping from the type's canonical handle order.
  const order = HANDLE_ORDER[type];
  if (order) {
    const pos = order.findIndex(h => h.toLowerCase() === handle.toLowerCase());
    if (pos >= 0 && pos < pads.length) {
      return { pinNumber: pads[pos].pinNumber, padIndex: pos };
    }
  }

  // 4. Generic two-terminal fallback for unknown types (only when the type has no canonical HANDLE_ORDER).
  if (!order && pads.length === 2) {
    const first = ['in', 'anode', 'pos', 'a', '1', 'p1'];
    const second = ['out', 'cathode', 'neg', 'k', 'b', '2', 'p2', 'gnd'];
    const h = handle.toLowerCase();
    if (first.includes(h)) {
      return { pinNumber: pads[0].pinNumber, padIndex: 0 };
    }
    if (second.includes(h)) {
      return { pinNumber: pads[1].pinNumber, padIndex: 1 };
    }
  }

  return undefined;
}
