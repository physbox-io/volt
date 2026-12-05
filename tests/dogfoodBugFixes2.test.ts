import { describe, it, expect } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import { resolveFootprint } from '../src/utils/pcbFootprints';
import { resolveHandleToPin } from '../src/utils/pcbNets';
import { generateSpiceNetlist } from '../src/utils/spice';
import { detectPeriod } from '../src/utils/periodDetect';
import { pinLabel } from '../src/utils/erc';
import { buildProbePoints } from '../src/utils/probePoints';
import { pickUniformTimeIndices } from '../src/hooks/useMCPBridge';
import { generatePcbLayout, DEFAULT_PCB_OPTIONS } from '../src/utils/pcbExporter';

describe('Dogfooding Session 2 — Regression Tests', () => {
  it('maps dual op-amp models (tl072, lm358, mcp6002) to DIP-8 dual pinout (1=out, 8=vcc) and lm741 to single pinout (6=out, 7=vcc)', () => {
    const fp = resolveFootprint(undefined, 'opamp');
    for (const model of ['tl072', 'lm358', 'mcp6002']) {
      const data = { model };
      expect(resolveHandleToPin('opamp', 'out', fp, data)?.pinNumber).toBe('1');
      expect(resolveHandleToPin('opamp', 'in_inv', fp, data)?.pinNumber).toBe('2');
      expect(resolveHandleToPin('opamp', 'in_non', fp, data)?.pinNumber).toBe('3');
      expect(resolveHandleToPin('opamp', 'vee', fp, data)?.pinNumber).toBe('4');
      expect(resolveHandleToPin('opamp', 'vcc', fp, data)?.pinNumber).toBe('8');
    }

    // Single op-amp (LM741) keeps classic 6=out, 7=vcc pinout
    const lm741 = { model: 'lm741' };
    expect(resolveHandleToPin('opamp', 'out', fp, lm741)?.pinNumber).toBe('6');
    expect(resolveHandleToPin('opamp', 'vcc', fp, lm741)?.pinNumber).toBe('7');
    expect(resolveHandleToPin('opamp', 'vee', fp, lm741)?.pinNumber).toBe('4');
  });

  it('gives sevenseg a standard 0.6" DIP-10-W footprint and 5161AS pinout', () => {
    const fp = resolveFootprint(undefined, 'sevenseg');
    expect(fp.pads.length).toBe(10);
    // Verify 0.6" (15.24 mm) row spacing between pin 1 and pin 10
    const p1 = fp.pads.find(p => String(p.pinNumber) === '1')!;
    const p10 = fp.pads.find(p => String(p.pinNumber) === '10')!;
    expect(Math.abs(p10.x - p1.x)).toBeCloseTo(15.24, 1);

    expect(resolveHandleToPin('sevenseg', 'e', fp)?.pinNumber).toBe('1');
    expect(resolveHandleToPin('sevenseg', 'd', fp)?.pinNumber).toBe('2');
    expect(resolveHandleToPin('sevenseg', 'common', fp)?.pinNumber).toBe('3');
    expect(resolveHandleToPin('sevenseg', 'c', fp)?.pinNumber).toBe('4');
    expect(resolveHandleToPin('sevenseg', 'b', fp)?.pinNumber).toBe('6');
    expect(resolveHandleToPin('sevenseg', 'a', fp)?.pinNumber).toBe('7');
    expect(resolveHandleToPin('sevenseg', 'f', fp)?.pinNumber).toBe('9');
    expect(resolveHandleToPin('sevenseg', 'g', fp)?.pinNumber).toBe('10');
  });

  it('emits regenerative static latch hold resistors in the DFF SPICE subcircuit', () => {
    const nodes: Node[] = [
      { id: 'dff1', type: 'dff', position: { x: 0, y: 0 }, data: { label: 'DFF' } },
      { id: 'g1', type: 'ground', position: { x: 0, y: 100 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'dff1', sourceHandle: 'd', target: 'g1', targetHandle: 'in' },
    ];
    const { netlist } = generateSpiceNetlist(nodes, edges);
    expect(netlist).toContain('R_HOLD_M state_m_buf state_m 100k');
    expect(netlist).toContain('R_HOLD_S q_int state_s 100k');
  });

  it('respects data.zenerVoltage when emitting zener diode SPICE models', () => {
    const nodes: Node[] = [
      { id: 'dz1', type: 'zener', position: { x: 0, y: 0 }, data: { label: 'OVP Zener', zenerVoltage: 6.8 } },
      { id: 'g1', type: 'ground', position: { x: 0, y: 100 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'dz1', sourceHandle: 'anode', target: 'g1', targetHandle: 'in' },
    ];
    const { netlist } = generateSpiceNetlist(nodes, edges);
    expect(netlist).toContain('BV=6.8');
  });

  it('detectPeriod accurately measures a 1 kHz sine wave inside a 1000 ms capture without aliasing', () => {
    // 1000 ms capture at 20 samples/ms (20 kHz sample rate) -> 20,000 points
    const pts: { t: number; v: number }[] = [];
    for (let i = 0; i <= 20000; i++) {
      const t = i * 0.05; // ms
      pts.push({ t, v: Math.sin(2 * Math.PI * 1.0 * t) }); // 1 cycle/ms = 1 kHz
    }
    const est = detectPeriod(pts);
    expect(est).not.toBeNull();
    expect(est!.freqHz).toBeGreaterThan(990);
    expect(est!.freqHz).toBeLessThan(1010);
    expect(est!.periodMs).toBeCloseTo(1.0, 1);
  });

  it('pickUniformTimeIndices spreads samples uniformly in time on adaptive SPICE timesteps', () => {
    // 1000 samples clustered near t=100ms, plus sparse samples 0..1000ms
    const ts: number[] = [];
    for (let t = 0; t < 100; t += 10) ts.push(t);
    for (let i = 0; i < 1000; i++) ts.push(100 + i * 0.001);
    for (let t = 110; t <= 1000; t += 10) ts.push(t);

    const indices = pickUniformTimeIndices(ts, 11)!;
    expect(indices).not.toBeNull();
    expect(indices.length).toBe(11);
    const sampledTimes = indices.map(i => ts[i]);
    // Expect approximately [0, 100, 200, 300, ..., 1000]
    expect(sampledTimes[0]).toBe(0);
    expect(sampledTimes[5]).toBeCloseTo(500, 0);
    expect(sampledTimes[10]).toBe(1000);
  });

  it('labels dff.d as D input (not drain) and sevenseg segments cleanly in pinLabel & probePoints', () => {
    expect(pinLabel('dff', 'd')).toBe('D input');
    expect(pinLabel('dff', 'q')).toBe('Q output');
    expect(pinLabel('sevenseg', 'b')).toBe('segment b');
    expect(pinLabel('sevenseg', 'd')).toBe('segment d');
    expect(pinLabel('nmos', 'd')).toBe('drain');

    const points = buildProbePoints(
      [
        { nodeId: 'dff0', nodeType: 'dff', handleId: 'd', net: 'N6', connected: true },
        { nodeId: 'dff0', nodeType: 'dff', handleId: 'qbar', net: 'N6', connected: true },
      ],
      id => (id === 'dff0' ? 'U1' : id),
    );
    expect(points).toHaveLength(1);
    expect(points[0].label).toBe('U1 Q̅ output');
  });

  it('warns on DIP-14 logic ICs with unconnected power/ground pins in PCB layout', () => {
    const nodes: Node[] = [
      { id: 'g1', type: 'and', position: { x: 100, y: 100 }, data: { label: 'AND' } },
      { id: 'r1', type: 'resistor', position: { x: 250, y: 100 }, data: { label: '1k' } },
      { id: 'gnd', type: 'ground', position: { x: 350, y: 100 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'g1', sourceHandle: 'out', target: 'r1', targetHandle: 'in' },
      { id: 'e2', source: 'r1', sourceHandle: 'out', target: 'gnd', targetHandle: 'in' },
    ];
    const layout = generatePcbLayout(nodes, edges, DEFAULT_PCB_OPTIONS);
    expect(layout.warnings.some(w => w.includes('DIP-14') && w.includes('pin 14 VCC'))).toBe(true);
  });
});
