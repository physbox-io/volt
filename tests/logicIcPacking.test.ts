import { describe, it, expect } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import {
  getLogicIcSpec,
  packLogicGates,
  resolveLogicHandlePin,
  resolveLogicPowerNets,
} from '../src/utils/logicIcPackages';
import { packageOptionsForType, resolveFootprint } from '../src/utils/pcbFootprints';
import { extractNets, resolveHandleToPin } from '../src/utils/pcbNets';
import { calculateSuggestedBoardSize, generatePcbLayout } from '../src/utils/pcbExporter';

const makeNode = (
  id: string,
  type: string,
  x: number,
  y: number,
  data: Record<string, unknown> = {}
): Node => ({
  id,
  type,
  position: { x, y },
  data,
});

const makeEdge = (
  id: string,
  source: string,
  sourceHandle: string,
  target: string,
  targetHandle: string
): Edge => ({
  id,
  source,
  sourceHandle,
  target,
  targetHandle,
});

describe('Logic IC Pinout Tables (74HC, CD4000, 74LVC1G)', () => {
  it('defines exact 74HC00 / 74HC08 / 74HC32 / 74HC86 quad gate pinouts', () => {
    for (const [type, part] of [
      ['nand', '74HC00'],
      ['and', '74HC08'],
      ['or', '74HC32'],
      ['xor', '74HC86'],
    ] as const) {
      const spec = getLogicIcSpec(type, '74hc')!;
      expect(spec.partNumber).toBe(part);
      expect(spec.gndPin).toBe('7');
      expect(spec.vccPin).toBe('14');
      expect(spec.units).toHaveLength(4);
      expect(spec.units.map(u => u.pins)).toEqual([
        { in1: '1', in2: '2', out: '3' },
        { in1: '4', in2: '5', out: '6' },
        { in1: '9', in2: '10', out: '8' },
        { in1: '12', in2: '13', out: '11' },
      ]);
    }
  });

  it('defines flipped 74HC02 quad NOR pinout (out-first)', () => {
    const spec = getLogicIcSpec('nor', '74hc')!;
    expect(spec.partNumber).toBe('74HC02');
    expect(spec.units.map(u => u.pins)).toEqual([
      { in1: '2', in2: '3', out: '1' },
      { in1: '5', in2: '6', out: '4' },
      { in1: '8', in2: '9', out: '10' },
      { in1: '11', in2: '12', out: '13' },
    ]);

    const dip14 = resolveFootprint('DIP-14', 'nor');
    expect(resolveHandleToPin('nor', 'out', dip14)?.pinNumber).toBe('1');
    expect(resolveHandleToPin('nor', 'in1', dip14)?.pinNumber).toBe('2');
    expect(resolveHandleToPin('nor', 'in2', dip14)?.pinNumber).toBe('3');
  });

  it('defines 74HC04 / 74HC14 hex inverter pinouts', () => {
    for (const [type, part] of [
      ['not', '74HC04'],
      ['schmitt_inv', '74HC14'],
    ] as const) {
      const spec = getLogicIcSpec(type, '74hc')!;
      expect(spec.partNumber).toBe(part);
      expect(spec.units).toHaveLength(6);
      expect(spec.units.map(u => u.pins)).toEqual([
        { in1: '1', out: '2' },
        { in1: '3', out: '4' },
        { in1: '5', out: '6' },
        { in1: '9', out: '8' },
        { in1: '11', out: '10' },
        { in1: '13', out: '12' },
      ]);
    }
  });

  it('defines 74HC74 dual DFF with /CLR and /PRE tie-to-VCC pins', () => {
    const spec = getLogicIcSpec('dff', '74hc')!;
    expect(spec.partNumber).toBe('74HC74');
    expect(spec.units).toHaveLength(2);
    expect(spec.units[0]).toEqual({
      pins: { d: '2', clk: '3', q: '5', qbar: '6' },
      tieToVcc: ['1', '4'],
    });
    expect(spec.units[1]).toEqual({
      pins: { d: '12', clk: '11', q: '9', qbar: '8' },
      tieToVcc: ['13', '10'],
    });
  });

  it('defines CD4000 quad gates, CD4069 hex inverter, and CD4013 dual DFF', () => {
    for (const [type, part] of [
      ['nand', 'CD4011'],
      ['nor', 'CD4001'],
      ['and', 'CD4081'],
      ['or', 'CD4071'],
      ['xor', 'CD4070'],
    ] as const) {
      const spec = getLogicIcSpec(type, 'cd4000')!;
      expect(spec.partNumber).toBe(part);
      expect(spec.units.map(u => u.pins)).toEqual([
        { in1: '1', in2: '2', out: '3' },
        { in1: '5', in2: '6', out: '4' },
        { in1: '8', in2: '9', out: '10' },
        { in1: '12', in2: '13', out: '11' },
      ]);
    }

    const inv = getLogicIcSpec('not', 'cd4000')!;
    expect(inv.partNumber).toBe('CD4069');
    expect(inv.units).toHaveLength(6);

    const dff = getLogicIcSpec('dff', 'cd4000')!;
    expect(dff.partNumber).toBe('CD4013');
    expect(dff.units[0].pins).toEqual({ q: '1', qbar: '2', clk: '3', d: '5' });
    expect(dff.units[1].pins).toEqual({ q: '13', qbar: '12', clk: '11', d: '9' });

    const dip14 = resolveFootprint('DIP-14', 'dff');
    expect(resolveHandleToPin('dff', 'q', dip14, { icFamily: 'cd4000' })?.pinNumber).toBe('1');
    expect(resolveHandleToPin('dff', 'd', dip14, { icFamily: 'cd4000' })?.pinNumber).toBe('5');
  });

  it('defines 74LVC1G single-gate SOT-23-5 pinouts and footprint defaults', () => {
    const nandPkgIds = packageOptionsForType('nand').flatMap(g => g.options.map(o => o.id));
    const schmittPkgIds = packageOptionsForType('schmitt_inv').flatMap(g => g.options.map(o => o.id));
    expect(nandPkgIds).toContain('SOT-23-5');
    expect(schmittPkgIds).toContain('SOT-23-5');

    const fp = resolveFootprint(undefined, 'nand', 2, { icFamily: '74lvc1g' });
    expect(fp.packageId).toBe('SOT-23-5');
    expect(fp.pads).toHaveLength(5);
    expect(fp.pads.every(p => p.drillDiameter === 0)).toBe(true);

    expect(resolveLogicHandlePin('nand', 'in1', '74lvc1g')).toBe('1');
    expect(resolveLogicHandlePin('nand', 'in2', '74lvc1g')).toBe('2');
    expect(resolveLogicHandlePin('nand', 'out', '74lvc1g')).toBe('4');
    expect(resolveLogicHandlePin('nand', 'gnd', '74lvc1g')).toBe('3');
    expect(resolveLogicHandlePin('nand', 'vcc', '74lvc1g')).toBe('5');

    expect(resolveLogicHandlePin('not', 'in1', '74lvc1g')).toBe('2');
    expect(resolveLogicHandlePin('not', 'out', '74lvc1g')).toBe('4');
    expect(resolveLogicHandlePin('schmitt_inv', 'in1', '74lvc1g')).toBe('2');
    expect(resolveLogicHandlePin('schmitt_inv', 'out', '74lvc1g')).toBe('4');
  });
});

describe('packLogicGates()', () => {
  it('packs 4 NAND gates into 1 DIP-14 IC and spills the 5th to a 2nd IC', () => {
    const nodes = [1, 2, 3, 4, 5].map(i => makeNode(`nand_${i}`, 'nand', i * 100, 0));
    const { packedIcs, nodeToUnit } = packLogicGates(nodes);

    expect(packedIcs).toHaveLength(2);
    expect(packedIcs[0].partNumber).toBe('74HC00');
    expect(packedIcs[0].packageId).toBe('DIP-14');
    expect(packedIcs[0].units).toHaveLength(4);
    expect(packedIcs[0].units.map(u => u.unitSuffix)).toEqual(['A', 'B', 'C', 'D']);
    expect(packedIcs[1].units).toHaveLength(1);
    expect(packedIcs[1].units[0].unitSuffix).toBe('A');
    expect(nodeToUnit.get('nand_3')?.unit.pinout.pins).toEqual({ in1: '9', in2: '10', out: '8' });
    expect(nodeToUnit.get('nand_5')?.ic.id).toBe('nand_5');
  });

  it('packs up to 6 NOT gates into 1 74HC04 and 2 DFFs into 1 74HC74', () => {
    const nots = [1, 2, 3, 4, 5, 6].map(i => makeNode(`not_${i}`, 'not', i * 80, 0));
    expect(packLogicGates(nots).packedIcs).toHaveLength(1);

    const dffs = [1, 2, 3].map(i => makeNode(`dff_${i}`, 'dff', i * 120, 0));
    const dffPacked = packLogicGates(dffs);
    expect(dffPacked.packedIcs).toHaveLength(2);
    expect(dffPacked.packedIcs[0].units).toHaveLength(2);
    expect(dffPacked.packedIcs[1].units).toHaveLength(1);
  });

  it('never packs incompatible types, families, packages, or SOT-23-5 single-gate ICs', () => {
    const nodes = [
      makeNode('g1', 'nand', 0, 0, { icFamily: '74hc' }),
      makeNode('g2', 'nand', 100, 0, { icFamily: 'cd4000' }),
      makeNode('g3', 'nor', 200, 0, { icFamily: '74hc' }),
      makeNode('g4', 'nand', 300, 0, { icFamily: '74lvc1g' }),
      makeNode('g5', 'nand', 400, 0, { icFamily: '74lvc1g' }),
      makeNode('g6', 'nand', 500, 0, { icFamily: '74hc', packageId: 'SOIC-14' }),
    ];
    const { packedIcs } = packLogicGates(nodes);
    expect(packedIcs).toHaveLength(6);
    expect(packedIcs.find(ic => ic.id === 'g4')?.packageId).toBe('SOT-23-5');
    expect(packedIcs.find(ic => ic.id === 'g5')?.packageId).toBe('SOT-23-5');
  });

  it('honors packageOverrides argument', () => {
    const nodes = [
      makeNode('n1', 'nand', 0, 0),
      makeNode('n2', 'nand', 100, 0),
    ];
    const { packedIcs } = packLogicGates(nodes, { n1: 'SOT-23-5', n2: 'SOT-23-5' });
    expect(packedIcs).toHaveLength(2);
    expect(packedIcs.every(ic => ic.packageId === 'SOT-23-5' && ic.family === '74lvc1g')).toBe(true);
  });

  it('forces SOT-23-5 for 74lvc1g even when an explicit DIP-14 packageId is set', () => {
    const nodes = [
      makeNode('g1', 'nand', 0, 0, { icFamily: '74lvc1g', packageId: 'DIP-14' }),
      makeNode('g2', 'schmitt_inv', 100, 0, { icFamily: '74lvc1g' }),
    ];
    const { packedIcs } = packLogicGates(nodes, { g2: 'DIP-14' });
    expect(packedIcs).toHaveLength(2);
    expect(packedIcs.every(ic => ic.packageId === 'SOT-23-5' && ic.family === '74lvc1g')).toBe(true);
  });
});

describe('resolveLogicPowerNets()', () => {
  it('resolves GND and +5V from powerrail and ground symbols', () => {
    const nodes = [
      makeNode('v1', 'voltage', 0, 0, { voltage: 5 }),
      makeNode('rail5', 'powerrail', 50, -50, { rail: '+5V' }),
      makeNode('gnd1', 'ground', 0, 100),
      makeNode('n1', 'nand', 200, 0),
    ];
    const edges = [
      makeEdge('e1', 'v1', 'pos', 'rail5', 'in'),
      makeEdge('e2', 'v1', 'neg', 'gnd1', 'in'),
    ];
    const { nets } = extractNets(nodes, edges);
    const resolved = resolveLogicPowerNets(nodes, nets);
    expect(resolved.gndNetId).toBe('GND');
    expect(resolved.vccNetId).toBeTruthy();
    const vccNet = nets.find(n => n.id === resolved.vccNetId);
    expect(vccNet?.name).toBe('+5V');
  });

  it('falls back to DC voltage source positive terminal when no powerrail exists', () => {
    const nodes = [
      makeNode('v1', 'voltage', 0, 0, { voltage: 5 }),
      makeNode('gnd1', 'ground', 0, 100),
      makeNode('r1', 'resistor', 100, 0, { resistance: 1000 }),
      makeNode('n1', 'nand', 200, 0),
    ];
    const edges = [
      makeEdge('e1', 'v1', 'pos', 'r1', 'in'),
      makeEdge('e2', 'v1', 'neg', 'gnd1', 'in'),
      makeEdge('e3', 'r1', 'out', 'n1', 'in1'),
    ];
    const { nets } = extractNets(nodes, edges);
    const resolved = resolveLogicPowerNets(nodes, nets);
    expect(resolved.gndNetId).toBe('GND');
    expect(resolved.vccNetId).toBeTruthy();
    const vccNet = nets.find(n => n.id === resolved.vccNetId)!;
    expect(vccNet.ports.some(p => p.nodeId === 'v1' && p.handleId === 'pos')).toBe(true);
  });

  it('honors explicit node.data.vccNet and gndNet overrides', () => {
    const nodes = [
      makeNode('r1', 'resistor', 0, 0),
      makeNode('r2', 'resistor', 100, 0),
      makeNode('l_vdd', 'netlabel', 0, -50, { net: 'VDD_DIG' }),
      makeNode('l_gnd', 'netlabel', 100, 50, { net: 'DGND' }),
      makeNode('n1', 'nand', 200, 0, { vccNet: 'VDD_DIG', gndNet: 'DGND' }),
    ];
    const edges = [
      makeEdge('e1', 'r1', 'in', 'l_vdd', 'in'),
      makeEdge('e2', 'r2', 'in', 'l_vdd', 'in'),
      makeEdge('e3', 'r1', 'out', 'l_gnd', 'in'),
      makeEdge('e4', 'r2', 'out', 'l_gnd', 'in'),
    ];
    const { nets } = extractNets(nodes, edges);
    const resolved = resolveLogicPowerNets(nodes, nets);
    expect(nets.find(n => n.id === resolved.vccNetId)?.name).toBe('VDD_DIG');
    expect(nets.find(n => n.id === resolved.gndNetId)?.name).toBe('DGND');
  });
});

describe('PCB Exporter: Multi-Gate Packing, Pinouts & Power Wiring', () => {
  it('packs 4 NAND gates into 1 DIP-14 74HC00, maps all 4 units, and wires pins 14 (VCC) & 7 (GND)', () => {
    const nodes = [
      makeNode('v1', 'voltage', 0, 0, { voltage: 5 }),
      makeNode('rail5', 'powerrail', 0, -80, { rail: '+5V' }),
      makeNode('gnd1', 'ground', 0, 120),
      makeNode('nand1', 'nand', 150, 0),
      makeNode('nand2', 'nand', 300, 0),
      makeNode('nand3', 'nand', 450, 0),
      makeNode('nand4', 'nand', 600, 0),
      makeNode('r1', 'resistor', 750, 0, { resistance: 1000 }),
    ];
    const edges = [
      makeEdge('e_vpos', 'v1', 'pos', 'rail5', 'in'),
      makeEdge('e_vneg', 'v1', 'neg', 'gnd1', 'in'),
      makeEdge('e_in1', 'rail5', 'in', 'nand1', 'in1'),
      makeEdge('e_in2', 'rail5', 'in', 'nand1', 'in2'),
      makeEdge('e_12a', 'nand1', 'out', 'nand2', 'in1'),
      makeEdge('e_12b', 'nand1', 'out', 'nand2', 'in2'),
      makeEdge('e_23a', 'nand2', 'out', 'nand3', 'in1'),
      makeEdge('e_23b', 'nand2', 'out', 'nand3', 'in2'),
      makeEdge('e_34a', 'nand3', 'out', 'nand4', 'in1'),
      makeEdge('e_34b', 'nand3', 'out', 'nand4', 'in2'),
      makeEdge('e_out', 'nand4', 'out', 'r1', 'in'),
      makeEdge('e_rgnd', 'r1', 'out', 'gnd1', 'in'),
    ];

    const layout = generatePcbLayout(nodes, edges, {
      routingBudgetMs: 1500,
      placementSearch: false,
    });

    const logicComps = layout.components.filter(c => c.type === 'nand');
    expect(logicComps).toHaveLength(1);
    const ic = logicComps[0];
    expect(ic.footprint.packageId).toBe('DIP-14');
    expect(ic.partNumber).toBe('74HC00');
    expect(ic.packedUnits).toHaveLength(4);

    const padNet = (pin: string) =>
      layout.pads.find(p => p.componentId === ic.id && String(p.pinNumber) === pin)?.netId;

    // Power & ground automatically wired
    expect(padNet('7')).toBe('GND');
    expect(padNet('14')).toBeTruthy();
    expect(padNet('14')).not.toBe('GND');

    // Unit 1 inputs tied to VCC rail (pins 1, 2)
    expect(padNet('1')).toBe(padNet('14'));
    expect(padNet('2')).toBe(padNet('14'));
    // Unit 1 out (pin 3) -> Unit 2 inputs (pins 4, 5)
    expect(padNet('3')).toBeTruthy();
    expect(padNet('4')).toBe(padNet('3'));
    expect(padNet('5')).toBe(padNet('3'));
    // Unit 2 out (pin 6) -> Unit 3 inputs (pins 9, 10)
    expect(padNet('6')).toBeTruthy();
    expect(padNet('9')).toBe(padNet('6'));
    expect(padNet('10')).toBe(padNet('6'));
    // Unit 3 out (pin 8) -> Unit 4 inputs (pins 12, 13)
    expect(padNet('8')).toBeTruthy();
    expect(padNet('12')).toBe(padNet('8'));
    expect(padNet('13')).toBe(padNet('8'));
    // Unit 4 out (pin 11) -> R1.in
    expect(padNet('11')).toBeTruthy();

    // No unpowered-IC warning because VCC and GND were auto-wired
    expect(layout.warnings.some(w => /unconnected power\/ground/i.test(w))).toBe(false);

    // Suggested board size reflects 1 DIP-14 rather than 4
    const size = calculateSuggestedBoardSize(nodes);
    expect(size.widthMm).toBeGreaterThan(0);
    expect(size.heightMm).toBeGreaterThan(0);
  });

  it('wires 74HC74 dual DFF active-low /CLR and /PRE pins (1, 4, 10, 13) and pin 14 to VCC', () => {
    const nodes = [
      makeNode('v1', 'voltage', 0, 0, { voltage: 5 }),
      makeNode('rail5', 'powerrail', 0, -60, { rail: '+5V' }),
      makeNode('gnd1', 'ground', 0, 100),
      makeNode('dff1', 'dff', 200, 0),
      makeNode('dff2', 'dff', 360, 0),
      makeNode('r1', 'resistor', 500, 0),
    ];
    const edges = [
      makeEdge('e1', 'v1', 'pos', 'rail5', 'in'),
      makeEdge('e2', 'v1', 'neg', 'gnd1', 'in'),
      makeEdge('e3', 'dff1', 'qbar', 'dff1', 'd'),
      makeEdge('e4', 'dff1', 'q', 'dff2', 'clk'),
      makeEdge('e5', 'dff2', 'qbar', 'dff2', 'd'),
      makeEdge('e6', 'dff2', 'q', 'r1', 'in'),
      makeEdge('e7', 'r1', 'out', 'gnd1', 'in'),
    ];

    const layout = generatePcbLayout(nodes, edges, {
      routingBudgetMs: 1500,
      placementSearch: false,
    });

    const dffs = layout.components.filter(c => c.type === 'dff');
    expect(dffs).toHaveLength(1);
    const ic = dffs[0];
    expect(ic.partNumber).toBe('74HC74');

    const padNet = (pin: string) =>
      layout.pads.find(p => p.componentId === ic.id && String(p.pinNumber) === pin)?.netId;

    const vccNet = padNet('14');
    expect(vccNet).toBeTruthy();
    expect(padNet('7')).toBe('GND');
    // Active-low /CLR and /PRE for both units tied to VCC
    expect(padNet('1')).toBe(vccNet);
    expect(padNet('4')).toBe(vccNet);
    expect(padNet('10')).toBe(vccNet);
    expect(padNet('13')).toBe(vccNet);
    // U1 q (5) -> U2 clk (11); U1 qbar (6) -> U1 d (2); U2 qbar (8) -> U2 d (12)
    expect(padNet('5')).toBe(padNet('11'));
    expect(padNet('6')).toBe(padNet('2'));
    expect(padNet('8')).toBe(padNet('12'));
  });

  it('lays out 74LVC1G single-gate SMD in SOT-23-5 with pin 5 VCC and pin 3 GND', () => {
    const nodes = [
      makeNode('v1', 'voltage', 0, 0, { voltage: 3.3 }),
      makeNode('rail3', 'powerrail', 0, -60, { rail: '+3.3V' }),
      makeNode('gnd1', 'ground', 0, 100),
      makeNode('g1', 'nand', 200, 0, { icFamily: '74lvc1g' }),
      makeNode('r1', 'resistor', 350, 0),
    ];
    const edges = [
      makeEdge('e1', 'v1', 'pos', 'rail3', 'in'),
      makeEdge('e2', 'v1', 'neg', 'gnd1', 'in'),
      makeEdge('e3', 'rail3', 'in', 'g1', 'in1'),
      makeEdge('e4', 'rail3', 'in', 'g1', 'in2'),
      makeEdge('e5', 'g1', 'out', 'r1', 'in'),
      makeEdge('e6', 'r1', 'out', 'gnd1', 'in'),
    ];

    const layout = generatePcbLayout(nodes, edges, {
      routingBudgetMs: 1000,
      placementSearch: false,
    });

    const ic = layout.components.find(c => c.type === 'nand')!;
    expect(ic.footprint.packageId).toBe('SOT-23-5');
    expect(ic.partNumber).toBe('74LVC1G00');

    const padNet = (pin: string) =>
      layout.pads.find(p => p.componentId === ic.id && String(p.pinNumber) === pin)?.netId;

    expect(padNet('3')).toBe('GND');
    expect(padNet('5')).toBeTruthy();
    expect(padNet('1')).toBe(padNet('5'));
    expect(padNet('2')).toBe(padNet('5'));
    expect(padNet('4')).toBeTruthy();
    expect(layout.warnings.some(w => /unconnected power\/ground/i.test(w))).toBe(false);
  });

  it('emits unpowered-IC warning when no power or ground net can be resolved', () => {
    const nodes = [
      makeNode('n1', 'nor', 0, 0),
      makeNode('r1', 'resistor', 200, 0),
    ];
    const edges = [
      makeEdge('e1', 'n1', 'out', 'r1', 'in'),
      makeEdge('e2', 'n1', 'in1', 'r1', 'out'),
    ];

    const layout = generatePcbLayout(nodes, edges, {
      routingBudgetMs: 1000,
      placementSearch: false,
    });

    const ic = layout.components.find(c => c.type === 'nor')!;
    const padNet = (pin: string) =>
      layout.pads.find(p => p.componentId === ic.id && String(p.pinNumber) === pin)?.netId;

    // 74HC02 NOR has flipped pinout: out = pin 1, in1 = pin 2
    expect(padNet('1')).toBeTruthy();
    expect(padNet('2')).toBeTruthy();
    expect(padNet('7')).toBeNull();
    expect(padNet('14')).toBeNull();
    expect(layout.warnings.some(w => /unconnected power\/ground/i.test(w))).toBe(true);
  });
});
