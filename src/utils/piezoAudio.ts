/**
 * Pure Web Audio sample synthesis for passive and active piezoelectric
 * transducers. Kept free of browser `AudioContext` globals so it can be
 * unit-tested directly in Node / Vitest.
 */

export interface PiezoAudioOptions {
  /** 'passive' (resonant BVD transducer) or 'active' (built-in DC buzzer). */
  mode?: 'passive' | 'active';
  /** Resonant frequency in Hz (default 2700). */
  resonantFreq?: number;
  /** Active buzzer turn-on threshold in volts (default 2.5). */
  vThreshold?: number;
  /** Full-scale voltage for passive mode scaling (default 5). */
  voltageScale?: number;
  /** Resonant bandpass filter Q in passive mode (default 5). */
  q?: number;
}

export interface VoltageSample {
  /** Time in milliseconds. */
  t: number;
  /** Voltage in volts. */
  v: number;
}

/**
 * Synthesize PCM audio samples (`[-0.8, 0.8]`) from simulated piezo terminal
 * voltage data (`t` in ms, `v` in V).
 */
export function synthesizePiezoAudio(
  voltageData: VoltageSample[],
  sampleRate: number,
  options: PiezoAudioOptions = {},
): Float32Array {
  if (!voltageData || voltageData.length < 2 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return new Float32Array(0);
  }

  const t0 = voltageData[0].t;
  const durationSec = Math.max(0, (voltageData[voltageData.length - 1].t - t0) / 1000);
  if (durationSec <= 0) {
    return new Float32Array(0);
  }

  const frameCount = Math.max(1, Math.floor(sampleRate * durationSec));
  const rawSamples = new Float32Array(frameCount);

  // Monotone linear interpolation to audio sample rate (avoids overshoot/ringing
  // on non-uniform SPICE switching timesteps).
  let dataIdx = 0;
  for (let i = 0; i < frameCount; i++) {
    const tMs = t0 + (i / sampleRate) * 1000;
    while (dataIdx < voltageData.length - 2 && voltageData[dataIdx + 1].t < tMs) {
      dataIdx++;
    }
    const p1 = voltageData[dataIdx];
    const p2 = voltageData[Math.min(voltageData.length - 1, dataIdx + 1)];
    let v = p1.v;
    if (p2.t > p1.t) {
      const frac = Math.max(0, Math.min(1, (tMs - p1.t) / (p2.t - p1.t)));
      v = p1.v + frac * (p2.v - p1.v);
    }
    rawSamples[i] = Number.isFinite(v) ? v : 0;
  }

  const mode = options.mode ?? 'passive';
  const rawFreq = options.resonantFreq ?? 2700;
  const resonantFreq = Math.max(50, Math.min(sampleRate * 0.45, Number.isFinite(rawFreq) ? rawFreq : 2700));
  const out = new Float32Array(frameCount);

  if (mode === 'active') {
    const vThreshold = Math.max(0.05, Number.isFinite(options.vThreshold) ? (options.vThreshold as number) : 2.5);
    const rampSamples = Math.max(1, Math.floor(sampleRate * 0.002)); // 2ms attack/release
    const envStep = 1 / rampSamples;
    const phaseInc = (2 * Math.PI * resonantFreq) / sampleRate;

    let env = 0;
    let phase = 0;
    for (let i = 0; i < frameCount; i++) {
      const active = rawSamples[i] >= vThreshold;
      if (active) {
        env = Math.min(1, env + envStep);
      } else {
        env = Math.max(0, env - envStep);
      }
      if (env > 0) {
        // Fundamental + subtle 3rd harmonic for authentic piezo buzzer timbre.
        const tone = 0.85 * Math.sin(phase) + 0.15 * Math.sin(3 * phase);
        out[i] = Math.max(-0.8, Math.min(0.8, tone * 0.72 * env));
      }
      phase += phaseInc;
      if (phase >= 2 * Math.PI) phase -= 2 * Math.PI;
    }

    applyEdgeFade(out, Math.min(Math.floor(sampleRate * 0.002), Math.floor(frameCount / 4)));
    return out;
  }

  // Passive mode: AC-couple, then apply a 2nd-order resonant biquad bandpass
  // filter mixed with a small direct component (85% resonant + 15% direct).
  let sum = 0;
  for (let i = 0; i < frameCount; i++) sum += rawSamples[i];
  const dcOffset = sum / frameCount;

  const q = Math.max(0.5, Math.min(30, Number.isFinite(options.q) ? (options.q as number) : 5));
  const w0 = (2 * Math.PI * resonantFreq) / sampleRate;
  const alpha = Math.sin(w0) / (2 * q);
  const a0 = 1 + alpha;
  const b0 = alpha / a0;
  const b2 = -alpha / a0;
  const a1 = (-2 * Math.cos(w0)) / a0;
  const a2 = (1 - alpha) / a0;

  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  let peak = 0;

  for (let i = 0; i < frameCount; i++) {
    const x0 = rawSamples[i] - dcOffset;
    const bp = b0 * x0 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = bp;

    const mixed = 0.85 * bp + 0.15 * x0;
    out[i] = mixed;
    const absVal = Math.abs(mixed);
    if (absVal > peak) peak = absVal;
  }

  if (peak < 1e-6) {
    out.fill(0);
    return out;
  }

  const voltageScale = Math.max(0.1, Number.isFinite(options.voltageScale) ? (options.voltageScale as number) : 5);
  // Scale by 0.8 / voltageScale with soft clamping to [-0.8, 0.8] so resonant
  // loudness contrast is preserved instead of normalizing off-resonant signals up.
  const scale = 0.8 / voltageScale;
  for (let i = 0; i < frameCount; i++) {
    out[i] = 0.8 * Math.tanh((out[i] * scale) / 0.8);
  }

  applyEdgeFade(out, Math.min(Math.floor(sampleRate * 0.004), Math.floor(frameCount / 4)));
  return out;
}

function applyEdgeFade(samples: Float32Array, fadeSamples: number): void {
  if (fadeSamples <= 1) return;
  const n = samples.length;
  for (let i = 0; i < fadeSamples; i++) {
    const w = 0.5 * (1 - Math.cos((Math.PI * i) / fadeSamples));
    samples[i] *= w;
    samples[n - 1 - i] *= w;
  }
}
