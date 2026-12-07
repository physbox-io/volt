import { describe, it, expect, beforeAll } from 'vitest';
import type { Node } from '@xyflow/react';
import { Simulation } from 'eecircuit-engine';
import type { EmitContext } from '../src/utils/netlist/part';
import type { SpiceComplexResult, SpiceResult } from '../src/types/simulation';
import { piezo, computeBvdParams } from '../src/utils/netlist/parts/piezo';
import { servo, decodeServoAngle } from '../src/utils/netlist/parts/servo';
import { thermistor, computeThermistorResistance } from '../src/utils/netlist/parts/thermistor';
import { photodiode } from '../src/utils/netlist/parts/photodiode';
import { rgbLed } from '../src/utils/netlist/parts/rgbLed';
import { synthesizePiezoAudio } from '../src/utils/piezoAudio';

const makeNode = (id: string, type: string, data: Record<string, unknown> = {}): Node => ({
  id,
  type,
  position: { x: 0, y: 0 },
  data,
});

const makeCtx = (pinMap: Record<string, string>, overrides: Partial<EmitContext> = {}): EmitContext => ({
  net: (handle: string) => pinMap[handle] ?? '0',
  acDrive: '',
  time: 0,
  length: 0.05,
  logic: () => null,
  realtime: false,
  ...overrides,
});

let engine: Simulation;
beforeAll(async () => {
  engine = new Simulation();
  await engine.start();
});

async function runRealSim(netlist: string) {
  engine.setNetList(netlist);
  const result = (await engine.runSim()) as SpiceResult;
  const col = (name: string) => {
    const idx = result.variableNames.findIndex(n => n.toLowerCase() === name.toLowerCase());
    expect(idx, `Expected variable "${name}" in [${result.variableNames.join(', ')}]`).toBeGreaterThanOrEqual(0);
    return result.data[idx].values as number[];
  };
  return { result, col };
}

async function runComplexSim(netlist: string) {
  engine.setNetList(netlist);
  const result = (await engine.runSim()) as SpiceComplexResult;
  const col = (name: string) => {
    const idx = result.variableNames.findIndex(n => n.toLowerCase() === name.toLowerCase());
    expect(idx, `Expected variable "${name}" in [${result.variableNames.join(', ')}]`).toBeGreaterThanOrEqual(0);
    return result.data[idx].values as { real: number; img: number }[];
  };
  return { result, col };
}

describe('Piezo BVD SPICE & Sensor Simulation', () => {
  it('marks piezo as requiring audio-rate timesteps', () => {
    expect(piezo.audio?.(makeNode('PZ1', 'piezo'))).toBe(true);
  });

  it('exhibits BVD series resonance dip and parallel anti-resonance peak around f_res', async () => {
    const fRes = 2700;
    const pzNode = makeNode('PZ1', 'piezo', {
      piezoMode: 'passive',
      resonantFreq: fRes,
      capacitanceNf: 20,
    });
    const cards = piezo.emit(pzNode, makeCtx({ pos: 'in', neg: '0' }));
    const netlist = [
      'Piezo BVD AC Sweep',
      'V_src in 0 DC 0 AC 1',
      cards,
      '.ac dec 400 1000 5000',
      '.end',
    ].join('\n');

    const { col } = await runComplexSim(netlist);
    const freqs = col('frequency').map(v => v.real);
    const currents = col('i(v_src)').map(v => Math.hypot(v.real, v.img));
    const impedances = currents.map(i => 1 / Math.max(i, 1e-18));

    // Find impedance minimum (series resonance f_s ≈ fRes) and the anti-resonance
    // peak above f_s (f_p ≈ fRes * sqrt(1 + Cm/Cp)), ignoring the 1/(ωCp) capacitive rise near DC.
    let minIdx = 0;
    for (let i = 1; i < impedances.length; i++) {
      if (impedances[i] < impedances[minIdx]) minIdx = i;
    }
    let maxIdx = minIdx + 1;
    for (let i = minIdx + 2; i < impedances.length; i++) {
      if (impedances[i] > impedances[maxIdx]) maxIdx = i;
    }

    const fSeries = freqs[minIdx];
    const fParallel = freqs[maxIdx];
    const { cp, cm } = computeBvdParams(fRes, 20);
    const expectedFp = fRes * Math.sqrt(1 + cm / cp);

    expect(fSeries).toBeGreaterThan(fRes * 0.97);
    expect(fSeries).toBeLessThan(fRes * 1.03);
    expect(fParallel).toBeGreaterThan(expectedFp * 0.97);
    expect(fParallel).toBeLessThan(expectedFp * 1.03);
    // Significant impedance contrast between anti-resonance peak and series dip
    expect(impedances[maxIdx] / impedances[minIdx]).toBeGreaterThan(5);
  });

  it('generates a >0.5V damped ringing pulse across a 1M load in tap sensor mode', async () => {
    const pzNode = makeNode('PZ_TAP', 'piezo', {
      piezoMode: 'passive',
      resonantFreq: 2700,
      capacitanceNf: 20,
      sensorMode: 'tap',
      tapVoltage: 3,
      tapTimeMs: 5,
    });
    const cards = piezo.emit(pzNode, makeCtx({ pos: 'out', neg: '0' }));
    const netlist = [
      'Piezo Tap Sensor Transient',
      cards,
      'R_load out 0 1Meg',
      '.tran 50u 15m',
      '.end',
    ].join('\n');

    const { col } = await runRealSim(netlist);
    const times = col('time');
    const vOut = col('v(out)');

    let preTapPeak = 0;
    let postTapPeak = 0;
    let latePeak = 0;
    let signChanges = 0;
    let prevSign = 0;

    for (let i = 0; i < times.length; i++) {
      const t = times[i];
      const v = vOut[i];
      if (t < 0.0045) {
        preTapPeak = Math.max(preTapPeak, Math.abs(v));
      } else if (t >= 0.005 && t <= 0.009) {
        postTapPeak = Math.max(postTapPeak, Math.abs(v));
        const s = v > 0.1 ? 1 : v < -0.1 ? -1 : 0;
        if (s !== 0 && prevSign !== 0 && s !== prevSign) signChanges++;
        if (s !== 0) prevSign = s;
      } else if (t > 0.013) {
        latePeak = Math.max(latePeak, Math.abs(v));
      }
    }

    expect(preTapPeak).toBeLessThan(0.05);
    expect(postTapPeak).toBeGreaterThan(0.5);
    // Verify it rings (multiple zero-crossings) and decays over time
    expect(signChanges).toBeGreaterThanOrEqual(4);
    expect(latePeak).toBeLessThan(postTapPeak * 0.4);
  });

  it('draws buzzer current above threshold and negligible current below threshold in active mode', async () => {
    const pzNode = makeNode('PZ_ACT', 'piezo', {
      piezoMode: 'active',
      vThreshold: 2.5,
    });
    const cards = piezo.emit(pzNode, makeCtx({ pos: 'vcc', neg: '0' }));

    const highRes = await runRealSim([
      'Active Piezo High',
      'V_src vcc 0 DC 5',
      cards,
      '.tran 1m 5m',
      '.end',
    ].join('\n'));
    const iHigh = Math.abs(highRes.col('i(v_src)').at(-1)!);

    const lowRes = await runRealSim([
      'Active Piezo Low',
      'V_src vcc 0 DC 1',
      cards,
      '.tran 1m 5m',
      '.end',
    ].join('\n'));
    const iLow = Math.abs(lowRes.col('i(v_src)').at(-1)!);

    const revRes = await runRealSim([
      'Active Piezo Reverse',
      'V_src vcc 0 DC -5',
      cards,
      '.tran 1m 5m',
      '.end',
    ].join('\n'));
    const iRev = Math.abs(revRes.col('i(v_src)').at(-1)!);

    expect(iHigh).toBeGreaterThan(0.01); // >10 mA at +5V
    expect(iLow).toBeLessThan(0.0005); // <0.5 mA at +1V
    expect(iRev).toBeLessThan(0.0005); // <0.5 mA at -5V (polarized)
  });
});

describe('synthesizePiezoAudio (Web Audio Synthesis)', () => {
  const sampleRate = 44100;

  it('produces non-silent resonant audio for passive mode driven by a 2.7 kHz square wave', () => {
    const freq = 2700;
    const durationMs = 50;
    const pts: { t: number; v: number }[] = [];
    const dtMs = 0.02;
    for (let t = 0; t <= durationMs; t += dtMs) {
      const phase = ((t / 1000) * freq) % 1;
      pts.push({ t, v: phase < 0.5 ? 5 : 0 });
    }

    const audio = synthesizePiezoAudio(pts, sampleRate, {
      mode: 'passive',
      resonantFreq: 2700,
      voltageScale: 5,
    });

    expect(audio.length).toBeGreaterThan(1000);
    let peak = 0;
    let rmsSum = 0;
    for (let i = 0; i < audio.length; i++) {
      const a = Math.abs(audio[i]);
      if (a > peak) peak = a;
      rmsSum += audio[i] * audio[i];
    }
    const rms = Math.sqrt(rmsSum / audio.length);

    expect(peak).toBeGreaterThan(0.3);
    expect(peak).toBeLessThanOrEqual(0.8001);
    expect(rms).toBeGreaterThan(0.1);
  });

  it('produces non-silent resonant buzzer audio for active mode driven by 5V DC', () => {
    const pts = [
      { t: 0, v: 5 },
      { t: 25, v: 5 },
      { t: 50, v: 5 },
    ];
    const audio = synthesizePiezoAudio(pts, sampleRate, {
      mode: 'active',
      resonantFreq: 2700,
      vThreshold: 2.5,
    });

    expect(audio.length).toBeGreaterThan(1000);
    let peak = 0;
    let zeroCrossings = 0;
    for (let i = 1; i < audio.length; i++) {
      peak = Math.max(peak, Math.abs(audio[i]));
      if (audio[i - 1] <= 0 && audio[i] > 0) zeroCrossings++;
    }

    expect(peak).toBeGreaterThan(0.4);
    expect(peak).toBeLessThanOrEqual(0.8001);
    // 50 ms at 2700 Hz ≈ 135 positive zero crossings
    expect(zeroCrossings).toBeGreaterThan(110);
    expect(zeroCrossings).toBeLessThan(160);
  });

  it('produces silence in active mode when voltage is below vThreshold', () => {
    const pts = [
      { t: 0, v: 1.0 },
      { t: 25, v: 1.5 },
      { t: 50, v: 2.0 },
    ];
    const audio = synthesizePiezoAudio(pts, sampleRate, {
      mode: 'active',
      resonantFreq: 2700,
      vThreshold: 2.5,
    });

    expect(audio.length).toBeGreaterThan(1000);
    let peak = 0;
    for (let i = 0; i < audio.length; i++) {
      peak = Math.max(peak, Math.abs(audio[i]));
    }
    expect(peak).toBe(0);
  });

  it('is significantly louder (RMS) on resonance (2700 Hz) than off resonance (500 Hz) in passive mode', () => {
    const makeSquare = (freq: number) => {
      const pts: { t: number; v: number }[] = [];
      for (let t = 0; t <= 50; t += 0.02) {
        const phase = ((t / 1000) * freq) % 1;
        pts.push({ t, v: phase < 0.5 ? 5 : 0 });
      }
      return pts;
    };
    const rmsOf = (buf: Float32Array) => {
      let s = 0;
      for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
      return Math.sqrt(s / buf.length);
    };

    const onRes = synthesizePiezoAudio(makeSquare(2700), sampleRate, {
      mode: 'passive',
      resonantFreq: 2700,
      voltageScale: 5,
    });
    const offRes = synthesizePiezoAudio(makeSquare(500), sampleRate, {
      mode: 'passive',
      resonantFreq: 2700,
      voltageScale: 5,
    });

    expect(rmsOf(onRes)).toBeGreaterThan(rmsOf(offRes) * 2);
  });

  it('produces silence in active mode under -5V reverse polarity', () => {
    const pts = [
      { t: 0, v: -5 },
      { t: 25, v: -5 },
      { t: 50, v: -5 },
    ];
    const audio = synthesizePiezoAudio(pts, sampleRate, {
      mode: 'active',
      resonantFreq: 2700,
      vThreshold: 2.5,
    });

    expect(audio.length).toBeGreaterThan(1000);
    let peak = 0;
    for (let i = 0; i < audio.length; i++) {
      peak = Math.max(peak, Math.abs(audio[i]));
    }
    expect(peak).toBe(0);
  });
});

describe('Servo PWM Decoding & SPICE Model', () => {
  function makeServoPwm(pulseWidthMs: number, periodMs = 20, cycles = 2): { t: number; v: number }[] {
    const pts: { t: number; v: number }[] = [];
    const stepMs = 0.02;
    const totalMs = periodMs * cycles;
    for (let t = 0; t <= totalMs; t += stepMs) {
      const inCycle = t % periodMs;
      const v = inCycle >= 1.0 && inCycle < 1.0 + pulseWidthMs ? 5 : 0;
      pts.push({ t, v });
    }
    return pts;
  }

  it('accurately decodes 1.0ms -> 0°, 1.5ms -> 90°, 2.0ms -> 180°', () => {
    const a0 = decodeServoAngle(makeServoPwm(1.0), 1.0, 2.0);
    const a90 = decodeServoAngle(makeServoPwm(1.5), 1.0, 2.0);
    const a180 = decodeServoAngle(makeServoPwm(2.0), 1.0, 2.0);

    expect(a0).not.toBeNull();
    expect(a90).not.toBeNull();
    expect(a180).not.toBeNull();

    expect(a0!).toBeCloseTo(0, 0);
    expect(a90!).toBeCloseTo(90, 0);
    expect(a180!).toBeCloseTo(180, 0);
  });

  it('returns null when PWM signal has no pulses', () => {
    expect(decodeServoAngle([{ t: 0, v: 0 }, { t: 10, v: 0 }, { t: 20, v: 0 }])).toBeNull();
  });

  it('draws ~10mA idle and ~100mA active pulse current in WASM SPICE', async () => {
    const srv = makeNode('SRV1', 'servo');
    const cards = servo.emit(srv, makeCtx({ vcc: 'vcc', gnd: '0', pwm: 'pwm' }));

    const idleSim = await runRealSim([
      'Servo Idle',
      'V_vcc vcc 0 DC 5',
      'V_pwm pwm 0 DC 0',
      cards,
      '.tran 1m 5m',
      '.end',
    ].join('\n'));
    const iIdle = Math.abs(idleSim.col('i(v_vcc)').at(-1)!);

    const activeSim = await runRealSim([
      'Servo Active',
      'V_vcc vcc 0 DC 5',
      'V_pwm pwm 0 DC 5',
      cards,
      '.tran 1m 5m',
      '.end',
    ].join('\n'));
    const iActive = Math.abs(activeSim.col('i(v_vcc)').at(-1)!);

    expect(iIdle).toBeGreaterThan(0.008);
    expect(iIdle).toBeLessThan(0.015);
    expect(iActive).toBeGreaterThan(0.085);
    expect(iActive).toBeLessThan(0.115);
  });
});

describe('Thermistor (NTC & PTC)', () => {
  it('NTC resistance drops as temperature rises, and PTC resistance rises', () => {
    const ntcCold = computeThermistorResistance(10000, 3950, 0, 'ntc');
    const ntcRoom = computeThermistorResistance(10000, 3950, 25, 'ntc');
    const ntcHot = computeThermistorResistance(10000, 3950, 85, 'ntc');

    expect(ntcRoom).toBeCloseTo(10000, 1);
    expect(ntcCold).toBeGreaterThan(ntcRoom * 2.5);
    expect(ntcHot).toBeLessThan(ntcRoom * 0.2);

    const ptcCold = computeThermistorResistance(10000, 3950, 0, 'ptc');
    const ptcRoom = computeThermistorResistance(10000, 3950, 25, 'ptc');
    const ptcHot = computeThermistorResistance(10000, 3950, 85, 'ptc');

    expect(ptcRoom).toBeCloseTo(10000, 1);
    expect(ptcCold).toBeLessThan(ptcRoom * 0.5);
    expect(ptcHot).toBeGreaterThan(ptcRoom * 4);
  });

  it('simulates NTC resistance drop in a WASM SPICE voltage divider', async () => {
    const runDivider = async (temperatureC: number) => {
      const th = makeNode('TH1', 'thermistor', {
        thermistorType: 'ntc',
        r25: 10000,
        beta: 3950,
        temperatureC,
      });
      const cards = thermistor.emit(th, makeCtx({ in: 'mid', out: '0' }));
      const sim = await runRealSim([
        `Thermistor ${temperatureC}C`,
        'V_src vcc 0 DC 5',
        'R_top vcc mid 10k',
        cards,
        '.tran 1m 2m',
        '.end',
      ].join('\n'));
      return sim.col('v(mid)').at(-1)!;
    };

    const v25 = await runDivider(25);
    const v80 = await runDivider(80);
    expect(v25).toBeCloseTo(2.5, 2);
    // Hotter NTC has lower resistance -> lower divider output voltage
    expect(v80).toBeLessThan(1.0);
  });
});

describe('Photodiode', () => {
  it('generates reverse photocurrent proportional to lightLevel in WASM SPICE', async () => {
    const measureReverseVoltage = async (lightLevel: number) => {
      const pd = makeNode('PD1', 'photodiode', {
        lightLevel,
        lightSensitivity: 100, // 100 uA at 100% light
        darkCurrentNa: 10,
      });
      // Reverse-biased photodiode: cathode at +5V, anode through 10k to GND.
      // Photocurrent flows cathode -> anode -> R_sense -> GND, so V(anode) = I_photo * 10k.
      const cards = photodiode.emit(pd, makeCtx({ anode: 'sense', cathode: 'vcc' }));
      const sim = await runRealSim([
        `Photodiode light=${lightLevel}`,
        'V_bias vcc 0 DC 5',
        'R_sense sense 0 10k',
        cards,
        '.tran 1m 2m',
        '.end',
      ].join('\n'));
      return sim.col('v(sense)').at(-1)!;
    };

    const vDark = await measureReverseVoltage(0);
    const vHalf = await measureReverseVoltage(0.5);
    const vFull = await measureReverseVoltage(1.0);

    // 0% light -> 10nA * 10k = 0.0001V
    expect(vDark).toBeLessThan(0.01);
    // 50% light -> 50uA * 10k = 0.5V
    expect(vHalf).toBeCloseTo(0.5, 2);
    // 100% light -> 100uA * 10k = 1.0V
    expect(vFull).toBeCloseTo(1.0, 2);
  });
});

describe('RGB LED', () => {
  it('conducts on each channel (R, G, B) in common-cathode mode in WASM SPICE', async () => {
    const rgb = makeNode('RGB1', 'rgb_led', { common: 'cathode' });
    const cards = rgbLed.emit(rgb, makeCtx({ r: 'nr', g: 'ng', b: 'nb', common: '0' }));

    const sim = await runRealSim([
      'RGB LED Common Cathode',
      'V_src vcc 0 DC 5',
      'R_r vcc nr 220',
      'R_g vcc ng 220',
      'R_b vcc nb 220',
      cards,
      '.tran 1m 2m',
      '.end',
    ].join('\n'));

    const vr = sim.col('v(nr)').at(-1)!;
    const vg = sim.col('v(ng)').at(-1)!;
    const vb = sim.col('v(nb)').at(-1)!;

    // Currents through 220 ohm series resistors
    const ir = (5 - vr) / 220;
    const ig = (5 - vg) / 220;
    const ib = (5 - vb) / 220;

    expect(ir).toBeGreaterThan(0.005);
    expect(ig).toBeGreaterThan(0.003);
    expect(ib).toBeGreaterThan(0.003);
    // Forward drop ordering: Red (~2V) < Green (~3V) < Blue (~3.2V)
    expect(vr).toBeLessThan(vg);
    expect(vg).toBeLessThan(vb);
  });

  it('conducts on each channel in common-anode mode in WASM SPICE', async () => {
    const rgb = makeNode('RGB2', 'rgb_led', { common: 'anode' });
    const cards = rgbLed.emit(rgb, makeCtx({ r: 'nr', g: 'ng', b: 'nb', common: 'vcc' }));

    const sim = await runRealSim([
      'RGB LED Common Anode',
      'V_src vcc 0 DC 5',
      'R_r nr 0 220',
      'R_g ng 0 220',
      'R_b nb 0 220',
      cards,
      '.tran 1m 2m',
      '.end',
    ].join('\n'));

    const vr = sim.col('v(nr)').at(-1)!;
    const vg = sim.col('v(ng)').at(-1)!;
    const vb = sim.col('v(nb)').at(-1)!;

    expect(vr / 220).toBeGreaterThan(0.005);
    expect(vg / 220).toBeGreaterThan(0.003);
    expect(vb / 220).toBeGreaterThan(0.003);
    // Higher Vf means smaller voltage left across the pull-down resistor: vr > vg > vb
    expect(vr).toBeGreaterThan(vg);
    expect(vg).toBeGreaterThan(vb);
  });
});
