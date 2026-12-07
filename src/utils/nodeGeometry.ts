import type { Node, Edge } from '@xyflow/react';
import type { RawNodeData } from '../types/nodes';
import { getNodeDimensions, getSchematicPath } from './edgeRouting';

// Component types the rotate control is offered for: every part whose symbol
// and handle geometry follow `data.orientation`. Two-terminal passives and
// semiconductors, the sources, the instruments, the jumper, the potentiometer,
// and the pin header - a header is a strip, and which way the strip runs is a
// placement decision as ordinary as it is for a resistor.
export const ORIENTABLE_NODE_TYPES = [
  // Two-terminal passives and semiconductors.
  'resistor', 'capacitor', 'inductor', 'diode', 'zener', 'tvs', 'led', 'photodiode', 'switch', 'ldr', 'thermistor', 'piezo', 'scr', 'triac',
  // Sources. These default to upright, unlike everything else here.
  'voltage', 'acvoltage', 'currentsource',
  // Instruments: the body stays upright, the leads move.
  'multimeter', 'speaker', 'microphone', 'signalgen',
  // Board-only, but still a two-lead part on the canvas.
  'jumper',
  // Three terminals, but the wiper is the odd one out and rides along.
  'potentiometer',
  // Numbered pads rather than leads, but it rotates like anything else.
  'pinheader',
];

/**
 * The four orientations in clockwise order, which is what makes them a cycle:
 * a two-lead part lying with its 'in' on the left faces 'in' up when turned a
 * quarter turn right ('vertical'), right again ('left'), then down ('up').
 *
 * Rotation replaced a pair of orientation controls - a horizontal/vertical
 * picker plus a flip checkbox - that between them could reach the same four
 * states but only by mirroring, which moves a part's terminals out from under
 * the wires already tied to them. Turning the body carries the pins with it,
 * so the wiring survives the rotation and no edge has to be remapped.
 */
export const ORIENTATION_CYCLE = ['horizontal', 'vertical', 'left', 'up'] as const;

/**
 * Parts drawn with only two distinct poses: flat or on end. Their symbols are
 * bodies with leads hanging off, not a shape with a direction - a speaker
 * rotated 180 degrees is the same speaker with its ground still underneath -
 * so they turn between two states rather than round all four.
 */
const TWO_POSE_TYPES = ['speaker', 'microphone', 'signalgen', 'multimeter', 'potentiometer'];

/**
 * Types whose two leads are a mirrorable pair, and the handle each lead trades
 * places with when the part is turned end-for-end.
 *
 * The instruments are left out on purpose: they have one signal lead and a
 * ground that stays underneath whichever way the body faces, and the
 * potentiometer's wiper has no opposite number, so remapping by handle id
 * alone would rewrite a speaker's 'in' to an 'out' it does not have and
 * silently disconnect it.
 */
export const LEAD_PAIR_REMAP: Record<string, string> = {
  anode: 'cathode',
  cathode: 'anode',
  in: 'out',
  out: 'in',
  pos: 'neg',
  neg: 'pos',
  a: 'b',
  b: 'a',
};

const REVERSIBLE_TYPES = [
  'resistor', 'capacitor', 'inductor', 'diode', 'zener', 'tvs', 'led', 'photodiode', 'switch', 'ldr', 'thermistor', 'piezo',
  'voltage', 'acvoltage', 'currentsource', 'jumper',
];

/**
 * Whether the part's terminals can trade places under wires that stay put.
 *
 * A pin header qualifies too, and for the same reason a diode does: its pads
 * are an ordered sequence, and which end of the strip pin 1 sits at is a real
 * decision that rotation cannot make. Turning a header round carries the
 * numbering with it, so the wire on pin 1 is still on pin 1 - it has merely
 * walked to the other end of the body. Reversing is the other thing a person
 * means when they turn a header round: the wires stay where they are and the
 * numbering runs the other way, which is what happens when a ribbon cable is
 * seated from the opposite end. A 1x1 header has nothing to reverse.
 */
export function canReverseLeads(nodeType: string, data?: RawNodeData): boolean {
  if (nodeType === 'pinheader') return pinHeaderPadCount(data) > 1;
  return REVERSIBLE_TYPES.includes(nodeType);
}

/** The handle an edge moves to when the part is turned end-for-end, if any. */
export function remapHandleForReverse(
  nodeType: string,
  handleId: string,
  data?: RawNodeData
): string | null {
  if (!canReverseLeads(nodeType, data)) return null;
  if (nodeType === 'pinheader') {
    // Half a turn of the pad grid is a point reflection, so pad n's opposite
    // number is the nth pad counted from the far end - which for two rows
    // swaps the rows as well as the ends, exactly as the body's own half turn
    // does. Pairing them that way is what keeps every wire on the copper it
    // was already on.
    const count = pinHeaderPadCount(data);
    const n = Number(handleId);
    if (!Number.isInteger(n) || n < 1 || n > count) return null;
    const next = String(count + 1 - n);
    return next !== handleId ? next : null;
  }
  const next = LEAD_PAIR_REMAP[handleId];
  return next && next !== handleId ? next : null;
}

function pinHeaderPadCount(data?: RawNodeData): number {
  const { rows, cols } = getPinHeaderGeometry(data);
  return rows * cols;
}

/**
 * Turning a part end-for-end: half a turn of the body, with the two leads
 * trading places under wires that do not move.
 *
 * This is a different operation from two presses of rotate, and both are worth
 * having. Rotation is rigid - the pins go round with the body, carrying their
 * wires - so a half turn re-routes the wiring round the part and leaves the
 * netlist exactly as it was: an LED turned twice is still forward biased, and
 * still lights. Reversing keeps the wires where they are and swaps which
 * terminal each one lands on, which is what a person means when they turn a
 * diode round in a circuit they have already drawn: the netlist reverses, and
 * the LED goes dark.
 */
export function reverseOrientation(orientation: unknown): string {
  return ORIENTATION_CYCLE[(orientationQuarterTurns(orientation) + 2) % 4];
}

/** Quarter turns clockwise from the default pose, 0-3. */
export function orientationQuarterTurns(orientation: unknown): 0 | 1 | 2 | 3 {
  const i = (ORIENTATION_CYCLE as readonly string[]).indexOf(String(orientation));
  return (i < 0 ? 0 : i) as 0 | 1 | 2 | 3;
}

/** The orientation `nodeType` lands on after one quarter turn to the right. */
export function rotateOrientation(nodeType: string, orientation: unknown): string {
  const cycle: readonly string[] = TWO_POSE_TYPES.includes(nodeType)
    ? ['horizontal', 'vertical']
    : ORIENTATION_CYCLE;
  const i = cycle.indexOf(String(orientation));
  return cycle[(i < 0 ? 0 : i + 1) % cycle.length];
}

import { getEffectiveMcuConfig } from './mcuConfig';
import { pinBoxOffset, pinBoxPart } from '../components/nodes/pinBoxParts';
import {
  getPinHeaderGeometry,
  getPinHeaderHandles,
  pinHeaderPadOffset,
  pinHeaderPadSide,
} from '../components/nodes/boardGeometry';

export function getHandlesForNode(node: Node): string[] {
  const box = pinBoxPart(node.type);
  if (box) return box.pins.map(p => p.id);
  if (node.type === 'timer555') {
    return ['1', '2', '3', '4', '5', '6', '7', '8'];
  }
  if (node.type === 'ground' || node.type === 'netlabel' || node.type === 'powerrail') {
    return ['in'];
  }
  if (node.type === 'voltage' || node.type === 'acvoltage' || node.type === 'currentsource') {
    return ['pos', 'neg'];
  }
  if (node.type === 'junction') {
    return ['in', 'out'];
  }
  if (node.type === 'mcu') {
    return getEffectiveMcuConfig(node.data).pins.map(p => p.id);
  }
  if (node.type === 'pinheader') {
    return getPinHeaderHandles(node.data);
  }
  if (node.type === 'via') {
    return ['1'];
  }
  // Mechanical only: no electrical pins at all.
  if (node.type === 'mountinghole' || node.type === 'cutout') {
    return [];
  }
  if (node.type === 'jumper') {
    return ['a', 'b'];
  }
  if (node.type === 'opamp') {
    return ['in_inv', 'in_non', 'vcc', 'vee', 'out'];
  }
  if (node.type === 'npn' || node.type === 'pnp') {
    return ['c', 'b', 'e'];
  }
  if (node.type === 'nmos' || node.type === 'pmos' || node.type === 'njf' || node.type === 'pjf') {
    return ['d', 'g', 's'];
  }
  if (node.type === 'rf_source') {
    return ['out', 'gnd', 'mod_in'];
  }
  if (node.type === 'antenna_tx') {
    return ['in', 'gnd'];
  }
  if (node.type === 'rf_mixer') {
    return ['rf_in', 'lo_in', 'if_out', 'gnd'];
  }
  if (node.type === 'tline') {
    return ['in', 'out', 'gnd_in', 'gnd_out'];
  }
  if (node.type === 'potentiometer') {
    return ['in', 'out', 'wiper'];
  }
  if (node.type === 'dff') {
    return ['d', 'clk', 'q', 'qbar'];
  }
  if (node.type === 'transformer') {
    return ['p1', 'p2', 's1', 's2'];
  }
  if (node.type === 'sevenseg') {
    return ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'common'];
  }
  if (node.type === 'heltec_v4') {
    return ['3V3', 'GND', 'GPIO_1', 'GPIO_3', 'GPIO_33', 'GPIO_36', 'GPIO_37', 'GPIO_41'];
  }
  if (['and', 'or', 'nand', 'nor', 'xor'].includes(node.type as string)) {
    return ['in1', 'in2', 'out'];
  }
  if (node.type === 'not' || node.type === 'schmitt_inv') {
    return ['in1', 'out'];
  }
  if (node.type === 'led' || node.type === 'diode' || node.type === 'zener' || node.type === 'varactor' || node.type === 'tvs' || node.type === 'photodiode') {
    return ['anode', 'cathode'];
  }
  if (node.type === 'piezo') {
    return ['pos', 'neg'];
  }
  if (node.type === 'switch') {
    return (node.data as RawNodeData | undefined)?.switchType === 'spdt' ? ['in', 'out', 'nc'] : ['in', 'out'];
  }
  if (node.type === 'pll') {
    return ['ref', 'sig_in', 'vco_in', 'pc_out', 'vco_out', 'gnd'];
  }
  if (node.type === 'vco') {
    return ['vctrl', 'out', 'gnd'];
  }
  if (node.type === 'comparator') {
    return ['in_pos', 'in_neg', 'vcc', 'vee', 'out'];
  }
  if (node.type === 'vreg') {
    return ['in', 'gnd', 'out'];
  }
  if (node.type === 'analog_switch') {
    return ['in', 'out', 'ctrl', 'gnd'];
  }
  if (node.type === 'relay') {
    return ['coil_pos', 'coil_neg', 'com', 'no', 'nc'];
  }
  if (node.type === 'optocoupler') {
    return ['anode', 'cathode', 'collector', 'emitter'];
  }
  if (node.type === 'bridge_rect') {
    return ['ac1', 'ac2', 'pos', 'neg'];
  }
  if (node.type === 'scr') {
    return ['anode', 'cathode', 'gate'];
  }
  if (node.type === 'triac') {
    return ['mt1', 'mt2', 'gate'];
  }
  if (node.type === 'counter') {
    return ['clk', 'rst', 'q0', 'q1', 'q2', 'q3', 'rco'];
  }
  if (node.type === 'shift_reg') {
    return ['ser', 'srclk', 'rclk', 'rst', 'q0', 'q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7'];
  }
  if (node.type === 'bcd_decoder') {
    return ['b0', 'b1', 'b2', 'b3', 'a', 'b', 'c', 'd', 'e', 'f', 'g'];
  }
  if (node.type === 'jk_ff') {
    return ['j', 'clk', 'k', 'clr', 'q', 'qbar'];
  }
  if (node.type === 'clock') {
    return ['out', 'gnd'];
  }
  if (node.type === 'servo') {
    return ['vcc', 'gnd', 'pwm'];
  }
  if (node.type === 'rgb_led') {
    return ['r', 'g', 'b', 'common'];
  }
  if (node.type === 'scope') {
    return ['ch1', 'ch2', 'gnd'];
  }
  if (node.type === 'multimeter') {
    return ['pos', 'neg'];
  }
  if (node.type === 'signalgen' || node.type === 'microphone') {
    return ['out', 'gnd'];
  }
  if (node.type === 'speaker') {
    return ['in', 'gnd'];
  }
  return ['in', 'out'];
}

export function getHandleCoord(node: Node, handleId: string): { x: number; y: number } {
  // `data` is a bag of `unknown`, and a node out of a saved file or an MCP
  // agent is not obliged to have written a string here — reading it as one is
  // what the `||` fallback below was always doing.
  const orientation = (node.data?.orientation as string) || 'horizontal';
  const isLeft = orientation === 'left';
  const isUp = orientation === 'up';
  const isVertical = orientation === 'vertical' || isUp;

  const x = node.position.x;
  const y = node.position.y;
  const w = node.measured?.width || getNodeDimensions(node.type ?? '', node.data).width;
  const h = node.measured?.height || getNodeDimensions(node.type ?? '', node.data).height;

  const box = pinBoxPart(node.type);
  const boxPin = box?.pins.find(p => p.id === handleId);
  if (box && boxPin) {
    const at = pinBoxOffset(box, boxPin);
    return { x: x + at.x, y: y + at.y };
  }

  // Multi-terminal parts whose handle IDs include 'anode'/'cathode' or 'gnd'
  // MUST be resolved BEFORE the global anode/cathode rewrite and BEFORE the
  // generic gnd/in/out fallbacks.

  // Optocoupler (64x48): anode/cathode on left, collector/emitter on right
  if (node.type === 'optocoupler') {
    if (handleId === 'anode') return { x, y: y + h * 0.25 };
    if (handleId === 'cathode') return { x, y: y + h * 0.75 };
    if (handleId === 'collector') return { x: x + w, y: y + h * 0.25 };
    if (handleId === 'emitter') return { x: x + w, y: y + h * 0.75 };
  }

  // SCR & TRIAC (48x40 horizontal / 40x48 vertical)
  if (node.type === 'scr' || node.type === 'triac') {
    const firstId = node.type === 'scr' ? 'anode' : 'mt1';
    const secondId = node.type === 'scr' ? 'cathode' : 'mt2';
    if (handleId === firstId) {
      return isVertical
        ? { x: x + w * 0.5, y: isUp ? y + h : y }
        : { x: isLeft ? x + w : x, y: y + h * 0.5 };
    }
    if (handleId === secondId) {
      return isVertical
        ? { x: x + w * 0.5, y: isUp ? y : y + h }
        : { x: isLeft ? x : x + w, y: y + h * 0.5 };
    }
    if (handleId === 'gate') {
      return isVertical
        ? { x: x + w, y: y + h * 0.75 }
        : { x: x + w * 0.75, y: y + h };
    }
  }

  // SPDT Switch (48x48): COM (`in`) centered on entry side; `out` (NO) at 25%, `nc` at 75% on exit side
  if (node.type === 'switch' && node.data?.switchType === 'spdt') {
    if (handleId === 'in') {
      return isVertical
        ? { x: x + w * 0.5, y: isUp ? y + h : y }
        : { x: isLeft ? x + w : x, y: y + h * 0.5 };
    }
    if (handleId === 'out') {
      return isVertical
        ? { x: x + w * 0.25, y: isUp ? y : y + h }
        : { x: isLeft ? x : x + w, y: y + h * 0.25 };
    }
    if (handleId === 'nc') {
      return isVertical
        ? { x: x + w * 0.75, y: isUp ? y : y + h }
        : { x: isLeft ? x : x + w, y: y + h * 0.75 };
    }
  }

  // Piezo transducer (56x48 horizontal / 48x56 vertical): LeadHandles pos/neg
  if (node.type === 'piezo') {
    const atStart = handleId === 'pos';
    if (isVertical) {
      return { x: x + w / 2, y: (atStart !== isUp) ? y : y + h };
    }
    return { x: (atStart !== isLeft) ? x : x + w, y: y + h / 2 };
  }

  // Servo motor (104x72): VCC, GND, PWM stacked on the left edge
  if (node.type === 'servo') {
    if (handleId === 'vcc') return { x, y: y + 16 };
    if (handleId === 'gnd') return { x, y: y + 36 };
    if (handleId === 'pwm') return { x, y: y + 56 };
  }

  // RGB LED (76x72): R, G, B on left edge; common on bottom center
  if (node.type === 'rgb_led') {
    if (handleId === 'r') return { x, y: y + 16 };
    if (handleId === 'g') return { x, y: y + 36 };
    if (handleId === 'b') return { x, y: y + 56 };
    if (handleId === 'common') return { x: x + w * 0.5, y: y + h };
  }

  // Clock source (88x64): out on right, gnd on bottom
  if (node.type === 'clock') {
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
    if (handleId === 'gnd') return { x: x + w * 0.5, y: y + h };
  }

  // PLL CD4046 (112x108)
  if (node.type === 'pll') {
    if (handleId === 'ref') return { x, y: y + 44 };
    if (handleId === 'sig_in') return { x, y: y + 60 };
    if (handleId === 'vco_in') return { x, y: y + 76 };
    if (handleId === 'pc_out') return { x: x + w, y: y + 48 };
    if (handleId === 'vco_out') return { x: x + w, y: y + 72 };
    if (handleId === 'gnd') return { x: x + w * 0.5, y: y + h };
  }

  // VCO (64x56)
  if (node.type === 'vco') {
    if (handleId === 'vctrl') return { x, y: y + h * 0.5 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
    if (handleId === 'gnd') return { x: x + w * 0.5, y: y + h };
  }

  // Comparator (80x80)
  if (node.type === 'comparator') {
    if (handleId === 'in_pos') return { x, y: y + h * 0.3 };
    if (handleId === 'in_neg') return { x, y: y + h * 0.7 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
    if (handleId === 'vcc') return { x: x + w * 0.5, y };
    if (handleId === 'vee') return { x: x + w * 0.5, y: y + h };
  }

  // Voltage Regulator (72x56)
  if (node.type === 'vreg') {
    if (handleId === 'in') return { x, y: y + h * 0.42 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.42 };
    if (handleId === 'gnd') return { x: x + w * 0.5, y: y + h };
  }

  // Analog Switch (64x56)
  if (node.type === 'analog_switch') {
    if (handleId === 'in') return { x, y: y + h * 0.42 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.42 };
    if (handleId === 'ctrl') return { x: x + w * 0.34, y: y + h };
    if (handleId === 'gnd') return { x: x + w * 0.66, y: y + h };
  }

  // Relay (72x64)
  if (node.type === 'relay') {
    if (handleId === 'coil_pos') return { x, y: y + h * 0.25 };
    if (handleId === 'coil_neg') return { x, y: y + h * 0.75 };
    if (handleId === 'nc') return { x: x + w, y: y + h * 0.25 };
    if (handleId === 'com') return { x: x + w, y: y + h * 0.5 };
    if (handleId === 'no') return { x: x + w, y: y + h * 0.75 };
  }

  // Bridge Rectifier (64x48)
  if (node.type === 'bridge_rect') {
    if (handleId === 'ac1') return { x, y: y + h * 0.25 };
    if (handleId === 'ac2') return { x, y: y + h * 0.75 };
    if (handleId === 'pos') return { x: x + w, y: y + h * 0.25 };
    if (handleId === 'neg') return { x: x + w, y: y + h * 0.75 };
  }

  // 4-Bit Counter (96x112)
  if (node.type === 'counter') {
    if (handleId === 'clk') return { x, y: y + 36 };
    if (handleId === 'rst') return { x, y: y + 76 };
    if (handleId === 'q0') return { x: x + w, y: y + 16 };
    if (handleId === 'q1') return { x: x + w, y: y + 36 };
    if (handleId === 'q2') return { x: x + w, y: y + 56 };
    if (handleId === 'q3') return { x: x + w, y: y + 76 };
    if (handleId === 'rco') return { x: x + w, y: y + 96 };
  }

  // 8-Bit Shift Register (104x144)
  if (node.type === 'shift_reg') {
    if (handleId === 'ser') return { x, y: y + 24 };
    if (handleId === 'srclk') return { x, y: y + 56 };
    if (handleId === 'rclk') return { x, y: y + 88 };
    if (handleId === 'rst') return { x, y: y + 120 };
    const qMatch = /^q([0-7])$/.exec(handleId);
    if (qMatch) return { x: x + w, y: y + 16 + Number(qMatch[1]) * 16 };
  }

  // BCD to 7-Segment Decoder (96x128)
  if (node.type === 'bcd_decoder') {
    if (handleId === 'b0') return { x, y: y + 28 };
    if (handleId === 'b1') return { x, y: y + 52 };
    if (handleId === 'b2') return { x, y: y + 76 };
    if (handleId === 'b3') return { x, y: y + 100 };
    const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const sIdx = segs.indexOf(handleId);
    if (sIdx >= 0) return { x: x + w, y: y + 16 + sIdx * 16 };
  }

  // Schmitt Trigger Inverter (80x80)
  if (node.type === 'schmitt_inv') {
    if (handleId === 'in1') return { x, y: y + h * 0.5 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
  }

  // JK Flip-Flop (88x104)
  if (node.type === 'jk_ff') {
    if (handleId === 'j') return { x, y: y + 16 };
    if (handleId === 'clk') return { x, y: y + 40 };
    if (handleId === 'k') return { x, y: y + 64 };
    if (handleId === 'clr') return { x, y: y + 88 };
    if (handleId === 'q') return { x: x + w, y: y + 32 };
    if (handleId === 'qbar') return { x: x + w, y: y + 72 };
  }

  // Diode/LED pins are electrically named but sit where in/out sit; without
  // this mapping they fell through to the node-center fallback, which put
  // edge hit-testing (junction drops) and overlap merging off by half a body.
  if (handleId === 'anode') handleId = 'in';
  else if (handleId === 'cathode') handleId = 'out';

  // Instrument cards (sig gen, mic, speaker) hang their ground pin off the
  // bottom edge; 'out'/'in' already resolve to the correct side below.
  if (handleId === 'gnd' && (node.type === 'signalgen' || node.type === 'microphone' || node.type === 'speaker')) {
    return { x: x + w / 2, y: y + h };
  }

  // Header pads sit on a fixed grid, read from PinHeaderNode's own layout so a
  // rotated header's wires land on the pads rather than beside them.
  if (node.type === 'pinheader') {
    const offset = pinHeaderPadOffset(node.data, parseInt(handleId, 10));
    if (offset) return { x: x + offset.dx, y: y + offset.dy };
  }
  if (node.type === 'via') {
    return { x: x + w / 2, y: y + h / 2 };
  }
  if (node.type === 'jumper') {
    const atStart = handleId === 'a';
    if (isVertical) {
      return { x: x + w / 2, y: (atStart !== isUp) ? y : y + h };
    }
    return { x: (atStart !== isLeft) ? x : x + w, y: y + h / 2 };
  }

  if (node.type === 'mcu') {
    const cfg = getEffectiveMcuConfig(node.data);
    const leftPins = cfg.pins.filter(p => p.side === 'left');
    const rightPins = cfg.pins.filter(p => p.side === 'right');
    const topPins = cfg.pins.filter(p => p.side === 'top');
    const bottomPins = cfg.pins.filter(p => p.side === 'bottom');

    const lIdx = leftPins.findIndex(p => p.id === handleId);
    if (lIdx >= 0) {
      const step = (h - 32) / Math.max(1, leftPins.length);
      return { x, y: y + 24 + (lIdx + 0.5) * step };
    }
    const rIdx = rightPins.findIndex(p => p.id === handleId);
    if (rIdx >= 0) {
      const step = (h - 32) / Math.max(1, rightPins.length);
      return { x: x + w, y: y + 24 + (rIdx + 0.5) * step };
    }
    const tIdx = topPins.findIndex(p => p.id === handleId);
    if (tIdx >= 0) {
      const step = (w - 24) / Math.max(1, topPins.length);
      return { x: x + 12 + (tIdx + 0.5) * step, y };
    }
    const bIdx = bottomPins.findIndex(p => p.id === handleId);
    if (bIdx >= 0) {
      const step = (w - 24) / Math.max(1, bottomPins.length);
      return { x: x + 12 + (bIdx + 0.5) * step, y: y + h };
    }
  }

  // OpAmp
  if (node.type === 'opamp') {
    if (handleId === 'in_inv') return { x, y: y + h * 0.3 };
    if (handleId === 'in_non') return { x, y: y + h * 0.7 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
    if (handleId === 'vcc') return { x: x + w * 0.5, y };
    if (handleId === 'vee') return { x: x + w * 0.5, y: y + h };
  }

  // BJTs (NPN: C top, E bottom; PNP: E top, C bottom)
  if (node.type === 'npn') {
    if (handleId === 'c') return { x: x + w * 0.75, y };
    if (handleId === 'b') return { x, y: y + h * 0.5 };
    if (handleId === 'e') return { x: x + w * 0.75, y: y + h };
  }
  if (node.type === 'pnp') {
    if (handleId === 'e') return { x: x + w * 0.75, y };
    if (handleId === 'b') return { x, y: y + h * 0.5 };
    if (handleId === 'c') return { x: x + w * 0.75, y: y + h };
  }

  // MOSFETs & JFETs (NMOS, PMOS, NJF, PJF)
  if (node.type === 'nmos' || node.type === 'pmos') {
    if (handleId === 'd') return { x: x + w * 0.75, y };
    if (handleId === 'g') return { x, y: y + h * 0.5 };
    if (handleId === 's') return { x: x + w * 0.75, y: y + h };
  }
  if (node.type === 'njf' || node.type === 'pjf') {
    if (handleId === 'd') return { x: x + 32, y };
    if (handleId === 'g') return { x, y: y + h * 0.5 };
    if (handleId === 's') return { x: x + 32, y: y + h };
  }

  // RF & Radio components
  if (node.type === 'rf_source') {
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
    if (handleId === 'gnd') return { x: x + w * 0.5, y: y + h };
    if (handleId === 'mod_in') return { x, y: y + h * 0.5 };
  }
  if (node.type === 'antenna_tx') {
    if (handleId === 'in') return { x, y: y + h * 0.5 };
    if (handleId === 'gnd') return { x: x + w * 0.5, y: y + h };
  }
  if (node.type === 'rf_mixer') {
    if (handleId === 'rf_in') return { x, y: y + h * 0.5 };
    if (handleId === 'lo_in') return { x: x + w * 0.5, y };
    if (handleId === 'if_out') return { x: x + w, y: y + h * 0.5 };
    if (handleId === 'gnd') return { x: x + w * 0.5, y: y + h };
  }
  if (node.type === 'tline') {
    if (handleId === 'in') return { x, y: y + h * 0.25 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.25 };
    if (handleId === 'gnd_in') return { x, y: y + h * 0.75 };
    if (handleId === 'gnd_out') return { x: x + w, y: y + h * 0.75 };
  }

  // Potentiometer
  if (node.type === 'potentiometer') {
    if (isVertical) {
      if (handleId === 'in') return { x: x + w * 0.5, y };
      if (handleId === 'out') return { x: x + w * 0.5, y: y + h };
      if (handleId === 'wiper') return { x, y: y + h * 0.5 };
    } else {
      if (handleId === 'in') return { x, y: y + h * 0.5 };
      if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
      if (handleId === 'wiper') return { x: x + w * 0.5, y };
    }
  }

  // Logic Gates (AND, OR, NAND, NOR, XOR)
  if (['and', 'or', 'nand', 'nor', 'xor'].includes(node.type ?? '')) {
    if (handleId === 'in1') return { x, y: y + h * 0.3 };
    if (handleId === 'in2') return { x, y: y + h * 0.7 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
  }
  if (node.type === 'not') {
    if (handleId === 'in1') return { x, y: y + h * 0.5 };
    if (handleId === 'out') return { x: x + w, y: y + h * 0.5 };
  }

  // D Flip-Flop
  if (node.type === 'dff') {
    if (handleId === 'd') return { x, y: y + h * 0.3 };
    if (handleId === 'clk') return { x, y: y + h * 0.7 };
    if (handleId === 'q') return { x: x + w, y: y + h * 0.3 };
    if (handleId === 'qbar') return { x: x + w, y: y + h * 0.7 };
  }

  // Transformer
  if (node.type === 'transformer') {
    if (handleId === 'p1') return { x, y: y + h * 0.25 };
    if (handleId === 'p2') return { x, y: y + h * 0.75 };
    if (handleId === 's1') return { x: x + w, y: y + h * 0.25 };
    if (handleId === 's2') return { x: x + w, y: y + h * 0.75 };
  }

  // 7-Segment Display
  if (node.type === 'sevenseg') {
    const segs = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
    const sIdx = segs.indexOf(handleId);
    if (sIdx >= 0) return { x, y: y + h * (0.12 + sIdx * 0.12) };
    if (handleId === 'common') return { x: x + w * 0.5, y: y + h };
  }

  // Oscilloscope
  if (node.type === 'scope') {
    if (handleId === 'ch1') return { x, y: y + h * 0.3 };
    if (handleId === 'ch2') return { x, y: y + h * 0.6 };
    if (handleId === 'gnd') return { x, y: y + h * 0.9 };
  }

  // Multimeter. Both probes hang off the bottom by default, like real leads;
  // vertical stacks them so the meter can read across a part drawn on end.
  if (node.type === 'multimeter') {
    if (isVertical) {
      if (handleId === 'pos') return { x: x + w * 0.5, y };
      if (handleId === 'neg') return { x: x + w * 0.5, y: y + h };
    } else {
      if (handleId === 'pos') return { x: x + w * 0.3, y: y + h };
      if (handleId === 'neg') return { x: x + w * 0.7, y: y + h };
    }
  }

  // Heltec V4
  if (node.type === 'heltec_v4') {
    if (handleId === '3V3') return { x, y: y + 36 };
    if (handleId === 'GND') return { x, y: y + 54 };
    if (handleId === 'GPIO_1') return { x, y: y + 74 };
    if (handleId === 'GPIO_3') return { x, y: y + 96 };
    if (handleId === 'GPIO_33') return { x: x + w, y: y + 36 };
    if (handleId === 'GPIO_36') return { x: x + w, y: y + 54 };
    if (handleId === 'GPIO_37') return { x: x + w, y: y + 74 };
    if (handleId === 'GPIO_41') return { x: x + w, y: y + 96 };
  }

  // Pins 1-4 run down the left, 8-5 down the right, on a fixed 16px pitch
  // starting 32px below the node origin. Timer555Node.tsx lays the rows out
  // with explicit heights so these constants stay true.
  if (node.type === 'timer555') {
    const row = parseInt(handleId);
    const PIN_ROW_TOP = 32;
    const PIN_PITCH = 16;
    if (row >= 1 && row <= 4) {
      return { x, y: y + PIN_ROW_TOP + (row - 1) * PIN_PITCH };
    }
    if (row >= 5 && row <= 8) {
      return { x: x + w, y: y + PIN_ROW_TOP + (8 - row) * PIN_PITCH };
    }
  }

  if (node.type === 'ground') {
    return { x: x + w / 2, y };
  }

  // A rail hangs its pin underneath the bar, the mirror of a ground symbol; a
  // label is a flag that tags the wire running into its left edge.
  if (node.type === 'powerrail') {
    return { x: x + w / 2, y: y + h };
  }
  if (node.type === 'netlabel') {
    return { x, y: y + h / 2 };
  }

  if (node.type === 'voltage' || node.type === 'acvoltage' || node.type === 'currentsource') {
    // These default to standing upright - VoltageNode treats only an explicit
    // 'horizontal' as horizontal - so the test is deliberately the other way
    // round from every other part. The coordinates used to be pinned to the
    // top and bottom edges regardless, so a source that was switched to
    // horizontal drew its wires off its top and bottom while its terminals
    // were rendered left and right.
    const laidFlat = node.data?.orientation === 'horizontal' || node.data?.orientation === 'left';
    const swapped = node.data?.orientation === 'left' || node.data?.orientation === 'up';
    if (handleId === 'pos') {
      if (laidFlat) return { x: swapped ? x + w : x, y: y + h / 2 };
      return { x: x + w / 2, y: swapped ? y + h : y };
    }
    if (handleId === 'neg') {
      if (laidFlat) return { x: swapped ? x : x + w, y: y + h / 2 };
      return { x: x + w / 2, y: swapped ? y : y + h };
    }
  }

  if (node.type === 'junction') {
    return { x: x, y: y };
  }

  if (handleId === 'in') {
    if (isVertical) {
      return { x: x + w / 2, y: isUp ? y + h : y };
    } else {
      return { x: isLeft ? x + w : x, y: y + h / 2 };
    }
  }
  if (handleId === 'out') {
    if (isVertical) {
      return { x: x + w / 2, y: isUp ? y : y + h };
    } else {
      return { x: isLeft ? x : x + w, y: y + h / 2 };
    }
  }

  return { x: x + w / 2, y: y + h / 2 };
}

export const getHandlePosition = (node: Node, handleId: string): string => {
  const boxPin = pinBoxPart(node.type)?.pins.find(p => p.id === handleId);
  if (boxPin) return boxPin.side;
  if (node.type === 'mcu') {
    const cfg = getEffectiveMcuConfig(node.data);
    const pin = cfg.pins.find(p => p.id === handleId);
    if (pin) return pin.side;
  }
  if (node.type === 'timer555') {
    const pin = parseInt(handleId);
    if (pin >= 1 && pin <= 4) return 'left';
    if (pin >= 5 && pin <= 8) return 'right';
  }
  if (node.type === 'opamp') {
    if (handleId === 'vcc') return 'top';
    if (handleId === 'vee') return 'bottom';
    if (handleId === 'out') return 'right';
    return 'left';
  }
  if (node.type === 'npn' || node.type === 'pnp') {
    if (handleId === 'c') return 'top';
    if (handleId === 'b') return 'left';
    if (handleId === 'e') return 'bottom';
  }
  if (node.type === 'nmos' || node.type === 'pmos') {
    if (handleId === 'd') return 'top';
    if (handleId === 'g') return 'left';
    if (handleId === 's') return 'bottom';
  }
  if (node.type === 'potentiometer') {
    const isVertical = node.data?.orientation === 'vertical';
    if (isVertical) {
      if (handleId === 'in') return 'top';
      if (handleId === 'out') return 'bottom';
      if (handleId === 'wiper') return 'left';
    } else {
      if (handleId === 'in') return 'left';
      if (handleId === 'out') return 'right';
      if (handleId === 'wiper') return 'top';
    }
  }
  if (['and', 'or', 'nand', 'nor', 'xor', 'not', 'schmitt_inv'].includes(node.type as string)) {
    if (handleId === 'out') return 'right';
    return 'left';
  }
  if (node.type === 'comparator') {
    if (handleId === 'vcc') return 'top';
    if (handleId === 'vee') return 'bottom';
    if (handleId === 'out') return 'right';
    return 'left';
  }
  if (node.type === 'optocoupler') {
    if (handleId === 'collector' || handleId === 'emitter') return 'right';
    return 'left';
  }
  if (node.type === 'bridge_rect') {
    if (handleId === 'pos' || handleId === 'neg') return 'right';
    return 'left';
  }
  if (node.type === 'relay') {
    if (handleId === 'nc' || handleId === 'com' || handleId === 'no') return 'right';
    return 'left';
  }
  if (node.type === 'servo') {
    return 'left';
  }
  if (node.type === 'rgb_led') {
    if (handleId === 'common') return 'bottom';
    return 'left';
  }
  if (node.type === 'clock') {
    if (handleId === 'gnd') return 'bottom';
    return 'right';
  }
  if (node.type === 'pll') {
    if (handleId === 'gnd') return 'bottom';
    if (handleId === 'pc_out' || handleId === 'vco_out') return 'right';
    return 'left';
  }
  if (node.type === 'vco') {
    if (handleId === 'gnd') return 'bottom';
    if (handleId === 'out') return 'right';
    return 'left';
  }
  if (node.type === 'vreg') {
    if (handleId === 'gnd') return 'bottom';
    if (handleId === 'out') return 'right';
    return 'left';
  }
  if (node.type === 'analog_switch') {
    if (handleId === 'ctrl' || handleId === 'gnd') return 'bottom';
    if (handleId === 'out') return 'right';
    return 'left';
  }
  if (node.type === 'counter') {
    if (handleId === 'clk' || handleId === 'rst') return 'left';
    return 'right';
  }
  if (node.type === 'shift_reg') {
    if (handleId === 'ser' || handleId === 'srclk' || handleId === 'rclk' || handleId === 'rst') return 'left';
    return 'right';
  }
  if (node.type === 'bcd_decoder') {
    if (handleId === 'b0' || handleId === 'b1' || handleId === 'b2' || handleId === 'b3') return 'left';
    return 'right';
  }
  if (node.type === 'jk_ff') {
    if (handleId === 'q' || handleId === 'qbar') return 'right';
    return 'left';
  }
  if (node.type === 'scr' || node.type === 'triac') {
    const o = node.data?.orientation || 'horizontal';
    const isLeft = o === 'left';
    const isUp = o === 'up';
    const isVertical = o === 'vertical' || isUp;
    const firstId = node.type === 'scr' ? 'anode' : 'mt1';
    if (handleId === 'gate') return isVertical ? 'right' : 'bottom';
    if (handleId === firstId) {
      return isVertical ? (isUp ? 'bottom' : 'top') : (isLeft ? 'right' : 'left');
    }
    return isVertical ? (isUp ? 'top' : 'bottom') : (isLeft ? 'left' : 'right');
  }
  if (node.type === 'piezo') {
    const o = node.data?.orientation || 'horizontal';
    const isLeft = o === 'left';
    const isUp = o === 'up';
    const isVertical = o === 'vertical' || isUp;
    const atStart = handleId === 'pos';
    if (isVertical) return (atStart !== isUp) ? 'top' : 'bottom';
    return (atStart !== isLeft) ? 'left' : 'right';
  }
  if (node.type === 'switch' && node.data?.switchType === 'spdt') {
    const o = node.data?.orientation || 'horizontal';
    const isLeft = o === 'left';
    const isUp = o === 'up';
    const isVertical = o === 'vertical' || isUp;
    if (handleId === 'in') {
      return isVertical ? (isUp ? 'bottom' : 'top') : (isLeft ? 'right' : 'left');
    }
    return isVertical ? (isUp ? 'top' : 'bottom') : (isLeft ? 'left' : 'right');
  }
  if (node.type === 'dff') {
    if (handleId === 'q' || handleId === 'qbar') return 'right';
    return 'left';
  }
  if (node.type === 'transformer') {
    if (handleId === 's1' || handleId === 's2') return 'right';
    return 'left';
  }
  if (node.type === 'sevenseg') {
    if (handleId === 'common') return 'bottom';
    return 'left';
  }
  if (node.type === 'heltec_v4') {
    if (['GPIO_33', 'GPIO_36', 'GPIO_37', 'GPIO_41'].includes(handleId)) return 'right';
    return 'left';
  }
  if (node.type === 'voltage' || node.type === 'acvoltage' || node.type === 'currentsource') {
    const isHorizontal = node.data?.orientation === 'horizontal';
    if (handleId === 'pos') return isHorizontal ? 'left' : 'top';
    if (handleId === 'neg') return isHorizontal ? 'right' : 'bottom';
  }
  if (node.type === 'ground') {
    return 'top';
  }
  if (node.type === 'powerrail') {
    return 'bottom';
  }
  if (node.type === 'netlabel') {
    return 'left';
  }
  if (node.type === 'junction') {
    return 'left';
  }
  // The header's first row faces out of the near long edge, the rest out of the
  // far one — which pair of edges those are depends on how it has been turned.
  if (node.type === 'pinheader') {
    return pinHeaderPadSide(node.data, parseInt(handleId, 10));
  }
  if (node.type === 'via') {
    return 'top';
  }
  if (node.type === 'jumper') {
    return handleId === 'a' ? 'left' : 'right';
  }
  if (node.type === 'scope') {
    return 'left';
  }
  if (node.type === 'multimeter') {
    return 'bottom';
  }
  if (node.type === 'multimeter') {
    const meterVertical = node.data?.orientation === 'vertical' || node.data?.orientation === 'up';
    if (handleId === 'pos') return meterVertical ? 'top' : 'bottom';
    if (handleId === 'neg') return 'bottom';
  }
  if (node.type === 'voltage' || node.type === 'acvoltage' || node.type === 'currentsource') {
    // Inverted default, as in getHandleCoord: absent means upright.
    const laidFlat = node.data?.orientation === 'horizontal' || node.data?.orientation === 'left';
    const swapped = node.data?.orientation === 'left' || node.data?.orientation === 'up';
    if (handleId === 'pos') {
      if (laidFlat) return swapped ? 'right' : 'left';
      return swapped ? 'bottom' : 'top';
    }
    if (handleId === 'neg') {
      if (laidFlat) return swapped ? 'left' : 'right';
      return swapped ? 'top' : 'bottom';
    }
  }
  if (node.type === 'jumper') {
    const jVertical = node.data?.orientation === 'vertical' || node.data?.orientation === 'up';
    const jSwapped = node.data?.orientation === 'left' || node.data?.orientation === 'up';
    const atStart = handleId === 'a';
    if (jVertical) return (atStart !== jSwapped) ? 'top' : 'bottom';
    return (atStart !== jSwapped) ? 'left' : 'right';
  }
  if (handleId === 'gnd') {
    return 'bottom';
  }
  // Default components
  const orientation = node.data?.orientation || 'horizontal';
  const isLeft = orientation === 'left';
  const isUp = orientation === 'up';
  const isVertical = orientation === 'vertical' || isUp;
  if (handleId === 'in' || handleId === 'anode') {
    return isVertical ? (isUp ? 'bottom' : 'top') : (isLeft ? 'right' : 'left');
  }
  if (handleId === 'out' || handleId === 'cathode') {
    return isVertical ? (isUp ? 'top' : 'bottom') : (isLeft ? 'left' : 'right');
  }
  return 'right';
};

/**
 * Finds the edge whose rendered schematic path passes within `maxDist` of
 * `point`, excluding edges connected to `excludeNodeId`. Used both for live
 * junction-preview while dragging a connection and for splitting an edge
 * when a junction/ground node is dropped onto it.
 *
 * Prefer passing `renderedPaths` (the EdgePathContext registry) — those are
 * the wires exactly as drawn. The fallback recomputes each path from this
 * file's hand-maintained handle geometry, which only approximates instrument
 * pins (scope/multimeter/MCU handles resolve to the node center), so hits on
 * those wires can land visibly off.
 */
export function findNearestEdgeAtPoint(
  nodes: Node[],
  edges: Edge[],
  point: { x: number; y: number },
  excludeNodeId?: string,
  maxDist = 16,
  renderedPaths?: Record<string, { x: number; y: number }[]>
): { edge: Edge; projectionPoint: { x: number; y: number } } | null {
  const snapX = Math.round(point.x / 8) * 8;
  const snapY = Math.round(point.y / 8) * 8;

  for (const edge of edges) {
    if (excludeNodeId && (edge.source === excludeNodeId || edge.target === excludeNodeId)) {
      continue;
    }

    let points = renderedPaths?.[edge.id];
    if (!points || points.length < 2) {
      const srcNode = nodes.find(n => n.id === edge.source);
      const tgtNode = nodes.find(n => n.id === edge.target);
      if (!srcNode || !tgtNode) continue;

      const sourceHandle = edge.sourceHandle || 'out';
      const targetHandle = edge.targetHandle || 'in';
      const pSrc = getHandleCoord(srcNode, sourceHandle);
      const pTgt = getHandleCoord(tgtNode, targetHandle);

      const pathD = getSchematicPath({
        sourceX: pSrc.x,
        sourceY: pSrc.y,
        sourcePosition: getHandlePosition(srcNode, sourceHandle),
        targetX: pTgt.x,
        targetY: pTgt.y,
        targetPosition: getHandlePosition(tgtNode, targetHandle),
        nodes,
        sourceId: edge.source,
        targetId: edge.target,
      });

      points = [];
      const matches = pathD.matchAll(/[ML]\s*(-?\d+\.?\d*)\s*(-?\d+\.?\d*)/g);
      for (const match of matches) {
        points.push({ x: parseFloat(match[1]), y: parseFloat(match[2]) });
      }
    }

    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];

      // The projection point snaps to the grid only ALONG the wire; across the
      // wire it must keep the segment's exact coordinate. Wire runs are not
      // guaranteed to lie on the 8px grid (a pin at x=516, say), and snapping
      // the cross-axis used to shift the spliced junction a few px off the
      // wire — the dot floated beside the line and the replacement edges
      // picked up a permanent jog.
      if (Math.abs(p1.y - p2.y) < 1) {
        const minX = Math.min(p1.x, p2.x);
        const maxX = Math.max(p1.x, p2.x);
        if (point.x >= minX - 4 && point.x <= maxX + 4) {
          const dist = Math.abs(point.y - p1.y);
          if (dist < maxDist) {
            const along = Math.min(maxX, Math.max(minX, snapX));
            return { edge, projectionPoint: { x: along, y: p1.y } };
          }
        }
      } else if (Math.abs(p1.x - p2.x) < 1) {
        const minY = Math.min(p1.y, p2.y);
        const maxY = Math.max(p1.y, p2.y);
        if (point.y >= minY - 4 && point.y <= maxY + 4) {
          const dist = Math.abs(point.x - p1.x);
          if (dist < maxDist) {
            const along = Math.min(maxY, Math.max(minY, snapY));
            return { edge, projectionPoint: { x: p1.x, y: along } };
          }
        }
      }
    }
  }

  return null;
}
