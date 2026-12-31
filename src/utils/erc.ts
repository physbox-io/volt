/**
 * Electrical rules check — the pre-flight that says what the solver silently
 * worked around.
 *
 * `generateSpiceNetlist` shunts every unconnected terminal to ground through
 * 1G, because ngspice refuses a singular matrix and a circuit that will not
 * solve is worse than one that solves oddly. The cost is that a floating op-amp
 * input, an unwired VCC pin or a transformer secondary with nowhere to go runs
 * anyway and produces a waveform that looks like an answer. This reads the same
 * pin list the netlist was built from and says which of those the run is
 * standing on.
 *
 * Nothing here changes what is simulated. It is commentary on a run that
 * happens either way.
 */
import type { Node } from '@xyflow/react';
import type { Advisory } from '../types/advisories';
import type { PinRef } from './spice';
import { nodeNetName, railVoltage, virtualNetPort } from './netNaming';
import { NON_SIMULATING_TYPES } from './spice';
import { pinBoxPart } from '../components/nodes/pinBoxParts';

/** The net every DC path is measured against. */
const GND = '0';

/** Pin ids written the way the part's datasheet writes them. */
const PIN_LABELS: Record<string, string> = {
  in_non: 'non-inverting input (+)',
  in_inv: 'inverting input (−)',
  vcc: 'VCC pin',
  vee: 'VEE pin',
  anode: 'anode',
  cathode: 'cathode',
  b: 'base',
  c: 'collector',
  e: 'emitter',
  g: 'gate',
  d: 'drain',
  s: 'source',
  wiper: 'wiper',
  ch1: 'channel 1',
  ch2: 'channel 2',
  clk: 'clock input',
  qbar: 'Q̅ output',
  p1: 'primary 1',
  p2: 'primary 2',
  s1: 'secondary 1',
  s2: 'secondary 2',
};

export function pinLabel(nodeType: string, handleId: string): string {
  const boxPin = pinBoxPart(nodeType)?.pins.find(p => p.id === handleId);
  if (boxPin?.label) return `${boxPin.label} pin`;
  const lower = handleId.toLowerCase();
  if (nodeType === 'dff') {
    const names: Record<string, string> = {
      d: 'D input', clk: 'clock input', q: 'Q output', qbar: 'Q̅ output',
    };
    if (names[lower]) return names[lower];
  }
  if (nodeType === 'sevenseg') {
    if (lower === 'common') return 'common pin';
    if (/^[a-g]$/.test(lower)) return `segment ${lower}`;
  }
  if (nodeType === 'timer555') {
    const names: Record<string, string> = {
      '1': 'GND (pin 1)', '2': 'TRIG (pin 2)', '3': 'OUT (pin 3)', '4': 'RESET (pin 4)',
      '5': 'CTRL (pin 5)', '6': 'THR (pin 6)', '7': 'DIS (pin 7)', '8': 'VCC (pin 8)',
    };
    if (names[handleId]) return names[handleId];
  }
  const known = PIN_LABELS[lower];
  if (known) return known;
  if (handleId === 'in') return 'input';
  if (handleId === 'out') return 'output';
  if (handleId === 'pos') return '+ terminal';
  if (handleId === 'neg') return '− terminal';
  if (handleId === 'gnd') return 'ground pin';
  return `pin ${handleId}`;
}

/**
 * Which of a part's terminals ngspice can actually push DC between.
 *
 * Read off what `spice.ts` emits for that part, not off what the symbol looks
 * like: a capacitor draws as two plates and emits a `C`, which blocks DC; an
 * op-amp draws as one block and emits a subcircuit whose VCC pin reaches
 * nothing but a clamp expression, so an unwired VCC really is floating and
 * really does need saying. A part not listed here has all its pins in one
 * group, which is right for the two-lead passives and for anything new.
 *
 * `'0'` in a group means the part reaches ground internally — a B-source
 * writing its output against node 0 does exactly that.
 */
export function dcPathGroups(nodeType: string, data: Record<string, unknown>, handles: string[]): string[][] {
  switch (nodeType) {
    // A capacitor is the definition of a DC block, and a current source is
    // treated as one by every SPICE topology check for the same reason: no
    // current flows through it because the circuit asked, so it cannot be what
    // gives a node its reference.
    case 'capacitor':
    case 'currentsource':
    case 'piezo':
      return [];
    // 1G probes. They will keep the matrix non-singular and they must not be
    // what silences this check, or every floating net with a scope clipped to
    // it reads as grounded.
    case 'scope':
    case 'sevenseg':
      return [];
    case 'multimeter':
      return data.mode === 'current' ? [handles] : [];
    // A MOSFET gate is insulated from the channel, so it has no DC path to drain or source.
    case 'nmos':
    case 'pmos':
      return [['d', 's']];
    case 'opamp':
      return [['in_non', 'in_inv'], ['out', GND]];
    case 'comparator':
      return [['in_pos', 'in_neg'], ['out', GND]];
    // Pins 1, 5 and 8 sit on the internal divider; OUT and DIS are driven
    // against pin 1. TRIG, RESET and THR are switch controls and reach nothing.
    case 'timer555':
      return [['1', '5', '8', '3', '7']];
    case 'and': case 'or': case 'nand': case 'nor': case 'xor': case 'not': case 'schmitt_inv':
      return [['out', GND]];
    case 'dff':
    case 'jk_ff':
      return [['q', GND], ['qbar', GND]];
    case 'counter':
      return [['q0', GND], ['q1', GND], ['q2', GND], ['q3', GND], ['rco', GND]];
    case 'shift_reg':
      return [['q0', GND], ['q1', GND], ['q2', GND], ['q3', GND], ['q4', GND], ['q5', GND], ['q6', GND], ['q7', GND]];
    case 'bcd_decoder':
      return [['a', GND], ['b', GND], ['c', GND], ['d', GND], ['e', GND], ['f', GND], ['g', GND]];
    case 'clock':
    case 'vco':
      return [['out', 'gnd']];
    case 'pll':
      return [['pc_out', 'gnd'], ['vco_out', 'gnd']];
    // Isolated optical / magnetic coupling: input and output sides have no DC path between them.
    case 'optocoupler':
      return [['anode', 'cathode'], ['collector', 'emitter']];
    case 'relay':
      return [['coil_pos', 'coil_neg'], ['com', 'no', 'nc']];
    // A transformer couples magnetically and not at DC, so a secondary with
    // nothing else on it is genuinely unreferenced — which is the case ngspice
    // would otherwise fail to solve.
    case 'transformer':
      return [['p1', 'p2'], ['s1', 's2']];
    // Both carry their own ground pin and internal pull-downs on every IO, so
    // every pin on the part is referenced whether or not it is wired.
    case 'mcu':
    case 'heltec_v4':
      return [[...handles, GND]];
    // A coil is a DC path end to end; the shaft is not a pin.
    case 'dcmotor':
      return [['a', 'b']];
    case 'stepper':
      return [['a1', 'a2'], ['b1', 'b2']];
    case 'fuse':
      return [['in', 'out']];
    // A source: one pin driven against the other.
    case 'meshsignal':
      return [['out', 'gnd']];
    // Outputs are switched to the supply rails; the inputs are logic and reach nothing.
    case 'hbridge':
      return [['out1', 'out2', 'vm', 'gnd']];
    // Phases are driven against the driver's ground; STEP, DIR and EN are logic.
    case 'stepdriver':
      return [['a1', 'a2', 'b1', 'b2', 'gnd']];
    default:
      return [handles];
  }
}

/** Terminals the operator has said to stop mentioning. */
function isIgnored(node: Node | undefined, handleId: string): boolean {
  const data = (node?.data ?? {}) as Record<string, unknown>;
  if (data.ercIgnore === true) return true;
  const list = data.ercIgnorePins;
  return Array.isArray(list) && list.includes(handleId);
}

class DisjointSet {
  private parent = new Map<string, string>();
  find(a: string): string {
    const p = this.parent.get(a);
    if (p === undefined) { this.parent.set(a, a); return a; }
    if (p === a) return a;
    const root = this.find(p);
    this.parent.set(a, root);
    return root;
  }
  union(a: string, b: string) {
    const ra = this.find(a), rb = this.find(b);
    if (ra !== rb) this.parent.set(ra, rb);
  }
}

export type ErcInput = {
  nodes: Node[];
  pins: PinRef[];
  portToNet: Record<string, string>;
  /** Reference designator for a node, e.g. `R3`. */
  nameOf: (nodeId: string) => string;
};

export function runErc({ nodes, pins, portToNet, nameOf }: ErcInput): Advisory[] {
  const out: Advisory[] = [];
  const nodeById = new Map(nodes.map(n => [n.id, n]));

  // A canvas with nothing on it is not a circuit with problems.
  const simulatingNodes = nodes.filter(n => !NON_SIMULATING_TYPES.has(n.type as string) && n.type !== 'ground' && n.type !== 'junction');
  if (simulatingNodes.length === 0) return out;

  // ── 1. A reference at all ────────────────────────────────────────────
  // Measured at the devices, not at the symbols: a ground flag dropped on the
  // canvas and never wired to anything gives the circuit a ground in the port
  // map and no reference at all in the netlist.
  const hasGround = pins.some(p => p.net === GND);
  if (!hasGround) {
    out.push({
      id: 'erc:no-ground',
      severity: 'warning',
      title: 'The circuit has no ground',
      detail:
        'Every voltage SPICE reports is measured against ground, and without one the solver picks its own reference. Drop a ground symbol on the node you want to call zero.',
    });
  }

  // ── 2. Terminals with nothing on them ────────────────────────────────
  // Multi-pin MCUs (Arduino Nano, ESP32, Pico, Heltec) almost always leave
  // most GPIOs unused, and they already carry internal pull-downs on every IO.
  // Suppress per-pin floating warnings for an MCU that has at least one wired pin.
  const connectedMcuIds = new Set(
    pins.filter(p => p.connected && (p.nodeType === 'mcu' || p.nodeType === 'heltec_v4')).map(p => p.nodeId),
  );
  const connectedScopeCh1Ids = new Set(
    pins.filter(p => p.connected && p.nodeType === 'scope' && p.handleId === 'ch1').map(p => p.nodeId),
  );
  const floatingPins = pins.filter(
    p =>
      !p.connected &&
      !isIgnored(nodeById.get(p.nodeId), p.handleId) &&
      !connectedMcuIds.has(p.nodeId) &&
      // `rf_source` `mod_in` is an optional external-modulation input (internal AM/FM/CW/RX leaves it open).
      !(p.nodeType === 'rf_source' && p.handleId === 'mod_in') &&
      // `scope` `ch2` is an optional second probe when `ch1` is already connected.
      !(p.nodeType === 'scope' && p.handleId === 'ch2' && connectedScopeCh1Ids.has(p.nodeId)) &&
      // `timer555` pin 5 (`CTRL`) has an internal 5k/10k divider and is commonly left open.
      !(p.nodeType === 'timer555' && p.handleId === '5') &&
      // `lm386` gain pins (1, 8) and BYPASS (7) sit on its internal resistors and are open in the minimum-parts circuit.
      !(p.nodeType === 'lm386' && ['1', '7', '8'].includes(p.handleId)) &&
      // Optional unused outputs on counters and flip-flops are commonly left open.
      !(p.nodeType === 'counter' && p.handleId === 'rco') &&
      !((p.nodeType === 'jk_ff' || p.nodeType === 'dff') && p.handleId === 'qbar'),
  );
  for (const p of floatingPins) {
    out.push({
      id: `erc:floating:${p.nodeId}:${p.handleId}`,
      severity: 'warning',
      nodeId: p.nodeId,
      title: `${nameOf(p.nodeId)} — ${pinLabel(p.nodeType, p.handleId)} is not connected`,
      detail:
        'The run holds it at ground through a 1GΩ resistor so the solver has something to solve, which means the waveform is a real answer to a circuit you did not draw.',
    });
  }

  // ── 3. A name nothing else answers to ────────────────────────────────
  // Two pins a screen apart share a net by carrying the same label, so a label
  // written once is a wire drawn to nowhere — and it looks exactly like a wire
  // drawn to somewhere.
  const devicePinsPerNet = new Map<string, number>();
  for (const p of pins) {
    if (!p.connected) continue;
    devicePinsPerNet.set(p.net, (devicePinsPerNet.get(p.net) ?? 0) + 1);
  }
  const namedSeen = new Set<string>();
  for (const node of nodes) {
    const name = nodeNetName(node.type, node.data);
    if (!name) continue;
    const net = portToNet[`${node.id}-in`] ?? portToNet[virtualNetPort(name)];
    if (!net || net === GND) continue;
    if (namedSeen.has(net)) continue;
    const namedOnNet = nodes.filter(n => {
      const nm = nodeNetName(n.type, n.data);
      return !!nm && (portToNet[`${n.id}-in`] ?? portToNet[virtualNetPort(nm)]) === net;
    });
    const devicePinCount = devicePinsPerNet.get(net) ?? 0;
    const hasRailOnNet = namedOnNet.some(n => n.type === 'powerrail');
    // A power rail drives its net, so 1+ device pin is valid; a net label only
    // joins symbols by name, so a single label with <= 1 device pin goes nowhere.
    const isLonely = hasRailOnNet
      ? devicePinCount === 0
      : devicePinCount === 0 || (namedOnNet.length < 2 && devicePinCount <= 1);
    if (!isLonely) continue;
    namedSeen.add(net);
    out.push({
      id: `erc:lonely-net:${net}`,
      severity: 'advisory',
      nodeId: node.id,
      title: `Nothing else is on the net "${name}"`,
      detail:
        'A net label joins pins that carry the same name. Only this symbol does, so nothing is connected to it — check the spelling on the other end.',
    });
  }

  // ── 3b. Conflicting power rails & zero-impedance voltage-source loops ─
  const railsByNet = new Map<string, { node: Node; voltage: number }[]>();
  for (const node of nodes) {
    if (node.type !== 'powerrail') continue;
    const name = nodeNetName(node.type, node.data);
    if (!name) continue;
    const net = portToNet[`${node.id}-in`] ?? portToNet[virtualNetPort(name)];
    if (!net) continue;
    const voltage = railVoltage(node.data);
    if (net === GND) {
      if (Math.abs(voltage) > 1e-6) {
        out.push({
          id: `erc:rail-short-gnd:${node.id}`,
          severity: 'warning',
          nodeId: node.id,
          title: `Power rail "${name}" (${voltage}V) is shorted to ground`,
          detail:
            'This power rail is connected directly to ground, which shorts the supply. Remove the short or change the net name.',
        });
      }
      continue;
    }
    const list = railsByNet.get(net) ?? [];
    list.push({ node, voltage });
    railsByNet.set(net, list);
  }
  for (const [net, rails] of railsByNet) {
    const first = rails[0];
    const conflicting = rails.find(r => Math.abs(r.voltage - first.voltage) > 1e-6);
    if (conflicting) {
      out.push({
        id: `erc:rail-conflict:${net}`,
        severity: 'warning',
        nodeId: conflicting.node.id,
        title: `Conflicting power rails (${first.voltage}V and ${conflicting.voltage}V) on the same net`,
        detail:
          'Two power rails with different voltages are wired together. SPICE cannot hold one node at two voltages, so only the first rail is simulated.',
      });
    }
  }

  // Detect cycles of zero-impedance voltage sources, ammeters, power rails, and ideal inductors.
  const zDs = new DisjointSet();
  const checkZeroZBranch = (netA: string | undefined, netB: string | undefined, nodeId: string, label: string) => {
    if (!netA || !netB) return;
    if (netA === netB || zDs.find(netA) === zDs.find(netB)) {
      out.push({
        id: `erc:vsource-loop:${nodeId}`,
        severity: 'warning',
        nodeId,
        title: `${label} forms a voltage-source loop or short`,
        detail:
          'Ideal voltage sources, ammeters, and zero-resistance inductors cannot be shorted or wired in parallel loops — SPICE will fail with a singular matrix.',
      });
    } else {
      zDs.union(netA, netB);
    }
  };
  for (const [net, rails] of railsByNet) {
    checkZeroZBranch(net, GND, rails[0].node.id, `Power rail ${nameOf(rails[0].node.id)}`);
  }
  for (const node of simulatingNodes) {
    const type = node.type ?? '';
    const d = (node.data ?? {}) as Record<string, unknown>;
    if (type === 'voltage' || type === 'acvoltage') {
      checkZeroZBranch(portToNet[`${node.id}-pos`], portToNet[`${node.id}-neg`], node.id, nameOf(node.id));
    } else if (type === 'signalgen') {
      checkZeroZBranch(portToNet[`${node.id}-out`], portToNet[`${node.id}-gnd`], node.id, nameOf(node.id));
    } else if (type === 'multimeter' && d.mode === 'current') {
      checkZeroZBranch(portToNet[`${node.id}-pos`], portToNet[`${node.id}-neg`], node.id, nameOf(node.id));
    } else if (type === 'inductor') {
      checkZeroZBranch(portToNet[`${node.id}-in`], portToNet[`${node.id}-out`], node.id, nameOf(node.id));
    }
  }

  // ── 4. Nets with no DC path to ground ────────────────────────────────
  const ds = new DisjointSet();
  ds.find(GND);
  const handlesByNode = new Map<string, string[]>();
  for (const p of pins) {
    const list = handlesByNode.get(p.nodeId);
    if (list) list.push(p.handleId);
    else handlesByNode.set(p.nodeId, [p.handleId]);
  }
  /*
   * A power rail is a source against ground, so it references its net — but it
   * has no device of its own and therefore no terminals in the pin list, which
   * would leave an op-amp fed only by a `+12V` flag looking unreferenced. The
   * rail nets are joined to ground here, matching the `V_rail_<net> <net> 0`
   * card `spice.ts` emits for each of them.
   */
  for (const node of nodes) {
    if (node.type !== 'powerrail') continue;
    const name = nodeNetName(node.type, node.data);
    if (!name) continue;
    const net = portToNet[`${node.id}-in`] ?? portToNet[virtualNetPort(name)];
    if (net) ds.union(net, GND);
  }

  for (const [nodeId, handles] of handlesByNode) {
    const node = nodeById.get(nodeId);
    const type = node?.type ?? '';
    const netOf = (h: string) => (h === GND ? GND : portToNet[`${nodeId}-${h}`]);
    for (const group of dcPathGroups(type, (node?.data ?? {}) as Record<string, unknown>, handles)) {
      const nets = group.map(netOf).filter((n): n is string => !!n);
      for (let i = 1; i < nets.length; i++) ds.union(nets[0], nets[i]);
    }
  }

  // A pin already reported as floating explains its own net; saying the same
  // thing twice in different words is how a warning panel becomes noise.
  const floatingNets = new Set(floatingPins.map(p => p.net));
  const islanded = new Set<string>();
  for (const p of pins) {
    if (!p.connected || p.net === GND) continue;
    if (floatingNets.has(p.net)) continue;
    if (ds.find(p.net) === ds.find(GND)) continue;
    islanded.add(p.net);
  }
  for (const net of islanded) {
    const on = pins.filter(p => p.net === net);
    const parts = [...new Set(on.map(p => nameOf(p.nodeId)))].join(', ');
    out.push({
      id: `erc:no-dc-path:${net}`,
      severity: 'advisory',
      nodeId: on[0]?.nodeId,
      title: `No DC path to ground from ${parts}`,
      detail:
        'Only capacitors, current sources or a transformer winding reach this part of the circuit, so its DC level is not set by anything. The run pins it to ground through 1GΩ; a real bench supply would not.',
    });
  }

  return out;
}
