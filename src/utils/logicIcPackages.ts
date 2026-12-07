// ---------------------------------------------------------------------------
// Logic IC Pinout Tables, Multi-Gate PCB Packing & Supply Net Resolution
//
// Maps schematic logic gate symbols (and, or, nand, nor, xor, not,
// schmitt_inv, dff) onto physical IC packages across three standard families:
//   - 74HC    (DIP-14 / SOIC-14, default)
//   - CD4000  (DIP-14 / SOIC-14)
//   - 74LVC1G (SOT-23-5 single-gate SMD)
//
// Multiple compatible schematic gates are packed into shared physical IC
// packages (e.g. four NAND gates -> one 74HC00 DIP-14 as U1A–U1D), and their
// implicit VCC/GND supply pins (and active-low control pins such as /CLR,
// /PRE on 74HC74) are wired automatically to the circuit's power rails.
// ---------------------------------------------------------------------------

import type { Node } from '@xyflow/react';
import type { LogicGateNodeData, LogicIcFamily, RawNodeData } from '../types/nodes';
import type { PcbNet } from './pcbNets';
import { assignDesignators } from './nodeNaming';
import { netKey, nodeNetName } from './netNaming';

export type LogicGateType =
  | 'and'
  | 'or'
  | 'nand'
  | 'nor'
  | 'xor'
  | 'not'
  | 'schmitt_inv'
  | 'dff';

export const LOGIC_GATE_TYPES = new Set<string>([
  'and',
  'or',
  'nand',
  'nor',
  'xor',
  'not',
  'schmitt_inv',
  'dff',
]);

export function isLogicGateType(type?: string): type is LogicGateType {
  return Boolean(type) && LOGIC_GATE_TYPES.has(type!.toLowerCase());
}

export interface LogicGateUnitPinout {
  /** Schematic handle id -> physical IC pin number string. */
  pins: Record<string, string>;
  /** Active-low control pins tied to VCC when this unit is used (e.g. /CLR, /PRE on 74HC74). */
  tieToVcc?: string[];
  /** Active-high control pins tied to GND when this unit is used (e.g. R, S on CD4013). */
  tieToGnd?: string[];
}

export interface LogicIcSpec {
  gateType: LogicGateType;
  family: LogicIcFamily;
  partNumber: string;
  defaultPackage: string;
  gndPin: string;
  vccPin: string;
  units: LogicGateUnitPinout[];
}

// ---------------------------------------------------------------------------
// Standard Datasheet Pinout Tables
// ---------------------------------------------------------------------------

const QUAD_74HC00_UNITS: LogicGateUnitPinout[] = [
  { pins: { in1: '1', in2: '2', out: '3' } },
  { pins: { in1: '4', in2: '5', out: '6' } },
  { pins: { in1: '9', in2: '10', out: '8' } },
  { pins: { in1: '12', in2: '13', out: '11' } },
];

// 74HC02 quad NOR has output-first pin ordering (flipped vs 74HC00).
const QUAD_74HC02_UNITS: LogicGateUnitPinout[] = [
  { pins: { in1: '2', in2: '3', out: '1' } },
  { pins: { in1: '5', in2: '6', out: '4' } },
  { pins: { in1: '8', in2: '9', out: '10' } },
  { pins: { in1: '11', in2: '12', out: '13' } },
];

const HEX_INV_UNITS: LogicGateUnitPinout[] = [
  { pins: { in1: '1', out: '2' } },
  { pins: { in1: '3', out: '4' } },
  { pins: { in1: '5', out: '6' } },
  { pins: { in1: '9', out: '8' } },
  { pins: { in1: '11', out: '10' } },
  { pins: { in1: '13', out: '12' } },
];

const DUAL_74HC74_UNITS: LogicGateUnitPinout[] = [
  { pins: { d: '2', clk: '3', q: '5', qbar: '6' }, tieToVcc: ['1', '4'] },
  { pins: { d: '12', clk: '11', q: '9', qbar: '8' }, tieToVcc: ['13', '10'] },
];

// CD4011 / CD4001 / CD4081 / CD4071 / CD4070 quad 2-input gates
const QUAD_CD4000_UNITS: LogicGateUnitPinout[] = [
  { pins: { in1: '1', in2: '2', out: '3' } },
  { pins: { in1: '5', in2: '6', out: '4' } },
  { pins: { in1: '8', in2: '9', out: '10' } },
  { pins: { in1: '12', in2: '13', out: '11' } },
];

const DUAL_CD4013_UNITS: LogicGateUnitPinout[] = [
  { pins: { q: '1', qbar: '2', clk: '3', d: '5' }, tieToGnd: ['4', '6'] },
  { pins: { q: '13', qbar: '12', clk: '11', d: '9' }, tieToGnd: ['10', '8'] },
];

const SINGLE_2IN_SOT23_5_UNITS: LogicGateUnitPinout[] = [
  { pins: { in1: '1', in2: '2', out: '4' } },
];

const SINGLE_1IN_SOT23_5_UNITS: LogicGateUnitPinout[] = [
  { pins: { in1: '2', out: '4' } },
];

export const LOGIC_IC_SPECS: Record<LogicIcFamily, Partial<Record<LogicGateType, LogicIcSpec>>> = {
  '74hc': {
    nand: {
      gateType: 'nand',
      family: '74hc',
      partNumber: '74HC00',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_74HC00_UNITS,
    },
    nor: {
      gateType: 'nor',
      family: '74hc',
      partNumber: '74HC02',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_74HC02_UNITS,
    },
    not: {
      gateType: 'not',
      family: '74hc',
      partNumber: '74HC04',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: HEX_INV_UNITS,
    },
    schmitt_inv: {
      gateType: 'schmitt_inv',
      family: '74hc',
      partNumber: '74HC14',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: HEX_INV_UNITS,
    },
    and: {
      gateType: 'and',
      family: '74hc',
      partNumber: '74HC08',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_74HC00_UNITS,
    },
    or: {
      gateType: 'or',
      family: '74hc',
      partNumber: '74HC32',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_74HC00_UNITS,
    },
    xor: {
      gateType: 'xor',
      family: '74hc',
      partNumber: '74HC86',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_74HC00_UNITS,
    },
    dff: {
      gateType: 'dff',
      family: '74hc',
      partNumber: '74HC74',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: DUAL_74HC74_UNITS,
    },
  },
  cd4000: {
    nand: {
      gateType: 'nand',
      family: 'cd4000',
      partNumber: 'CD4011',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_CD4000_UNITS,
    },
    nor: {
      gateType: 'nor',
      family: 'cd4000',
      partNumber: 'CD4001',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_CD4000_UNITS,
    },
    and: {
      gateType: 'and',
      family: 'cd4000',
      partNumber: 'CD4081',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_CD4000_UNITS,
    },
    or: {
      gateType: 'or',
      family: 'cd4000',
      partNumber: 'CD4071',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_CD4000_UNITS,
    },
    xor: {
      gateType: 'xor',
      family: 'cd4000',
      partNumber: 'CD4070',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: QUAD_CD4000_UNITS,
    },
    not: {
      gateType: 'not',
      family: 'cd4000',
      partNumber: 'CD4069',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: HEX_INV_UNITS,
    },
    schmitt_inv: {
      gateType: 'schmitt_inv',
      family: 'cd4000',
      partNumber: 'CD40106',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: HEX_INV_UNITS,
    },
    dff: {
      gateType: 'dff',
      family: 'cd4000',
      partNumber: 'CD4013',
      defaultPackage: 'DIP-14',
      gndPin: '7',
      vccPin: '14',
      units: DUAL_CD4013_UNITS,
    },
  },
  '74lvc1g': {
    nand: {
      gateType: 'nand',
      family: '74lvc1g',
      partNumber: '74LVC1G00',
      defaultPackage: 'SOT-23-5',
      gndPin: '3',
      vccPin: '5',
      units: SINGLE_2IN_SOT23_5_UNITS,
    },
    nor: {
      gateType: 'nor',
      family: '74lvc1g',
      partNumber: '74LVC1G02',
      defaultPackage: 'SOT-23-5',
      gndPin: '3',
      vccPin: '5',
      units: SINGLE_2IN_SOT23_5_UNITS,
    },
    and: {
      gateType: 'and',
      family: '74lvc1g',
      partNumber: '74LVC1G08',
      defaultPackage: 'SOT-23-5',
      gndPin: '3',
      vccPin: '5',
      units: SINGLE_2IN_SOT23_5_UNITS,
    },
    or: {
      gateType: 'or',
      family: '74lvc1g',
      partNumber: '74LVC1G32',
      defaultPackage: 'SOT-23-5',
      gndPin: '3',
      vccPin: '5',
      units: SINGLE_2IN_SOT23_5_UNITS,
    },
    xor: {
      gateType: 'xor',
      family: '74lvc1g',
      partNumber: '74LVC1G86',
      defaultPackage: 'SOT-23-5',
      gndPin: '3',
      vccPin: '5',
      units: SINGLE_2IN_SOT23_5_UNITS,
    },
    not: {
      gateType: 'not',
      family: '74lvc1g',
      partNumber: '74LVC1G04',
      defaultPackage: 'SOT-23-5',
      gndPin: '3',
      vccPin: '5',
      units: SINGLE_1IN_SOT23_5_UNITS,
    },
    schmitt_inv: {
      gateType: 'schmitt_inv',
      family: '74lvc1g',
      partNumber: '74LVC1G14',
      defaultPackage: 'SOT-23-5',
      gndPin: '3',
      vccPin: '5',
      units: SINGLE_1IN_SOT23_5_UNITS,
    },
  },
};

export function normalizeLogicIcFamily(family?: unknown): LogicIcFamily {
  if (typeof family === 'string') {
    const f = family.trim().toLowerCase();
    if (f === 'cd4000' || f === '4000') return 'cd4000';
    if (f === '74lvc1g' || f === 'lvc1g') return '74lvc1g';
    if (f === '74hc' || f === '74ls' || f === '74hct') return '74hc';
  }
  return '74hc';
}

/**
 * Look up the physical IC specification for a logic gate type & family.
 * If `packageId` is `'SOT-23-5'` (a 5-pin single-gate SMD package), the
 * 74LVC1G single-gate spec is selected automatically for supported gate types.
 */
export function getLogicIcSpec(
  gateType: string | undefined,
  family?: LogicIcFamily,
  packageId?: string
): LogicIcSpec | undefined {
  if (!isLogicGateType(gateType)) return undefined;
  const type = gateType.toLowerCase() as LogicGateType;
  const pkgUpper = packageId ? packageId.trim().toUpperCase() : '';
  const effectiveFamily: LogicIcFamily =
    pkgUpper === 'SOT-23-5' && type !== 'dff'
      ? '74lvc1g'
      : normalizeLogicIcFamily(family);

  return LOGIC_IC_SPECS[effectiveFamily][type] ?? LOGIC_IC_SPECS['74hc'][type];
}

/**
 * Resolves a schematic handle id on a logic gate (for a given family and
 * 0-based unit index) to its physical IC pin number string.
 */
export function resolveLogicHandlePin(
  gateType: string | undefined,
  handleId: string,
  family?: LogicIcFamily,
  unitIndex = 0,
  packageId?: string
): string | undefined {
  const spec = getLogicIcSpec(gateType, family, packageId);
  if (!spec) return undefined;

  const h = handleId.trim().toLowerCase();
  if (h === 'vcc' || h === 'vdd') return spec.vccPin;
  if (h === 'gnd' || h === 'vss') return spec.gndPin;

  const unit = spec.units[unitIndex] ?? spec.units[0];
  if (!unit) return undefined;

  if (unit.pins[h] !== undefined) return unit.pins[h];
  // Accept 'in' as an alias for 'in1' on single-input inverters (not / schmitt_inv).
  if (h === 'in' && unit.pins['in1'] !== undefined) return unit.pins['in1'];
  return undefined;
}

// ---------------------------------------------------------------------------
// Multi-Gate IC Packing
// ---------------------------------------------------------------------------

const UNIT_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export interface PackedLogicUnit {
  node: Node;
  nodeId: string;
  unitIndex: number;
  /** 'A', 'B', ... for multi-gate ICs, or '' for 1-unit packages like SOT-23-5. */
  unitSuffix: string;
  /** e.g. 'U1A', 'U1B', or 'U1' for single-unit packages. */
  unitDesignator: string;
  pinout: LogicGateUnitPinout;
}

export interface PackedLogicIc {
  /** Physical PCB component ID (reuses first unit's node.id for stability). */
  id: string;
  /** Reference designator for the physical IC, e.g. 'U1'. */
  designator: string;
  gateType: LogicGateType;
  family: LogicIcFamily;
  partNumber: string;
  packageId: string;
  spec: LogicIcSpec;
  units: PackedLogicUnit[];
  vccNet?: string;
  gndNet?: string;
}

export interface LogicPackingResult {
  packedIcs: PackedLogicIc[];
  /** Maps every packed schematic nodeId -> its physical IC and assigned gate unit. */
  nodeToUnit: Map<string, { ic: PackedLogicIc; unit: PackedLogicUnit }>;
}

/**
 * Groups compatible logic gate nodes (same gate type, IC family, resolved
 * package, and explicit supply rail overrides) into shared physical IC
 * packages (e.g. U1A–U1D in one 74HC00 DIP-14, spilling to U2 when full).
 * Single-gate packages (`SOT-23-5` / `74lvc1g`) are never packed together.
 */
export function packLogicGates(
  nodes: Node[],
  packageOverrides?: Record<string, string>,
  allNodesForDesignators?: Node[]
): LogicPackingResult {
  const designators = assignDesignators(allNodesForDesignators ?? nodes);

  // Preserve deterministic first-seen group ordering.
  const groups = new Map<
    string,
    {
      gateType: LogicGateType;
      spec: LogicIcSpec;
      packageId: string;
      vccNet?: string;
      gndNet?: string;
      nodes: Node[];
    }
  >();

  for (const node of nodes) {
    if (!isLogicGateType(node.type)) continue;
    const data = (node.data ?? {}) as LogicGateNodeData & {
      packageId?: string;
      excludeFromPcb?: boolean;
    };
    if (data.excludeFromPcb) continue;

    const gateType = node.type.toLowerCase() as LogicGateType;
    const rawPkg = packageOverrides?.[node.id] ?? data.packageId;
    const explicitPkg =
      rawPkg && rawPkg !== 'DEFAULT' ? rawPkg.trim() : undefined;

    const declaredFamily = data.icFamily
      ? normalizeLogicIcFamily(data.icFamily)
      : explicitPkg?.toUpperCase() === 'SOT-23-5' && gateType !== 'dff'
        ? '74lvc1g'
        : '74hc';

    const spec = getLogicIcSpec(gateType, declaredFamily, explicitPkg);
    if (!spec) continue;

    const resolvedPkg =
      spec.family === '74lvc1g' ? 'SOT-23-5' : (explicitPkg ?? spec.defaultPackage);
    const vccNet = typeof data.vccNet === 'string' && data.vccNet.trim() ? data.vccNet.trim() : undefined;
    const gndNet = typeof data.gndNet === 'string' && data.gndNet.trim() ? data.gndNet.trim() : undefined;

    const key = `${gateType}|${spec.family}|${resolvedPkg.toUpperCase()}|${vccNet ?? ''}|${gndNet ?? ''}`;
    let group = groups.get(key);
    if (!group) {
      group = {
        gateType,
        spec,
        packageId: resolvedPkg,
        vccNet,
        gndNet,
        nodes: [],
      };
      groups.set(key, group);
    }
    group.nodes.push(node);
  }

  const packedIcs: PackedLogicIc[] = [];
  const nodeToUnit = new Map<string, { ic: PackedLogicIc; unit: PackedLogicUnit }>();

  for (const group of groups.values()) {
    const isSingleGatePkg = group.packageId.toUpperCase() === 'SOT-23-5';
    const maxUnits = isSingleGatePkg ? 1 : Math.max(1, group.spec.units.length);

    for (let offset = 0; offset < group.nodes.length; offset += maxUnits) {
      const chunk = group.nodes.slice(offset, offset + maxUnits);
      const primary = chunk[0];
      const designator = designators[primary.id] || primary.id;

      const units: PackedLogicUnit[] = chunk.map((node, unitIndex) => {
        const unitSuffix = maxUnits > 1 ? (UNIT_LETTERS[unitIndex] ?? String(unitIndex + 1)) : '';
        return {
          node,
          nodeId: node.id,
          unitIndex,
          unitSuffix,
          unitDesignator: `${designator}${unitSuffix}`,
          pinout: group.spec.units[unitIndex] ?? group.spec.units[0],
        };
      });

      const ic: PackedLogicIc = {
        id: primary.id,
        designator,
        gateType: group.gateType,
        family: group.spec.family,
        partNumber: group.spec.partNumber,
        packageId: group.packageId,
        spec: group.spec,
        units,
        vccNet: group.vccNet,
        gndNet: group.gndNet,
      };

      packedIcs.push(ic);
      for (const unit of units) {
        nodeToUnit.set(unit.nodeId, { ic, unit });
      }
    }
  }

  return { packedIcs, nodeToUnit };
}

// ---------------------------------------------------------------------------
// Logic IC Power & Ground Net Resolution
// ---------------------------------------------------------------------------

export interface ResolvedPowerNets {
  gndNetId: string | null;
  vccNetId: string | null;
}

const POSITIVE_RAIL_RANK: Record<string, number> = {
  VCC: 1,
  VDD: 2,
  '+5V': 3,
  '5V': 4,
  '+3.3V': 5,
  '+3V3': 6,
  '3V3': 7,
  '3.3V': 8,
  'V+': 9,
  '+9V': 10,
  '+12V': 11,
};

/**
 * Returns true if a net or rail name looks like a positive logic supply rail
 * (e.g. `+5V`, `+3.3V`, `VCC`, `VDD`, `+3V3`, `+12V`), and false for negative
 * or ground rails (`-5V`, `VEE`, `VSS`, `GND`).
 */
export function isPositiveSupplyRailName(name: string): boolean {
  const s = name.trim().toUpperCase();
  if (!s) return false;
  if (s.startsWith('-') || s === 'GND' || s === '0' || s === 'VEE' || s === 'VSS' || s === 'AGND' || s === 'DGND') {
    return false;
  }
  if (POSITIVE_RAIL_RANK[s] !== undefined) return true;
  return /^(\+?\d+(\.\d+)?V|\+?\d+V\d+|VCC\w*|VDD\w*)$/.test(s);
}

function findNetByName(nets: PcbNet[], targetName: string): PcbNet | undefined {
  const raw = targetName.trim();
  if (!raw) return undefined;
  const upper = raw.toUpperCase();
  const key = netKey(raw).toUpperCase();
  return nets.find(
    n =>
      n.id.toUpperCase() === upper ||
      n.name.toUpperCase() === upper ||
      netKey(n.name).toUpperCase() === key
  );
}

/**
 * Resolves the primary GND and VCC net IDs in `nets` for logic IC supply pins.
 *
 * Resolution priority:
 *   - Explicit `overrides.gndNet` / `overrides.vccNet` (or `node.data.gndNet` / `node.data.vccNet`)
 *   - Ground net (`net.isGround`, `'GND'`, or `'0'`)
 *   - Positive `powerrail` nodes (`+5V`, `+3.3V`, `VCC`, `VDD`, etc.)
 *   - Named positive supply nets in `nets`
 *   - Positive (`pos`) terminal of a DC `voltage` source node
 */
export function resolveLogicPowerNets(
  nodes: Node[],
  nets: PcbNet[],
  overrides?: { vccNet?: string; gndNet?: string }
): ResolvedPowerNets {
  // If no explicit overrides were passed, check if logic nodes in the circuit declare one.
  let explicitVcc = overrides?.vccNet?.trim() || undefined;
  let explicitGnd = overrides?.gndNet?.trim() || undefined;
  if (!explicitVcc || !explicitGnd) {
    for (const n of nodes) {
      if (!isLogicGateType(n.type)) continue;
      const d = (n.data ?? {}) as LogicGateNodeData;
      if (!explicitVcc && typeof d.vccNet === 'string' && d.vccNet.trim()) {
        explicitVcc = d.vccNet.trim();
      }
      if (!explicitGnd && typeof d.gndNet === 'string' && d.gndNet.trim()) {
        explicitGnd = d.gndNet.trim();
      }
    }
  }

  // 1. Resolve GND net
  let gndNetId: string | null = null;
  if (explicitGnd) {
    gndNetId = findNetByName(nets, explicitGnd)?.id ?? null;
  }
  if (!gndNetId) {
    const gnd = nets.find(
      n =>
        n.isGround ||
        n.id === 'GND' ||
        n.id === '0' ||
        n.name.toUpperCase() === 'GND' ||
        n.name === '0'
    );
    gndNetId = gnd?.id ?? null;
  }

  // 2. Resolve VCC net
  let vccNetId: string | null = null;
  if (explicitVcc) {
    vccNetId = findNetByName(nets, explicitVcc)?.id ?? null;
  }

  // 2a. Match against positive powerrail nodes present in the schematic
  if (!vccNetId) {
    const railNames: string[] = [];
    for (const n of nodes) {
      if ((n.type || '').toLowerCase() !== 'powerrail') continue;
      const d = (n.data ?? {}) as RawNodeData;
      const rName = nodeNetName('powerrail', d);
      if (rName && isPositiveSupplyRailName(rName)) {
        railNames.push(rName);
      }
    }
    if (railNames.length > 0) {
      const candidates: Array<{ net: PcbNet; rank: number }> = [];
      for (const rName of railNames) {
        const net = findNetByName(nets, rName);
        if (net && net.id !== gndNetId) {
          const rank = POSITIVE_RAIL_RANK[rName.trim().toUpperCase()] ?? 50;
          candidates.push({ net, rank });
        }
      }
      candidates.sort((a, b) => a.rank - b.rank);
      if (candidates.length > 0) vccNetId = candidates[0].net.id;
    }
  }

  // 2b. Match against any positively-named supply net in `nets` (e.g. from netlabel or rail)
  if (!vccNetId) {
    const candidates: Array<{ net: PcbNet; rank: number }> = [];
    for (const net of nets) {
      if (net.id === gndNetId || net.isGround) continue;
      if (isPositiveSupplyRailName(net.name)) {
        const rank = POSITIVE_RAIL_RANK[net.name.trim().toUpperCase()] ?? 50;
        candidates.push({ net, rank });
      }
    }
    candidates.sort((a, b) => a.rank - b.rank);
    if (candidates.length > 0) vccNetId = candidates[0].net.id;
  }

  // 2c. Fall back to the positive ('pos') terminal of a DC `voltage` source
  if (!vccNetId) {
    const voltageById = new Map<string, number>();
    for (const n of nodes) {
      if ((n.type || '').toLowerCase() !== 'voltage') continue;
      const d = (n.data ?? {}) as { voltage?: number; label?: string };
      let v = typeof d.voltage === 'number' && Number.isFinite(d.voltage) ? d.voltage : NaN;
      if (Number.isNaN(v) && typeof d.label === 'string') {
        const m = d.label.match(/(-?\d+(?:\.\d+)?)\s*v/i);
        if (m) v = parseFloat(m[1]);
      }
      voltageById.set(n.id, Number.isNaN(v) ? 5 : v);
    }

    if (voltageById.size > 0) {
      const candidates: Array<{ netId: string; score: number }> = [];
      for (const net of nets) {
        if (net.id === gndNetId || net.isGround) continue;
        for (const port of net.ports) {
          if (port.handleId.toLowerCase() !== 'pos') continue;
          const v = voltageById.get(port.nodeId);
          if (v === undefined || v <= 0) continue;
          // Prefer standard 5V / 3.3V logic supplies over arbitrary voltages.
          const score =
            Math.abs(v - 5) < 0.2 ? 1
              : Math.abs(v - 3.3) < 0.2 ? 2
                : v >= 1.8 && v <= 15 ? 3
                  : 4;
          candidates.push({ netId: net.id, score });
        }
      }
      candidates.sort((a, b) => a.score - b.score);
      if (candidates.length > 0) vccNetId = candidates[0].netId;
    }
  }

  return { gndNetId, vccNetId };
}
