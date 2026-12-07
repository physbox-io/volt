import { describe, it, expect, beforeAll } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import { Simulation } from 'eecircuit-engine';
import { generateSpiceNetlist } from '../src/utils/spice';
import type { EmitContext } from '../src/utils/netlist/part';
import { relay } from '../src/utils/netlist/parts/relay';
import { optocoupler } from '../src/utils/netlist/parts/optocoupler';
import { bridgeRect } from '../src/utils/netlist/parts/bridgeRect';
import { scr, triac } from '../src/utils/netlist/parts/thyristor';
import { tvs } from '../src/utils/netlist/parts/tvs';
import { DIODE_MODELS, getDiodeModel, resolveDiodeParams } from '../src/utils/deviceModels';
import type { SpiceResult } from '../src/types/simulation';

let engine: Simulation;
beforeAll(async () => {
  engine = new Simulation();
  await engine.start();
});

function makeCtx(pins: Record<string, string>): EmitContext {
  return {
    net: handle => pins[handle] ?? `nc_${handle}`,
    acDrive: '',
    time: 0,
    length: 0.02,
    logic: () => null,
    realtime: false,
  };
}

async function runRawSpice(netlist: string) {
  engine.setNetList(netlist);
  const result = (await engine.runSim()) as SpiceResult;
  const v = (name: string) => {
    const idx = result.variableNames.findIndex(n => n.toLowerCase() === name.toLowerCase());
    expect(idx, `${name} in [${result.variableNames.join(', ')}]`).toBeGreaterThanOrEqual(0);
    return result.data[idx].values as number[];
  };
  return { result, v, t: v('time') };
}

function sampleAt(t: number[], y: number[], targetT: number): number {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < t.length; i++) {
    const d = Math.abs(t[i] - targetT);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return y[best];
}

describe('Relay SPICE model', () => {
  it('switches NO/NC contacts cleanly and honors pull-in / drop-out hysteresis', async () => {
    const node: Node = {
      id: 'k1',
      type: 'relay',
      position: { x: 0, y: 0 },
      data: { coilR: 100, vPullIn: 3.5, vDropOut: 1.5, contactR: 0.05 },
    };
    const cards = relay.emit(node, makeCtx({
      coil_pos: 'vcoil',
      coil_neg: '0',
      com: 'vcom',
      no: 'vno',
      nc: 'vnc',
    }));

    // Coil PWL: 0V (0-2ms) -> 5V (3-6ms) -> 2.5V (7-10ms, stays latched!) -> 0.5V (11-14ms, drops out!)
    const netlist = [
      'Relay Test',
      'Vcoil vcoil 0 PWL(0 0 2m 0 3m 5 6m 5 7m 2.5 10m 2.5 11m 0.5 14m 0.5)',
      'Vcom vcom 0 DC 10',
      'Rno vno 0 1k',
      'Rnc vnc 0 1k',
      cards,
      '.tran 0.1m 14m',
      '.end',
    ].join('\n');

    const { t, v } = await runRawSpice(netlist);
    const vno = v('v(vno)');
    const vnc = v('v(vnc)');

    // t=1ms (coil=0V): NC closed (~10V), NO open (~0V)
    expect(sampleAt(t, vnc, 0.001)).toBeGreaterThan(9.9);
    expect(sampleAt(t, vno, 0.001)).toBeLessThan(0.1);

    // t=5ms (coil=5V > 3.5V): NO closed (~10V), NC open (~0V)
    expect(sampleAt(t, vno, 0.005)).toBeGreaterThan(9.9);
    expect(sampleAt(t, vnc, 0.005)).toBeLessThan(0.1);

    // t=9ms (coil=2.5V, between 1.5V dropOut and 3.5V pullIn): still latched ON!
    expect(sampleAt(t, vno, 0.009)).toBeGreaterThan(9.9);
    expect(sampleAt(t, vnc, 0.009)).toBeLessThan(0.1);

    // t=13ms (coil=0.5V < 1.5V): dropped out -> NC closed (~10V), NO open (~0V)
    expect(sampleAt(t, vnc, 0.013)).toBeGreaterThan(9.9);
    expect(sampleAt(t, vno, 0.013)).toBeLessThan(0.1);
  });
});

describe('Optocoupler SPICE model', () => {
  it('transfers LED current to isolated collector-emitter stage according to CTR', async () => {
    const node: Node = {
      id: 'u1',
      type: 'optocoupler',
      position: { x: 0, y: 0 },
      data: { ctr: 100, vLed: 1.2 },
    };
    const cards = optocoupler.emit(node, makeCtx({
      anode: 'van',
      cathode: '0',
      collector: 'vcol',
      emitter: '0',
    }));

    // Input pulses 0V (0-2ms) -> 5V (3-6ms) through 380 ohm => I_led ≈ (5-1.2)/380 = 10mA.
    // Output: 10V through 500 ohm => at 10mA collector current, V(vcol) ≈ 5V.
    const netlist = [
      'Optocoupler Test',
      'Vin vin 0 PWL(0 0 2m 0 2.1m 5 6m 5)',
      'Rin vin van 380',
      'Vcc vcc 0 DC 10',
      'Rc vcc vcol 500',
      cards,
      '.tran 0.1m 6m',
      '.end',
    ].join('\n');

    const { t, v } = await runRawSpice(netlist);
    const vcol = v('v(vcol)');

    // LED off: collector sits at 10V rail
    expect(sampleAt(t, vcol, 0.001)).toBeGreaterThan(9.9);
    // LED on (~10mA, CTR=100%): collector drops to ~5V
    const vOn = sampleAt(t, vcol, 0.005);
    expect(vOn).toBeGreaterThan(4.2);
    expect(vOn).toBeLessThan(5.8);
  });
});

describe('Bridge Rectifier SPICE model', () => {
  it('full-wave rectifies both AC half-cycles across the DC load', async () => {
    const node: Node = {
      id: 'br1',
      type: 'bridge_rect',
      position: { x: 0, y: 0 },
      data: { v_drop: 0.7 },
    };
    const cards = bridgeRect.emit(node, makeCtx({
      ac1: 'ac1',
      ac2: 'ac2',
      pos: 'vpos',
      neg: '0',
    }));

    // 10V peak 100Hz AC (T=10ms; positive peak at 2.5ms, negative peak at 7.5ms)
    const netlist = [
      'Bridge Rectifier Test',
      'Vac ac1 ac2 SINE(0 10 100)',
      'Rload vpos 0 1k',
      cards,
      '.tran 0.1m 10m',
      '.end',
    ].join('\n');

    const { t, v } = await runRawSpice(netlist);
    const vpos = v('v(vpos)');

    // Positive half-cycle peak (~10 - 2*0.7 = ~8.6V)
    const peak1 = sampleAt(t, vpos, 0.0025);
    expect(peak1).toBeGreaterThan(8.0);
    expect(peak1).toBeLessThan(9.0);

    // Negative half-cycle peak also rectified positive (~8.6V)
    const peak2 = sampleAt(t, vpos, 0.0075);
    expect(peak2).toBeGreaterThan(8.0);
    expect(peak2).toBeLessThan(9.0);

    // Output never goes negative
    expect(Math.min(...vpos)).toBeGreaterThan(-0.05);
  });
});

describe('SCR & TRIAC SPICE models', () => {
  it('SCR latches after a brief gate pulse and commutates off at zero-crossing', async () => {
    const node: Node = {
      id: 'scr1',
      type: 'scr',
      position: { x: 0, y: 0 },
      data: { vGateTrigger: 0.8, iHoldMa: 10, rOn: 0.2 },
    };
    const cards = scr.emit(node, makeCtx({
      anode: 'va',
      cathode: '0',
      gate: 'vg',
    }));

    // 100Hz 12V AC (T=10ms). First positive half-cycle: 0..5ms; second: 10..15ms.
    // Brief gate pulse at t=1.5ms..2.0ms ONLY.
    const netlist = [
      'SCR Test',
      'Vac vs 0 SINE(0 12 100)',
      'Rload vs va 100',
      'Vgate vg 0 PULSE(0 3 1.5m 10u 10u 0.5m 1)',
      cards,
      '.tran 0.05m 14m',
      '.end',
    ].join('\n');

    const { t, v } = await runRawSpice(netlist);
    const va = v('v(va)');
    const vs = v('v(vs)');

    // Before gate trigger (t=1.0ms): SCR is OFF -> V(va) ≈ V(vs) (> 5V)
    expect(sampleAt(t, va, 0.001)).toBeGreaterThan(5.0);

    // After gate pulse has ended (t=3.0ms, gate=0V): SCR remains LATCHED ON -> V(va) < 1.5V while V(vs) > 10V
    expect(sampleAt(t, vs, 0.003)).toBeGreaterThan(10.0);
    expect(sampleAt(t, va, 0.003)).toBeLessThan(1.5);

    // Next positive half-cycle without gate trigger (t=12.5ms): SCR turned off at zero-crossing -> V(va) ≈ V(vs) (> 10V)
    expect(sampleAt(t, va, 0.0125)).toBeGreaterThan(10.0);
  });

  it('TRIAC latches in both positive and negative AC half-cycles and turns off at zero-crossings', async () => {
    const node: Node = {
      id: 'tr1',
      type: 'triac',
      position: { x: 0, y: 0 },
      data: { vGateTrigger: 0.8, iHoldMa: 10, rOn: 0.2 },
    };
    const cards = triac.emit(node, makeCtx({
      mt1: '0',
      mt2: 'vmt2',
      gate: 'vg',
    }));

    // 100Hz 12V AC (T=10ms). Gate pulses at t=1.5ms (pos half) and t=6.5ms (neg half),
    // each 0.5ms wide, then no pulse in 2nd cycle (10..15ms).
    const netlist = [
      'TRIAC Test',
      'Vac vs 0 SINE(0 12 100)',
      'Rload vs vmt2 100',
      'Vgate vg 0 PWL(0 0 1.49m 0 1.5m 3 2.0m 3 2.01m 0 6.49m 0 6.5m 3 7.0m 3 7.01m 0 15m 0)',
      cards,
      '.tran 0.05m 14m',
      '.end',
    ].join('\n');

    const { t, v } = await runRawSpice(netlist);
    const vmt2 = v('v(vmt2)');

    // Positive half-cycle after gate pulse ended (t=3.0ms): latched ON (|Vmt2| < 2V)
    expect(Math.abs(sampleAt(t, vmt2, 0.003))).toBeLessThan(2.0);

    // Negative half-cycle after gate pulse ended (t=8.0ms): latched ON (|Vmt2| < 2V)
    expect(Math.abs(sampleAt(t, vmt2, 0.008))).toBeLessThan(2.0);

    // Second positive half-cycle with no gate pulse (t=12.5ms): OFF (Vmt2 > 10V)
    expect(sampleAt(t, vmt2, 0.0125)).toBeGreaterThan(10.0);
  });
});

describe('TVS Diode SPICE model', () => {
  it('unidirectional TVS clamps reverse surges at vClamp and forward-conducts near 0.7V', async () => {
    const node: Node = {
      id: 'tvs1',
      type: 'tvs',
      position: { x: 0, y: 0 },
      data: { vClamp: 5.6, bidirectional: false },
    };
    const cards = tvs.emit(node, makeCtx({ anode: '0', cathode: 'vnode' }));

    const netlist = [
      'TVS Uni Test',
      'Vsurge vs 0 PWL(0 0 1m 20 3m 20 4m -20 6m -20)',
      'Rs vs vnode 100',
      cards,
      '.tran 0.1m 6m',
      '.end',
    ].join('\n');

    const { t, v } = await runRawSpice(netlist);
    const vnode = v('v(vnode)');

    // +20V surge clamped near +5.6V
    const vPos = sampleAt(t, vnode, 0.002);
    expect(vPos).toBeGreaterThan(5.3);
    expect(vPos).toBeLessThan(6.2);

    // -20V surge forward-clamped near -0.7V
    const vNeg = sampleAt(t, vnode, 0.005);
    expect(vNeg).toBeGreaterThan(-1.1);
    expect(vNeg).toBeLessThan(-0.5);
  });

  it('bidirectional TVS clamps both +20V and -20V surges symmetrically near ±vClamp', async () => {
    const node: Node = {
      id: 'tvs2',
      type: 'tvs',
      position: { x: 0, y: 0 },
      data: { vClamp: 5.6, bidirectional: true },
    };
    const cards = tvs.emit(node, makeCtx({ anode: '0', cathode: 'vnode' }));

    const netlist = [
      'TVS Bi Test',
      'Vsurge vs 0 PWL(0 0 1m 20 3m 20 4m -20 6m -20)',
      'Rs vs vnode 100',
      cards,
      '.tran 0.1m 6m',
      '.end',
    ].join('\n');

    const { t, v } = await runRawSpice(netlist);
    const vnode = v('v(vnode)');

    const vPos = sampleAt(t, vnode, 0.002);
    expect(vPos).toBeGreaterThan(5.3);
    expect(vPos).toBeLessThan(6.2);

    const vNeg = sampleAt(t, vnode, 0.005);
    expect(vNeg).toBeLessThan(-5.3);
    expect(vNeg).toBeGreaterThan(-6.2);
  });
});

describe('Switch upgrades (SPST, SPDT, Momentary)', () => {
  it('preserves SPST backward compatibility', () => {
    const nodes: Node[] = [
      { id: 'sw1', type: 'switch', position: { x: 0, y: 0 }, data: { isOpen: false } },
    ];
    const { netlist } = generateSpiceNetlist(nodes, []);
    expect(netlist).toContain('R_sw1 ');
    expect(netlist).toContain(' 0.01\n');
    expect(netlist).not.toContain('R_sw1_nc');
  });

  it('emits complementary NO and NC paths for SPDT switch', () => {
    const baseNodes = (isOpen: boolean): Node[] => [
      { id: 'v1', type: 'voltage', position: { x: 0, y: 0 }, data: { voltage: 5 } },
      { id: 'sw1', type: 'switch', position: { x: 100, y: 0 }, data: { switchType: 'spdt', isOpen } },
      { id: 'rno', type: 'resistor', position: { x: 200, y: 0 }, data: { label: '1k' } },
      { id: 'rnc', type: 'resistor', position: { x: 200, y: 100 }, data: { label: '1k' } },
      { id: 'g1', type: 'ground', position: { x: 300, y: 0 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'v1', sourceHandle: 'pos', target: 'sw1', targetHandle: 'in' },
      { id: 'e2', source: 'sw1', sourceHandle: 'out', target: 'rno', targetHandle: 'in' },
      { id: 'e3', source: 'sw1', sourceHandle: 'nc', target: 'rnc', targetHandle: 'in' },
      { id: 'e4', source: 'rno', sourceHandle: 'out', target: 'g1', targetHandle: 'in' },
      { id: 'e5', source: 'rnc', sourceHandle: 'out', target: 'g1', targetHandle: 'in' },
      { id: 'e6', source: 'v1', sourceHandle: 'neg', target: 'g1', targetHandle: 'in' },
    ];

    const openNet = generateSpiceNetlist(baseNodes(true), edges).netlist;
    expect(openNet).toMatch(/R_sw1_no .* 1e12/);
    expect(openNet).toMatch(/R_sw1_nc .* 0\.01/);

    const closedNet = generateSpiceNetlist(baseNodes(false), edges).netlist;
    expect(closedNet).toMatch(/R_sw1_no .* 0\.01/);
    expect(closedNet).toMatch(/R_sw1_nc .* 1e12/);
  });

  it('supports momentary pushbutton mode with in/out terminals', () => {
    const nodes: Node[] = [
      { id: 'pb1', type: 'switch', position: { x: 0, y: 0 }, data: { switchType: 'momentary', isOpen: true } },
    ];
    const { netlist } = generateSpiceNetlist(nodes, []);
    expect(netlist).toContain('R_pb1 ');
    expect(netlist).toContain(' 1e12\n');
  });
});

describe('SignalGenerator upgrades (triangle, sawtooth, pulse)', () => {
  function genNetlist(data: Record<string, unknown>) {
    const nodes: Node[] = [
      { id: 'sg1', type: 'signalgen', position: { x: 0, y: 0 }, data },
      { id: 'r1', type: 'resistor', position: { x: 100, y: 0 }, data: { label: '1k' } },
      { id: 'g1', type: 'ground', position: { x: 200, y: 0 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'sg1', sourceHandle: 'out', target: 'r1', targetHandle: 'in' },
      { id: 'e2', source: 'r1', sourceHandle: 'out', target: 'g1', targetHandle: 'in' },
      { id: 'e3', source: 'sg1', sourceHandle: 'gnd', target: 'g1', targetHandle: 'in' },
    ];
    return generateSpiceNetlist(nodes, edges, { simLength: 0.02 });
  }

  it('emits and simulates a symmetric triangle wave', async () => {
    const { netlist, portToNet } = genNetlist({ waveform: 'triangle', frequency: 100, amplitude: 5 });
    const line = netlist.split('\n').find(l => l.startsWith('V_sg1')) ?? '';
    expect(line).toContain('PULSE(-5 5 ');
    expect(line).toContain(' 0.01)');

    const { t, v } = await runRawSpice(netlist);
    const outNet = portToNet['sg1-out'] ?? portToNet['sg1:out'] ?? 'n1';
    const vout = v(`v(${outNet})`);
    // At t=0: -5V, at t=5ms (T/2): +5V, at t=10ms (T): -5V
    expect(sampleAt(t, vout, 0.005)).toBeGreaterThan(4.5);
    expect(sampleAt(t, vout, 0.01)).toBeLessThan(-4.5);
  });

  it('emits and simulates a sawtooth wave with fast reset', async () => {
    const { netlist, portToNet } = genNetlist({ waveform: 'sawtooth', frequency: 100, amplitude: 5 });
    const line = netlist.split('\n').find(l => l.startsWith('V_sg1')) ?? '';
    expect(line).toContain('PULSE(-5 5 ');
    expect(line).toContain(' 0.01)');

    const { t, v } = await runRawSpice(netlist);
    const outNet = portToNet['sg1-out'] ?? portToNet['sg1:out'] ?? 'n1';
    const vout = v(`v(${outNet})`);
    // Mid-ramp (t=5ms) near 0V, near top of ramp (t=9.5ms) > +4V
    const mid = sampleAt(t, vout, 0.005);
    expect(mid).toBeGreaterThan(-0.8);
    expect(mid).toBeLessThan(0.8);
    expect(sampleAt(t, vout, 0.0095)).toBeGreaterThan(4.0);
  });

  it('emits a pulse wave respecting dutyCycle', () => {
    const { netlist } = genNetlist({ waveform: 'pulse', frequency: 100, amplitude: 5, dutyCycle: 20 });
    const line = netlist.split('\n').find(l => l.startsWith('V_sg1')) ?? '';
    expect(line).toContain('PULSE(0 5 ');
    expect(line).toContain('0.002 0.01');
  });
});

describe('Power diode models (1N4007 & 1N5819)', () => {
  it('registers 1n4007 and 1n5819 in DIODE_MODELS', () => {
    const ids = DIODE_MODELS.map(m => m.id);
    expect(ids).toContain('1n4007');
    expect(ids).toContain('1n5819');

    const d4007 = getDiodeModel('1N4007');
    expect(d4007).toBeDefined();
    expect(d4007!.vDrop).toBeCloseTo(0.75, 2);

    const d5819 = getDiodeModel('1N5819');
    expect(d5819).toBeDefined();
    expect(d5819!.vDrop).toBeCloseTo(0.35, 2);
  });

  it('resolves parameters and emits SPICE models for 1n4007 and 1n5819', () => {
    const p4007 = resolveDiodeParams({ model: '1n4007' });
    expect(p4007.modelId).toBe('1n4007');
    expect(p4007.rs).toBeCloseTo(0.034, 4);

    const p5819 = resolveDiodeParams({ model: '1n5819' });
    expect(p5819.modelId).toBe('1n5819');
    expect(p5819.rs).toBeCloseTo(0.045, 4);

    const nodes: Node[] = [
      { id: 'd1', type: 'diode', position: { x: 0, y: 0 }, data: { model: '1n4007' } },
      { id: 'd2', type: 'diode', position: { x: 100, y: 0 }, data: { model: '1n5819' } },
    ];
    const { netlist } = generateSpiceNetlist(nodes, []);
    expect(netlist).toContain('.model DIODE_MODEL_d1 D(IS=7.02e-9 RS=0.034 N=1.8 CJO=10p TT=5u)');
    expect(netlist).toContain('.model DIODE_MODEL_d2 D(IS=0.0000319 RS=0.045 N=1.1 CJO=110p TT=10n)');
  });
});
