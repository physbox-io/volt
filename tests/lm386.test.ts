import { describe, it, expect, beforeAll } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { Simulation } from 'eecircuit-engine';
import { generateSpiceNetlist, type SpiceAnalysis } from '../src/utils/spice';
import { findNetGraph } from '../src/utils/netlistResult';
import { cleanSpiceMessages, EXPECTED_PLOT, plotNameOf } from '../src/utils/simDiagnostics';
import { runErc } from '../src/utils/erc';
import { buildBodeTrace, cornerFrequencyHz, readOperatingPoint } from '../src/utils/analysisResults';
import { parsePackageId } from '../src/utils/pcbFootprints';
import { resolveHandleToPin } from '../src/utils/pcbNets';
import type { SpiceComplexResult, SpiceResult } from '../src/types/simulation';

/** The LM386 against the figures and application circuits in its datasheet. */

type Extra = { nodes?: Node[]; edges?: Edge[] };

const node = (id: string, type: string, data: Record<string, unknown> = {}): Node =>
  ({ id, type, position: { x: 0, y: 0 }, data });
let edgeId = 0;
const wire = (a: string, ah: string, b: string, bh: string): Edge =>
  ({ id: `w${edgeId++}`, source: a, sourceHandle: ah, target: b, targetHandle: bh });

/** Datasheet circuit: signal into pin 3, 220uF to an 8 ohm load. */
function circuit(vs: number, amplitude: number, extra: Extra = {}, load = 8) {
  const nodes = [
    node('vs', 'voltage', { voltage: vs }),
    node('g', 'ground'),
    node('sg', 'signalgen', { waveform: 'sine', frequency: 1000, amplitude }),
    node('amp', 'lm386'),
    node('co', 'capacitor', { capacitance: '220u' }),
    node('rl', 'resistor', { resistance: load }),
    ...(extra.nodes ?? []),
  ];
  const edges = [
    wire('vs', 'pos', 'amp', '6'), wire('vs', 'neg', 'g', 'in'),
    wire('amp', '4', 'g', 'in'), wire('amp', '2', 'g', 'in'),
    wire('sg', 'out', 'amp', '3'), wire('sg', 'gnd', 'g', 'in'),
    wire('amp', '5', 'co', 'in'), wire('co', 'out', 'rl', 'in'), wire('rl', 'out', 'g', 'in'),
    ...(extra.edges ?? []),
  ];
  return { nodes, edges };
}

const gainCap: Extra = {
  nodes: [node('cg', 'capacitor', { capacitance: '10u' })],
  edges: [wire('amp', '1', 'cg', 'in'), wire('cg', 'out', 'amp', '8')],
};

describe('lm386', () => {
  let engine: Simulation;
  beforeAll(async () => {
    engine = new Simulation();
    await engine.start();
  }, 60_000);

  async function run(c: ReturnType<typeof circuit>, analysis?: SpiceAnalysis, simLength = 0.006) {
    const built = generateSpiceNetlist(structuredClone(c.nodes), c.edges, analysis ? { analysis } : { simLength });
    engine.setNetList(built.netlist);
    const result = (await engine.runSim()) as SpiceResult;
    return { result, net: built.portToNet, plot: plotNameOf(result.header), messages: cleanSpiceMessages(engine.getError()) };
  }

  /** Settled samples: the last two 1kHz cycles. */
  async function settled(c: ReturnType<typeof circuit>, port: string) {
    const r = await run(c);
    expect(r.plot).toBe(EXPECTED_PLOT.tran);
    expect(r.messages).toEqual([]);
    const g = findNetGraph(r.result, r.net[port])!;
    const v = g.voltage_levels.filter((_, i) => g.timestamps_ms[i] >= 4);
    const max = Math.max(...v), min = Math.min(...v);
    return { max, min, pp: max - min, mid: (max + min) / 2 };
  }

  it('idles at half the supply with a gain of 20', async () => {
    const out = await settled(circuit(9, 0.05), 'amp-5');
    expect(out.pp / 0.1).toBeGreaterThan(19);
    expect(out.pp / 0.1).toBeLessThan(21);
    expect(Math.abs(out.mid - 4.5)).toBeLessThan(0.5);
  }, 60_000);

  it('makes 200 with 10uF from pin 1 to pin 8', async () => {
    const out = await settled(circuit(9, 0.005, gainCap), 'amp-5');
    expect(out.pp / 0.01).toBeGreaterThan(180);
    expect(out.pp / 0.01).toBeLessThan(210);
  }, 60_000);

  it('inverts from pin 2', async () => {
    const c = circuit(9, 0.05);
    c.edges = c.edges.map(e =>
      e.source === 'sg' && e.sourceHandle === 'out' ? { ...e, targetHandle: '2' }
        : e.source === 'amp' && e.sourceHandle === '2' ? { ...e, sourceHandle: '3' } : e);
    const r = await run(c);
    const at = (port: string) => {
      const g = findNetGraph(r.result, r.net[port])!;
      return g.voltage_levels[g.timestamps_ms.findIndex(t => t >= 4.25)];
    };
    expect(at('sg-out')).toBeGreaterThan(0.045);
    expect(at('amp-5')).toBeLessThan(4);
  }, 60_000);

  it('clips inside the rails, recovering cleanly, at about the rated power', async () => {
    const out = await settled(circuit(9, 0.4), 'rl-in');
    expect(out.max).toBeLessThan(4);
    // 700mW at 10% THD is a clipped wave peaking near 3V.
    expect(out.pp / 2).toBeGreaterThan(2.6);
    expect(out.pp / 2).toBeLessThan(3.4);
  }, 60_000);

  it('rolls off near 300kHz', async () => {
    const c = circuit(9, 0.05);
    const r = await run(c, { kind: 'ac', sourceNodeId: 'sg', fStart: 1e3, fStop: 3e6, pointsPerDecade: 20 });
    expect(r.messages).toEqual([]);
    const trace = buildBodeTrace(r.result as unknown as SpiceComplexResult, r.net['amp-5'])!;
    expect(Math.max(...trace.magDb)).toBeCloseTo(26, 0);
    const corner = cornerFrequencyHz(trace)!;
    expect(corner).toBeGreaterThan(240e3);
    expect(corner).toBeLessThan(360e3);
  }, 60_000);

  it('draws about 4mA at idle', async () => {
    // 100 ohm in the supply lead reads the current as a voltage.
    const c = circuit(6, 0, { nodes: [node('rs', 'resistor', { resistance: 100 })], edges: [wire('rs', 'out', 'amp', '6')] });
    c.edges = c.edges.map(e => (e.source === 'vs' && e.sourceHandle === 'pos' ? { ...e, target: 'rs', targetHandle: 'in' } : e));
    const op = await run(c, { kind: 'op' });
    const v = readOperatingPoint(op.result);
    const key = Object.keys(v).find(k => k.toLowerCase() === op.net['amp-6'].toLowerCase())!;
    const mA = ((6 - v[key]) / 100) * 1000;
    expect(mA).toBeGreaterThan(3.5);
    expect(mA).toBeLessThan(5);
  }, 60_000);

  it('makes no sound without a supply', async () => {
    const off = await settled(circuit(0.01, 0.05), 'rl-in');
    expect(off.pp).toBeLessThan(0.05);
  }, 60_000);

  it('is not nagged about the pins the minimum-parts circuit leaves open', () => {
    const c = circuit(9, 0.05);
    const { pins, portToNet } = generateSpiceNetlist(structuredClone(c.nodes), c.edges, { simLength: 0.001 });
    const ids = runErc({ nodes: c.nodes, pins, portToNet, nameOf: id => id }).map(a => a.id);
    expect(ids.filter(i => i.includes(':amp'))).toEqual([]);
  });

  it('lands on the DIP-8 by pin number', () => {
    const fp = parsePackageId('DIP-8', 8)!;
    for (const pin of ['1', '2', '3', '4', '5', '6', '7', '8']) {
      expect(String(resolveHandleToPin('lm386', pin, fp)!.pinNumber)).toBe(pin);
    }
  });
});
