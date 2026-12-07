import { describe, it, expect, beforeAll } from 'vitest';
import { Simulation } from 'eecircuit-engine';
import type { Node } from '@xyflow/react';
import type { SpiceResult } from '../src/types/simulation';
import type { EmitContext, PartEmitter } from '../src/utils/netlist/part';
import { counter } from '../src/utils/netlist/parts/counter';
import { shiftReg } from '../src/utils/netlist/parts/shiftReg';
import { bcdDecoder } from '../src/utils/netlist/parts/bcdDecoder';
import { schmittInv } from '../src/utils/netlist/parts/schmitt';
import { jkff } from '../src/utils/netlist/parts/jkff';
import { clockSource } from '../src/utils/netlist/parts/clockSource';

let engine: Simulation;

beforeAll(async () => {
  engine = new Simulation();
  await engine.start();
});

async function runSpice(netlist: string): Promise<SpiceResult> {
  engine.setNetList(netlist);
  const result = (await engine.runSim()) as SpiceResult;
  const errors = engine.getError().filter(e => /unknown model|unable to find|MIF-ERROR|error/i.test(e));
  expect(errors, errors.join('\n')).toEqual([]);
  return result;
}

function vector(result: SpiceResult, name: string): number[] {
  const lower = name.toLowerCase();
  const i = result.variableNames.findIndex(v => v.toLowerCase() === lower);
  expect(i, `${name} in ${result.variableNames.join(', ')}`).toBeGreaterThanOrEqual(0);
  return result.data[i].values as number[];
}

function sampleAt(result: SpiceResult, name: string, tMs: number): number {
  const t = vector(result, 'time');
  const v = vector(result, name);
  const s = tMs / 1000;
  const k = t.findIndex(x => x >= s);
  if (k <= 0) return v[k < 0 ? v.length - 1 : 0];
  const f = (s - t[k - 1]) / (t[k] - t[k - 1]);
  return v[k - 1] + f * (v[k] - v[k - 1]);
}

function makeCtx(pinMap: Record<string, string>, time = 0, length = 0.02): EmitContext {
  return {
    net: (handle: string) => pinMap[handle] ?? `nc_${handle}`,
    acDrive: '',
    time,
    length,
    logic: () => null,
    realtime: false,
  };
}

function emitPart(
  emitter: PartEmitter,
  id: string,
  type: string,
  data: Record<string, unknown>,
  pinMap: Record<string, string>,
  time = 0,
): { card: string; lib: string } {
  const node: Node = { id, type, position: { x: 0, y: 0 }, data };
  const card = emitter.emit(node, makeCtx(pinMap, time));
  const lib = emitter.library ? emitter.library([node]) : '';
  return { card, lib };
}

describe('Digital Logic IC SPICE Emitters', () => {
  describe('counter (4-bit Binary / Decade Counter)', () => {
    it('counts 0→1→2→3…15 and rolls over to 0 in binary mode (modulus 16)', async () => {
      const { card, lib } = emitPart(
        counter,
        'cnt-1',
        'counter',
        { modulus: 16, vdd: 5 },
        { clk: 'clk', rst: 'rst', q0: 'q0', q1: 'q1', q2: 'q2', q3: 'q3', rco: 'rco' },
      );

      // Rising edges at 0.5ms, 1.5ms, ..., 16.5ms
      const netlist = `* 4-bit binary counter test
VCLK clk 0 PULSE(0 5 0.5m 1u 1u 0.5m 1m)
VRST rst 0 DC 0
${card}
${lib}
.tran 20u 17.5m
.end
`;
      const r = await runSpice(netlist);

      const readCount = (tMs: number) => {
        let n = 0;
        for (let b = 0; b < 4; b++) {
          const v = sampleAt(r, `v(q${b})`, tMs);
          n += (v > 2.5 ? 1 : 0) << b;
        }
        return n;
      };

      expect(readCount(0.25)).toBe(0);
      for (let k = 1; k <= 15; k++) {
        expect(readCount(k), `after edge ${k}`).toBe(k);
      }
      // RCO should be high at count 15 (t=15ms) and low at count 14 (t=14ms)
      expect(sampleAt(r, 'v(rco)', 14)).toBeLessThan(0.5);
      expect(sampleAt(r, 'v(rco)', 15)).toBeGreaterThan(4.5);
      // Rolls over to 0 on 16th rising edge (15.5ms) -> sampled at 16ms
      expect(readCount(16)).toBe(0);
      expect(sampleAt(r, 'v(rco)', 16)).toBeLessThan(0.5);
      // And continues counting to 1 at 17ms
      expect(readCount(17)).toBe(1);
    });

    it('rolls over at modulus 10 in decade mode and resets asynchronously on rst', async () => {
      const { card, lib } = emitPart(
        counter,
        'cnt-dec',
        'counter',
        { modulus: 10, vdd: 5 },
        { clk: 'clk', rst: 'rst', q0: 'q0', q1: 'q1', q2: 'q2', q3: 'q3', rco: 'rco' },
      );

      // Rising edges at 0.5, 1.5, ..., 13.5ms. Pulse RST high at 12.2ms..12.4ms.
      const netlist = `* Decade counter test
VCLK clk 0 PULSE(0 5 0.5m 1u 1u 0.5m 1m)
VRST rst 0 PWL(0 0 12.2m 0 12.21m 5 12.4m 5 12.41m 0)
${card}
${lib}
.tran 20u 13.5m
.end
`;
      const r = await runSpice(netlist);
      const readCount = (tMs: number) =>
        [0, 1, 2, 3].reduce((acc, b) => acc + ((sampleAt(r, `v(q${b})`, tMs) > 2.5 ? 1 : 0) << b), 0);

      const counts = Array.from({ length: 12 }, (_, i) => readCount(i + 1));
      expect(counts).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2]);
      // RCO high at count 9 (9ms), low at count 0 (10ms)
      expect(sampleAt(r, 'v(rco)', 9)).toBeGreaterThan(4.5);
      expect(sampleAt(r, 'v(rco)', 10)).toBeLessThan(0.5);
      // After async reset at 12.2ms, count at 12.45ms is 0
      expect(readCount(12.45)).toBe(0);
    });
  });

  describe('shift_reg (8-bit SIPO Shift Register)', () => {
    it('shifts serial bits on srclk and latches them to q0..q7 on rclk', async () => {
      const { card, lib } = emitPart(
        shiftReg,
        'sr-1',
        'shift_reg',
        { vdd: 5 },
        {
          ser: 'ser', srclk: 'srclk', rclk: 'rclk', rst: 'rst',
          q0: 'q0', q1: 'q1', q2: 'q2', q3: 'q3',
          q4: 'q4', q5: 'q5', q6: 'q6', q7: 'q7',
        },
      );

      // Shift in 4 bits: at SRCLK rising edges 0.5ms (SER=1), 1.5ms (SER=0), 2.5ms (SER=1), 3.5ms (SER=1)
      // After 4 shifts, shift register holds: s0=1 (newest), s1=1, s2=0, s3=1 (oldest), s4..s7=0
      // RCLK rises at 4.5ms to latch to q0..q7.
      // RST pulses high at 5.5ms to clear.
      const netlist = `* 8-bit shift register test
VSER ser 0 PWL(0 5 1.0m 5 1.01m 0 2.0m 0 2.01m 5 5.0m 5)
VSRCLK srclk 0 PWL(0 0 0.5m 0 0.51m 5 0.8m 5 0.81m 0 1.5m 0 1.51m 5 1.8m 5 1.81m 0 2.5m 0 2.51m 5 2.8m 5 2.81m 0 3.5m 0 3.51m 5 3.8m 5 3.81m 0)
VRCLK rclk 0 PWL(0 0 4.5m 0 4.51m 5 4.8m 5 4.81m 0)
VRST rst 0 PWL(0 0 5.5m 0 5.51m 5 5.7m 5 5.71m 0)
${card}
${lib}
.tran 20u 6m
.end
`;
      const r = await runSpice(netlist);

      // Before RCLK (t=4.2ms), outputs must still be 0
      for (let i = 0; i < 8; i++) {
        expect(sampleAt(r, `v(q${i})`, 4.2), `q${i} before latch`).toBeLessThan(0.5);
      }

      // After RCLK (t=5.0ms), q0=1, q1=1, q2=0, q3=1, q4..q7=0
      const expected = [1, 1, 0, 1, 0, 0, 0, 0];
      for (let i = 0; i < 8; i++) {
        const v = sampleAt(r, `v(q${i})`, 5.0);
        if (expected[i]) {
          expect(v, `q${i} after latch`).toBeGreaterThan(4.5);
        } else {
          expect(v, `q${i} after latch`).toBeLessThan(0.5);
        }
      }

      // After RST (t=5.9ms), all outputs cleared to 0
      for (let i = 0; i < 8; i++) {
        expect(sampleAt(r, `v(q${i})`, 5.9), `q${i} after reset`).toBeLessThan(0.5);
      }
    });
  });

  describe('bcd_decoder (BCD-to-7-Segment Decoder)', () => {
    it('decodes BCD digits 0, 1, 8, and blanks invalid BCD 10 to exact a–g segments', async () => {
      const { card, lib } = emitPart(
        bcdDecoder,
        'bcd-1',
        'bcd_decoder',
        { vdd: 5 },
        {
          b0: 'b0', b1: 'b1', b2: 'b2', b3: 'b3',
          a: 'sa', b: 'sb', c: 'sc', d: 'sd', e: 'se', f: 'sf', g: 'sg',
        },
      );

      // Step through digits:
      // 0..1ms: 0 (0000)
      // 1..2ms: 1 (0001)
      // 2..3ms: 8 (1000)
      // 3..4ms: 10 (1010 - blank)
      const netlist = `* BCD decoder test
VB0 b0 0 PWL(0 0 1.0m 0 1.01m 5 2.0m 5 2.01m 0)
VB1 b1 0 PWL(0 0 3.0m 0 3.01m 5)
VB2 b2 0 DC 0
VB3 b3 0 PWL(0 0 2.0m 0 2.01m 5)
${card}
${lib}
.tran 20u 4m
.end
`;
      const r = await runSpice(netlist);
      const segsAt = (tMs: number) =>
        (['a', 'b', 'c', 'd', 'e', 'f', 'g'] as const).map(s =>
          sampleAt(r, `v(s${s})`, tMs) > 2.5 ? 1 : 0
        );

      // 0 -> a,b,c,d,e,f = 1, g = 0
      expect(segsAt(0.5)).toEqual([1, 1, 1, 1, 1, 1, 0]);
      // 1 -> b,c = 1
      expect(segsAt(1.5)).toEqual([0, 1, 1, 0, 0, 0, 0]);
      // 8 -> all 7 segments = 1
      expect(segsAt(2.5)).toEqual([1, 1, 1, 1, 1, 1, 1]);
      // 10 -> blank (all 0)
      expect(segsAt(3.5)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    });
  });

  describe('schmitt_inv (Schmitt Trigger Inverter)', () => {
    it('exhibits real hysteresis on a triangle wave input', async () => {
      const { card, lib } = emitPart(
        schmittInv,
        'sch-1',
        'schmitt_inv',
        { vThresholdHigh: 3.0, vThresholdLow: 1.5, vdd: 5 },
        { in1: 'vin', out: 'vout' },
      );

      // Triangle wave: 0V at 0ms -> 5V at 5ms (1V/ms) -> 0V at 10ms (-1V/ms)
      const netlist = `* Schmitt inverter hysteresis test
VIN vin 0 PWL(0 0 5m 5 10m 0)
${card}
${lib}
.tran 20u 10m
.end
`;
      const r = await runSpice(netlist);

      // Rising edge: at t=2.2ms, Vin=2.2V (between 1.5V and 3.0V) -> output must still be HIGH (~5V)
      expect(sampleAt(r, 'v(vin)', 2.2)).toBeCloseTo(2.2, 1);
      expect(sampleAt(r, 'v(vout)', 2.2)).toBeGreaterThan(4.5);

      // Rising edge: at t=3.5ms, Vin=3.5V (> 3.0V) -> output must have switched LOW (~0V)
      expect(sampleAt(r, 'v(vout)', 3.5)).toBeLessThan(0.5);

      // Falling edge: at t=7.8ms, Vin=2.2V (same voltage as t=2.2ms!) -> output must stay LOW (~0V)
      expect(sampleAt(r, 'v(vin)', 7.8)).toBeCloseTo(2.2, 1);
      expect(sampleAt(r, 'v(vout)', 7.8)).toBeLessThan(0.5);

      // Falling edge: at t=9.0ms, Vin=1.0V (< 1.5V) -> output must have switched back HIGH (~5V)
      expect(sampleAt(r, 'v(vout)', 9.0)).toBeGreaterThan(4.5);
    });
  });

  describe('jk_ff (JK Flip-Flop)', () => {
    it('supports Set, Hold, Reset, Toggle (J=K=1), and async Clear', async () => {
      const { card, lib } = emitPart(
        jkff,
        'jk-1',
        'jk_ff',
        { vdd: 5 },
        { j: 'vj', clk: 'vclk', k: 'vk', clr: 'vclr', q: 'vq', qbar: 'vqbar' },
      );

      // Rising clock edges at 0.5ms, 1.5ms, 2.5ms, 3.5ms, 4.5ms, 5.5ms:
      // Edge 1 (0.5ms): J=1, K=0 -> Set (Q=1)
      // Edge 2 (1.5ms): J=0, K=0 -> Hold (Q=1)
      // Edge 3 (2.5ms): J=0, K=1 -> Reset (Q=0)
      // Edge 4 (3.5ms): J=1, K=1 -> Toggle (Q=1)
      // Edge 5 (4.5ms): J=1, K=1 -> Toggle (Q=0)
      // Edge 6 (5.5ms): J=1, K=1 -> Toggle (Q=1)
      // At 6.2ms: CLR=1 -> Async Clear (Q=0)
      const netlist = `* JK Flip-Flop test
VCLK vclk 0 PULSE(0 5 0.5m 1u 1u 0.5m 1m)
VJ vj 0 PWL(0 5 1.0m 5 1.01m 0 3.0m 0 3.01m 5)
VK vk 0 PWL(0 0 2.0m 0 2.01m 5)
VCLR vclr 0 PWL(0 0 6.2m 0 6.21m 5 6.4m 5 6.41m 0)
${card}
${lib}
.tran 20u 6.6m
.end
`;
      const r = await runSpice(netlist);
      const qAt = (tMs: number) => sampleAt(r, 'v(vq)', tMs) > 2.5 ? 1 : 0;
      const qbAt = (tMs: number) => sampleAt(r, 'v(vqbar)', tMs) > 2.5 ? 1 : 0;

      // Initial state
      expect(qAt(0.25)).toBe(0);
      expect(qbAt(0.25)).toBe(1);
      // After edge 1 (Set)
      expect(qAt(1.0)).toBe(1);
      expect(qbAt(1.0)).toBe(0);
      // After edge 2 (Hold)
      expect(qAt(2.0)).toBe(1);
      expect(qbAt(2.0)).toBe(0);
      // After edge 3 (Reset)
      expect(qAt(3.0)).toBe(0);
      expect(qbAt(3.0)).toBe(1);
      // After edge 4 (Toggle -> 1)
      expect(qAt(4.0)).toBe(1);
      expect(qbAt(4.0)).toBe(0);
      // After edge 5 (Toggle -> 0)
      expect(qAt(5.0)).toBe(0);
      expect(qbAt(5.0)).toBe(1);
      // After edge 6 (Toggle -> 1)
      expect(qAt(6.0)).toBe(1);
      expect(qbAt(6.0)).toBe(0);
      // After async CLR at 6.2ms
      expect(qAt(6.5)).toBe(0);
      expect(qbAt(6.5)).toBe(1);
    });
  });

  describe('clock (Digital Clock / Logic Toggle)', () => {
    it('outputs a square wave in clock mode', async () => {
      const { card } = emitPart(
        clockSource,
        'clk-1',
        'clock',
        { frequency: 1000, vHigh: 5, dutyCycle: 50, manualMode: false },
        { out: 'vout', gnd: '0' },
      );

      const netlist = `* Clock source square wave test
${card}
Rload vout 0 10k
.tran 10u 2.5m
.end
`;
      const r = await runSpice(netlist);
      // Period = 1ms, 50% duty -> HIGH at 0.25ms, LOW at 0.75ms, HIGH at 1.25ms, LOW at 1.75ms
      expect(sampleAt(r, 'v(vout)', 0.25)).toBeGreaterThan(4.9);
      expect(sampleAt(r, 'v(vout)', 0.75)).toBeLessThan(0.1);
      expect(sampleAt(r, 'v(vout)', 1.25)).toBeGreaterThan(4.9);
      expect(sampleAt(r, 'v(vout)', 1.75)).toBeLessThan(0.1);
    });

    it('outputs static DC high or low in manual mode', async () => {
      const hi = emitPart(
        clockSource,
        'clk-hi',
        'clock',
        { vHigh: 3.3, manualMode: true, logicHigh: true },
        { out: 'vhi', gnd: '0' },
      );
      const lo = emitPart(
        clockSource,
        'clk-lo',
        'clock',
        { vHigh: 3.3, manualMode: true, logicHigh: false },
        { out: 'vlo', gnd: '0' },
      );

      const netlist = `* Clock source manual mode test
${hi.card}
${lo.card}
R1 vhi 0 10k
R2 vlo 0 10k
.tran 50u 1m
.end
`;
      const r = await runSpice(netlist);
      expect(sampleAt(r, 'v(vhi)', 0.5)).toBeCloseTo(3.3, 2);
      expect(sampleAt(r, 'v(vlo)', 0.5)).toBeCloseTo(0, 2);
      expect(clockSource.timeVarying?.({ id: 'clk-hi', type: 'clock', position: { x: 0, y: 0 }, data: { manualMode: true, frequency: 1000 } })).toBe(false);
      expect(clockSource.timeVarying?.({ id: 'clk-run', type: 'clock', position: { x: 0, y: 0 }, data: { manualMode: false, frequency: 1000 } })).toBe(true);
    });
  });
});
