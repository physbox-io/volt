/**
 * Radix-2 Cooley-Tukey FFT
 * Input: array of real-valued time-domain samples (length will be zero-padded to next power of 2)
 * Output: array of { freq, mag } where mag is in dB
 */

export interface FFTBin {
  freq: number;  // Hz
  mag: number;   // dB (20*log10)
}

/** Compute FFT of real-valued signal. sampleRate in Hz. */
export function computeFFT(samples: number[], sampleRate: number): FFTBin[] {
  if (samples.length < 2 || !Number.isFinite(sampleRate) || sampleRate <= 0) {
    return [];
  }

  // Zero-pad to next power of 2
  let N = 1;
  while (N < samples.length) N <<= 1;

  // Apply Hanning window and copy into real/imag arrays
  const re = new Float64Array(N);
  const im = new Float64Array(N);
  let windowSum = 0;
  for (let i = 0; i < samples.length; i++) {
    const window = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (samples.length - 1)));
    re[i] = samples[i] * window;
    windowSum += window;
  }
  if (windowSum <= 0) return [];

  // Bit-reversal permutation
  const bits = Math.log2(N);
  for (let i = 0; i < N; i++) {
    const j = bitReverse(i, bits);
    if (j > i) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }

  // Cooley-Tukey butterfly
  for (let size = 2; size <= N; size <<= 1) {
    const halfSize = size >> 1;
    const angle = -2 * Math.PI / size;
    const wRe = Math.cos(angle);
    const wIm = Math.sin(angle);
    for (let i = 0; i < N; i += size) {
      let curRe = 1, curIm = 0;
      for (let j = 0; j < halfSize; j++) {
        const tRe = curRe * re[i + j + halfSize] - curIm * im[i + j + halfSize];
        const tIm = curRe * im[i + j + halfSize] + curIm * re[i + j + halfSize];
        re[i + j + halfSize] = re[i + j] - tRe;
        im[i + j + halfSize] = im[i + j] - tIm;
        re[i + j] += tRe;
        im[i + j] += tIm;
        const nextRe = curRe * wRe - curIm * wIm;
        curIm = curRe * wIm + curIm * wRe;
        curRe = nextRe;
      }
    }
  }

  // Convert to magnitude spectrum (only first half — positive frequencies)
  // Normalize by windowSum (DC) and windowSum / 2 (single-sided AC) to compensate
  // for both Hanning coherent gain (0.5) and zero-padding ratio.
  const bins: FFTBin[] = [];
  const halfN = N >> 1;
  for (let i = 0; i < halfN; i++) {
    const scale = i === 0 ? windowSum : windowSum / 2;
    const mag = Math.sqrt(re[i] * re[i] + im[i] * im[i]) / scale;
    const dB = mag > 1e-12 ? 20 * Math.log10(mag) : -120;
    bins.push({
      freq: (i * sampleRate) / N,
      mag: dB,
    });
  }

  return bins;
}

function bitReverse(x: number, bits: number): number {
  let result = 0;
  for (let i = 0; i < bits; i++) {
    result = (result << 1) | (x & 1);
    x >>= 1;
  }
  return result;
}


export interface UniformResampleResult {
  samples: number[];
  sampleRate: number;
  dt: number;
  tStart: number;
  tEnd: number;
}

/**
 * Linearly resamples a non-uniform SPICE transient trace `(times, values)` onto
 * a uniform time grid so FFT bin frequencies and noise floors are undistorted.
 */
export function resampleUniform(
  times: number[],
  values: number[],
  targetCount?: number,
): UniformResampleResult {
  const len = Math.min(times.length, values.length);
  if (len < 2) {
    return { samples: [], sampleRate: 0, dt: 0, tStart: 0, tEnd: 0 };
  }
  const tStart = times[0];
  const tEnd = times[len - 1];
  const span = tEnd - tStart;
  if (!Number.isFinite(span) || span <= 0) {
    return { samples: [], sampleRate: 0, dt: 0, tStart, tEnd };
  }

  // Default to a power-of-2 count near len (clamped to [64, 65536]) so FFT doesn't
  // need massive zero-padding while preserving resolution.
  let n = targetCount && targetCount >= 2 ? Math.round(targetCount) : len;
  if (!targetCount) {
    let p2 = 64;
    while (p2 < len && p2 < 65536) p2 <<= 1;
    n = Math.min(65536, p2);
  }

  const dt = span / (n - 1);
  const sampleRate = 1 / dt;
  const samples = new Array<number>(n);

  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = i === n - 1 ? tEnd : tStart + i * dt;
    while (j < len - 2 && times[j + 1] < t) j++;
    const t0 = times[j];
    const t1 = times[j + 1];
    const v0 = values[j];
    const v1 = values[j + 1];
    const seg = t1 - t0;
    if (seg <= 0) {
      samples[i] = v0;
    } else {
      const alpha = Math.max(0, Math.min(1, (t - t0) / seg));
      samples[i] = v0 + (v1 - v0) * alpha;
    }
  }

  return { samples, sampleRate, dt, tStart, tEnd };
}

export interface SpectrumBin {
  freq: number;
  magDbv: number;
  magDbm: number;
}

export interface SpectrumAnalysis {
  bins: SpectrumBin[];
  sampleRateHz: number;
  binWidthHz: number;
  carrierFreqHz: number;
  carrierMagDbv: number;
  carrierPowerDbm: number;
  noiseFloorDbm: number;
  noiseFloorDbmHz: number;
  snrDb: number;
  sfdrDb: number;
  thdPct: number;
  occupiedBwHz: number;
}

export interface SpectrumOptions {
  /** Reference impedance in ohms for dBm calculation (default 50 Ω). */
  z0?: number;
  /** Optional uniform resample count (default auto power-of-2). */
  resampleCount?: number;
  /** Ignore bins below this frequency (Hz) when searching for the carrier peak (default > DC). */
  minCarrierFreqHz?: number;
  /** Optional upper frequency bound (Hz) for carrier search. */
  maxCarrierFreqHz?: number;
}

/**
 * Full uniform-resampled RF spectrum analyzer.
 * Computes dBV and dBm (50 Ω), carrier peak, median noise floor (dBm and dBm/Hz),
 * SNR, SFDR, THD, and 99% occupied bandwidth.
 */
export function computeSpectrum(
  times: number[],
  values: number[],
  options: SpectrumOptions = {},
): SpectrumAnalysis | null {
  const z0 = options.z0 && options.z0 > 0 ? options.z0 : 50;
  const { samples, sampleRate } = resampleUniform(times, values, options.resampleCount);
  if (samples.length < 8 || sampleRate <= 0) return null;

  // Remove DC mean before windowing so DC offset doesn't leak into low-frequency bins
  let mean = 0;
  for (let i = 0; i < samples.length; i++) mean += samples[i];
  mean /= samples.length;
  const acSamples = samples.map(v => v - mean);

  const rawBins = computeFFT(acSamples, sampleRate);
  if (rawBins.length < 4) return null;

  const binWidthHz = rawBins[1].freq - rawBins[0].freq;
  // Hanning window ENBW = 1.5 bins
  const enbwHz = Math.max(1e-9, 1.5 * binWidthHz);
  // Single-sided peak voltage Vpk -> power into Z0: P = Vpk^2 / (2 * Z0)
  // dBm = 20*log10(Vpk) - 10*log10(2*Z0) + 30
  const dbvToDbmOffset = 30 - 10 * Math.log10(2 * z0);

  const bins: SpectrumBin[] = rawBins.map(b => ({
    freq: b.freq,
    magDbv: b.mag,
    magDbm: b.mag + dbvToDbmOffset,
  }));

  // Find carrier peak (skip DC bin 0 and bin 1 leakage)
  const minFreq = options.minCarrierFreqHz ?? Math.max(binWidthHz * 2, 0);
  const maxFreq = options.maxCarrierFreqHz ?? Infinity;
  let carrierIdx = 2;
  let carrierMagDbv = -Infinity;
  for (let i = 2; i < bins.length; i++) {
    const f = bins[i].freq;
    if (f < minFreq || f > maxFreq) continue;
    if (bins[i].magDbv > carrierMagDbv) {
      carrierMagDbv = bins[i].magDbv;
      carrierIdx = i;
    }
  }
  if (!Number.isFinite(carrierMagDbv)) {
    carrierIdx = 1;
    carrierMagDbv = bins[1]?.magDbv ?? -120;
  }

  const carrierFreqHz = bins[carrierIdx].freq;

  // Convert each bin to linear power (Watts in Z0)
  const binPowerW = bins.map(b => Math.pow(10, (b.magDbm - 30) / 10));

  // Integrate carrier lobe power (±2 bins around peak) and divide by Hanning ENBW (1.5 bins)
  // to eliminate scalloping loss when the carrier falls between FFT bin centers.
  let lobePowerW = 0;
  for (let i = Math.max(1, carrierIdx - 2); i <= Math.min(bins.length - 1, carrierIdx + 2); i++) {
    lobePowerW += binPowerW[i];
  }
  const signalPowerW = lobePowerW / 1.5;
  const carrierPowerDbm = signalPowerW > 1e-20 ? 10 * Math.log10(signalPowerW) + 30 : bins[carrierIdx].magDbm;

  // Median bin power (excluding DC and carrier lobe) estimates the noise floor robustly
  const noiseCandidateDbm: number[] = [];
  let totalNoisePowerW = 0;
  let maxSpurDbm = -200;
  for (let i = 2; i < bins.length; i++) {
    if (Math.abs(i - carrierIdx) <= 3) continue;
    noiseCandidateDbm.push(bins[i].magDbm);
    totalNoisePowerW += binPowerW[i];
    if (bins[i].magDbm > maxSpurDbm) maxSpurDbm = bins[i].magDbm;
  }
  noiseCandidateDbm.sort((a, b) => a - b);
  const medianNoiseBinDbm = noiseCandidateDbm.length > 0
    ? noiseCandidateDbm[Math.floor(noiseCandidateDbm.length / 2)]
    : -150;
  // Median of exponential (Rayleigh^2) power distribution is ln(2) * mean ≈ -1.59 dB below mean
  const noiseFloorDbm = medianNoiseBinDbm + 1.59;
  const noiseFloorDbmHz = noiseFloorDbm - 10 * Math.log10(enbwHz);

  // Normalize total noise power by Hanning ENBW (1.5 bins) to match signalPowerW
  const normalizedNoisePowerW = totalNoisePowerW / 1.5;
  const snrDb = normalizedNoisePowerW > 0 && signalPowerW > 0
    ? 10 * Math.log10(signalPowerW / normalizedNoisePowerW)
    : 120;
  const sfdrDb = carrierPowerDbm - maxSpurDbm;

  // THD from harmonics 2..5 (when within Nyquist)
  let harmPowerW = 0;
  for (let h = 2; h <= 5; h++) {
    const hIdx = Math.round(carrierIdx * h);
    if (hIdx >= bins.length - 1) break;
    let peakH = 0;
    for (let k = Math.max(1, hIdx - 1); k <= Math.min(bins.length - 1, hIdx + 1); k++) {
      if (binPowerW[k] > peakH) peakH = binPowerW[k];
    }
    harmPowerW += peakH;
  }
  const thdPct = signalPowerW > 0 ? Math.sqrt(harmPowerW / signalPowerW) * 100 : 0;

  // 99% occupied bandwidth (cumulative power from 0.5% to 99.5%)
  let totalAcPowerW = 0;
  for (let i = 1; i < binPowerW.length; i++) totalAcPowerW += binPowerW[i];
  let occupiedBwHz = 0;
  if (totalAcPowerW > 0) {
    let cum = 0;
    let fLo = bins[1].freq;
    let fHi = bins[bins.length - 1].freq;
    let foundLo = false;
    for (let i = 1; i < binPowerW.length; i++) {
      cum += binPowerW[i];
      const frac = cum / totalAcPowerW;
      if (!foundLo && frac >= 0.005) {
        fLo = bins[i].freq;
        foundLo = true;
      }
      if (frac >= 0.995) {
        fHi = bins[i].freq;
        break;
      }
    }
    occupiedBwHz = Math.max(binWidthHz, fHi - fLo);
  }

  return {
    bins,
    sampleRateHz: sampleRate,
    binWidthHz,
    carrierFreqHz,
    carrierMagDbv,
    carrierPowerDbm,
    noiseFloorDbm,
    noiseFloorDbmHz,
    snrDb,
    sfdrDb,
    thdPct,
    occupiedBwHz,
  };
}

export interface IQConstellationResult {
  points: { i: number; q: number }[];
  evmPct: number;
}

/**
 * Coherently demodulates an RF/IF passband waveform at `carrierFreqHz` into
 * symbol-rate I/Q constellation points and computes RMS EVM (%) against the
 * nearest normalized constellation points.
 */
export function demodulateIQConstellation(
  times: number[],
  values: number[],
  carrierFreqHz: number,
  symbolRateHz: number,
  constellation: 'BPSK' | 'QPSK' | '16QAM' = '16QAM',
): IQConstellationResult {
  if (times.length < 8 || values.length < 8 || carrierFreqHz <= 0 || symbolRateHz <= 0) {
    return { points: [], evmPct: 0 };
  }
  const { samples, sampleRate, tStart, tEnd } = resampleUniform(times, values);
  if (samples.length < 8 || sampleRate <= 0) return { points: [], evmPct: 0 };

  const symPeriod = 1 / symbolRateHz;
  const numSyms = Math.floor((tEnd - tStart) / symPeriod);
  if (numSyms < 1) return { points: [], evmPct: 0 };

  const w = 2 * Math.PI * carrierFreqHz;
  const points: { i: number; q: number }[] = [];

  for (let s = 0; s < numSyms; s++) {
    // Integrate over middle 70% of each symbol to avoid transition edges
    const t0 = tStart + (s + 0.15) * symPeriod;
    const t1 = tStart + (s + 0.85) * symPeriod;
    const i0 = Math.max(0, Math.floor((t0 - tStart) * sampleRate));
    const i1 = Math.min(samples.length - 1, Math.ceil((t1 - tStart) * sampleRate));
    if (i1 <= i0) continue;
    let sumI = 0;
    let sumQ = 0;
    let cnt = 0;
    for (let k = i0; k <= i1; k++) {
      const t = tStart + k / sampleRate;
      const v = samples[k];
      sumI += 2 * v * Math.cos(w * t);
      sumQ += -2 * v * Math.sin(w * t);
      cnt++;
    }
    if (cnt > 0) points.push({ i: sumI / cnt, q: sumQ / cnt });
  }

  if (points.length === 0) return { points: [], evmPct: 0 };

  // Normalize RMS constellation radius to 1 for EVM calculation
  const rms = Math.sqrt(points.reduce((acc, p) => acc + p.i * p.i + p.q * p.q, 0) / points.length);
  if (rms <= 1e-12) return { points, evmPct: 100 };

  const norm16 = Math.SQRT1_2 / Math.sqrt(5);
  const idealPts: { i: number; q: number }[] = [];
  if (constellation === 'BPSK') {
    idealPts.push({ i: -1, q: 0 }, { i: 1, q: 0 });
  } else if (constellation === 'QPSK') {
    const c = Math.SQRT1_2;
    idealPts.push({ i: -c, q: -c }, { i: -c, q: c }, { i: c, q: -c }, { i: c, q: c });
  } else {
    const levels = [-3, -1, 1, 3];
    for (const li of levels) for (const lq of levels) idealPts.push({ i: li * norm16, q: lq * norm16 });
  }

  let errSq = 0;
  for (const p of points) {
    const ni = p.i / rms;
    const nq = p.q / rms;
    let best = Infinity;
    for (const ref of idealPts) {
      const d = (ni - ref.i) ** 2 + (nq - ref.q) ** 2;
      if (d < best) best = d;
    }
    errSq += best;
  }
  const evmPct = Math.sqrt(errSq / points.length) * 100;
  return { points, evmPct };
}
