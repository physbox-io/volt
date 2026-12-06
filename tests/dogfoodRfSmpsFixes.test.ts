import { describe, it, expect } from 'vitest';
import { sanitizeSpiceValue } from '../src/utils/netlist/values';
import { generateSpiceNetlist } from '../src/utils/spice';
import { estimateDiodeCurrent, estimateZenerCurrent } from '../src/utils/deviceModels';
import { resolveFootprint } from '../src/utils/pcbFootprints';
import { resolveHandleToPin } from '../src/utils/pcbNets';
import type { Node, Edge } from '@xyflow/react';

describe('dogfood session 4 fixes (RF, SMPS, digital, PCB)', () => {
  describe('sanitizeSpiceValue — trailing descriptive words', () => {
    it('drops unrecognized descriptive words instead of gluing them as SPICE SI prefixes', () => {
      expect(sanitizeSpiceValue('50 Ant')).toBe('50');
      expect(sanitizeSpiceValue('50 Main')).toBe('50');
      expect(sanitizeSpiceValue('100 Mic')).toBe('100');
      expect(sanitizeSpiceValue('10 Pullup')).toBe('10');
      expect(sanitizeSpiceValue('4.7 Load')).toBe('4.7');
    });

    it('preserves valid SI prefixes and units, including before descriptive words', () => {
      expect(sanitizeSpiceValue('1k Load')).toBe('1k');
      expect(sanitizeSpiceValue('10 kΩ')).toBe('10k');
      expect(sanitizeSpiceValue('10µF')).toBe('10uF');
      expect(sanitizeSpiceValue('10μF')).toBe('10uF');
      expect(sanitizeSpiceValue('1F')).toBe('1');
      expect(sanitizeSpiceValue('1M')).toBe('1meg');
      expect(sanitizeSpiceValue('4.7mH')).toBe('4.7mH');
      expect(sanitizeSpiceValue('100pF')).toBe('100pF');
      expect(sanitizeSpiceValue('5V')).toBe('5V');
    });
  });

  describe('signalgen — DC offset and pulse waveform', () => {
    const mkSigCircuit = (data: Record<string, unknown>) => {
      const nodes: Node[] = [
        { id: 'sg1', type: 'signalgen', position: { x: 0, y: 0 }, data },
        { id: 'r1', type: 'resistor', position: { x: 100, y: 0 }, data: { label: '1k' } },
        { id: 'g1', type: 'ground', position: { x: 0, y: 100 }, data: {} },
      ];
      const edges: Edge[] = [
        { id: 'e1', source: 'sg1', sourceHandle: 'out', target: 'r1', targetHandle: 'in' },
        { id: 'e2', source: 'r1', sourceHandle: 'out', target: 'g1', targetHandle: 'in' },
        { id: 'e3', source: 'sg1', sourceHandle: 'gnd', target: 'g1', targetHandle: 'in' },
      ];
      return generateSpiceNetlist(nodes, edges).netlist;
    };

    it('emits DC offset in SINE() when offset is set', () => {
      const net = mkSigCircuit({ waveform: 'sine', frequency: 400, amplitude: 1, offset: 3 });
      expect(net).toContain('SINE(3 1 400)');
    });

    it('emits DC offset and supports waveform="pulse" in PULSE()', () => {
      const net = mkSigCircuit({ waveform: 'pulse', frequency: 1000, amplitude: 2, offset: 1, dutyCycle: 25 });
      expect(net).toMatch(/PULSE\(1 3 0 /);
    });

    it('preserves zero-offset SINE(0 ...) and PULSE(0 ...)', () => {
      expect(mkSigCircuit({ waveform: 'sine', frequency: 100, amplitude: 5 })).toContain('SINE(0 5 100)');
      expect(mkSigCircuit({ waveform: 'square', frequency: 100, amplitude: 5, dutyCycle: 50 })).toMatch(/PULSE\(0 5 0 /);
    });
  });

  describe('Shockley diode & Zener current estimation', () => {
    it('matches SPICE Shockley+Rs diode current for a 0.3V Schottky carrying ~200mA', () => {
      // At Vf = 0.3V (N = 0.3/0.7), IS=1e-14, RS=0.1, dv = 0.360V => ~202mA
      const iFwd = estimateDiodeCurrent(0.360, 0.3);
      expect(iFwd).toBeGreaterThan(0.19);
      expect(iFwd).toBeLessThan(0.22);
      expect(estimateDiodeCurrent(-5, 0.3)).toBeLessThan(1e-12);
    });

    it('matches SPICE Zener breakdown current for 5.6V Zener', () => {
      // IBV=1e-3, VT=0.0258649 => at -dv = 5.6478V, Iz ≈ 6.35mA
      const iZ = estimateZenerCurrent(-5.6478, 5.6);
      expect(iZ).toBeGreaterThan(0.006);
      expect(iZ).toBeLessThan(0.0068);
      expect(estimateZenerCurrent(-2.0, 5.6)).toBeLessThan(1e-9);
    });
  });

  describe('TO-92 / SOT-23 MOSFET PCB pinout mapping', () => {
    it('maps 2N7000 TO-92 as 1=S, 2=G, 3=D', () => {
      const data = { model: '2n7000' };
      const fp = resolveFootprint(undefined, 'nmos', 3, data);
      expect(fp.packageId).toBe('TO-92');
      expect(resolveHandleToPin('nmos', 's', fp, data)?.pinNumber).toBe('1');
      expect(resolveHandleToPin('nmos', 'g', fp, data)?.pinNumber).toBe('2');
      expect(resolveHandleToPin('nmos', 'd', fp, data)?.pinNumber).toBe('3');
    });

    it('maps BS170 TO-92 as 1=D, 2=G, 3=S', () => {
      const data = { model: 'bs170' };
      const fp = resolveFootprint(undefined, 'nmos', 3, data);
      expect(fp.packageId).toBe('TO-92');
      expect(resolveHandleToPin('nmos', 'd', fp, data)?.pinNumber).toBe('1');
      expect(resolveHandleToPin('nmos', 'g', fp, data)?.pinNumber).toBe('2');
      expect(resolveHandleToPin('nmos', 's', fp, data)?.pinNumber).toBe('3');
    });

    it('keeps TO-220 power MOSFETs as 1=G, 2=D, 3=S', () => {
      const data = { model: 'irf540n' };
      const fp = resolveFootprint(undefined, 'nmos', 3, data);
      expect(fp.packageId).toBe('TO-220');
      expect(resolveHandleToPin('nmos', 'g', fp, data)?.pinNumber).toBe('1');
      expect(resolveHandleToPin('nmos', 'd', fp, data)?.pinNumber).toBe('2');
      expect(resolveHandleToPin('nmos', 's', fp, data)?.pinNumber).toBe('3');
    });
  });

  describe('transient TMAX scaling for short RF windows', () => {
    const nodes: Node[] = [
      { id: 'v1', type: 'voltage', position: { x: 0, y: 0 }, data: { label: '9V' } },
      { id: 'r1', type: 'resistor', position: { x: 100, y: 0 }, data: { label: '1k' } },
      { id: 'g1', type: 'ground', position: { x: 0, y: 100 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'v1', sourceHandle: 'pos', target: 'r1', targetHandle: 'in' },
      { id: 'e2', source: 'r1', sourceHandle: 'out', target: 'g1', targetHandle: 'in' },
      { id: 'e3', source: 'v1', sourceHandle: 'neg', target: 'g1', targetHandle: 'in' },
    ];

    it('scales high-resolution TMAX down for sub-50ms windows while keeping 0.1m at >= 50ms', () => {
      const shortHigh = generateSpiceNetlist(nodes, edges, { simLength: 0.001, simResolution: 'high' }).netlist;
      expect(shortHigh).toContain('.tran 1m 0.001s 0 2u');
      const normalHigh = generateSpiceNetlist(nodes, edges, { simLength: 0.05, simResolution: 'high' }).netlist;
      expect(normalHigh).toContain('.tran 1m 0.05s 0 0.1m');
    });

    it('caps normal-resolution TMAX for short sub-10ms pure-DC windows', () => {
      const shortNormal = generateSpiceNetlist(nodes, edges, { simLength: 0.001, simResolution: 'normal' }).netlist;
      expect(shortNormal).toContain('.tran 1m 0.001s 0 5u');
    });
  });
});
