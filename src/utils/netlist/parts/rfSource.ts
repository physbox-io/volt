import type { PartEmitter } from '../part';
import { numParam } from '../params';

export type RfSourceMode = 'cw' | 'am' | 'fm' | 'ssb' | 'ook' | 'fsk' | 'psk_qam' | 'multi' | 'rx';
export type RfConstellation = 'OOK' | '2FSK' | 'BPSK' | 'QPSK' | '16QAM';

export interface RfStation {
  freqHz: number;
  levelDbm: number;
  mode?: 'cw' | 'am' | 'fm';
  modFreqHz?: number;
  modDepth?: number;
  freqDevHz?: number;
}

const TWO_PI = 2 * Math.PI;

/**
 * Converts available RF power in dBm into open-circuit peak voltage (V)
 * for a source with series impedance `rOhm`, so a matched `rOhm` load
 * receives exactly `dbm` dBm.
 */
export function dbmToVocPeak(dbm: number, rOhm = 50): number {
  const rs = Number.isFinite(rOhm) && rOhm > 0 ? rOhm : 50;
  const pWatts = Math.pow(10, (dbm - 30) / 10);
  return 2 * Math.sqrt(2 * rs * pWatts);
}

/** Inverse of `dbmToVocPeak`: open-circuit peak voltage → available dBm into matched `rOhm`. */
export function vocPeakToDbm(vocPeak: number, rOhm = 50): number {
  const rs = Number.isFinite(rOhm) && rOhm > 0 ? rOhm : 50;
  const vLoadPk = Math.abs(vocPeak) / 2;
  const pWatts = (vLoadPk * vLoadPk) / (2 * rs);
  return pWatts > 0 ? 10 * Math.log10(pWatts) + 30 : -200;
}

/**
 * Converts noise spectral density (dBm/Hz) over Nyquist bandwidth `bandwidthHz`
 * into open-circuit RMS voltage for a source with series impedance `rOhm`.
 */
export function noiseFloorToVrms(noiseFloorDbmHz: number, rOhm: number, bandwidthHz: number): number {
  const rs = Number.isFinite(rOhm) && rOhm > 0 ? rOhm : 50;
  const bw = Number.isFinite(bandwidthHz) && bandwidthHz > 0 ? bandwidthHz : 1e6;
  const pNoiseWatts = Math.pow(10, (noiseFloorDbmHz - 30) / 10) * bw;
  return 2 * Math.sqrt(rs * pNoiseWatts);
}

/** Effective carrier frequency (Hz), honoring optional scaled-carrier / IF test mode. */
export function rfSourceEffectiveFreqHz(data: Record<string, unknown> | undefined): number {
  const d = data ?? {};
  const scaled = numParam(d, 'scaledCarrierHz', 0);
  if (scaled > 0) return scaled;
  const fc = numParam(d, 'carrierFreqHz', 200e3);
  return fc > 0 ? fc : 200e3;
}

/** Deterministic xorshift32 PRBS bit stream. */
export function generatePrbsBits(count: number, seed = 1, bitPattern?: string): number[] {
  if (typeof bitPattern === 'string' && /^[01]+$/.test(bitPattern.trim())) {
    const pat = bitPattern.trim();
    const out: number[] = [];
    for (let i = 0; i < count; i++) out.push(pat[i % pat.length] === '1' ? 1 : 0);
    return out;
  }
  let state = (Math.floor(seed) || 1) >>> 0;
  if (state === 0) state = 0x9e3779b9;
  const bits: number[] = [];
  for (let i = 0; i < count; i++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    bits.push(state & 1);
  }
  return bits;
}

function fmtNum(v: number): string {
  if (!Number.isFinite(v)) return '0';
  if (Math.abs(v) === 0) return '0';
  return Number(v.toPrecision(7)).toString();
}

/** Builds a SPICE PWL(t0 v0 t1 v1 ...) string with finite rise/fall edges. */
function buildSymbolPwl(values: number[], symbolPeriod: number): string {
  const tr = Math.min(symbolPeriod * 0.05, symbolPeriod * 0.25);
  const pts: string[] = [];
  for (let i = 0; i < values.length; i++) {
    const t0 = i * symbolPeriod;
    const tEnd = (i + 1) * symbolPeriod;
    const v = fmtNum(values[i]);
    if (i === 0) {
      pts.push(`0 ${v}`);
    } else {
      pts.push(`${fmtNum(t0 + tr)} ${v}`);
    }
    pts.push(`${fmtNum(Math.max(t0 + tr, tEnd - tr))} ${v}`);
  }
  return `PWL(${pts.join(' ')})`;
}

export const rfSource: PartEmitter = {
  emit: (node, { net, acDrive, length, txAntennas }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const mode = (typeof d.mode === 'string' ? d.mode.toLowerCase() : 'am') as RfSourceMode;
    const fc = rfSourceEffectiveFreqHz(d);
    const rs = Math.max(0.1, numParam(d, 'sourceImpedanceOhm', 50));
    const levelDbm = numParam(d, 'signalLevelDbm', -20);
    const voc = dbmToVocPeak(levelDbm, rs);

    const outNet = net('out');
    const gndNet = net('gnd');
    const nSig = `int_rfsig_${node.id}`;
    const nNoise = `int_rfnoise_${node.id}`;

    let cards = '';
    let usesBSource = false;

    const emitSingleTone = (
      cardName: string,
      nPos: string,
      nNeg: string,
      stMode: 'cw' | 'am' | 'fm',
      stFc: number,
      stVoc: number,
      stModFreq: number,
      stModDepth: number,
      stFreqDev: number,
      ac: string,
    ): string => {
      if (stMode === 'cw' || (stMode === 'am' && stModDepth <= 0)) {
        return `V_${cardName} ${nPos} ${nNeg} SINE(0 ${fmtNum(stVoc)} ${fmtNum(stFc)})${ac}\n`;
      }
      if (stMode === 'am') {
        // Use a behavioral B-source rather than ngspice's built-in AM(...) card,
        // which outputs a constant DC step in eecircuit-engine's WASM build.
        usesBSource = true;
        const m = Math.max(0.001, Math.min(1.5, stModDepth));
        return `B_${cardName} ${nPos} ${nNeg} V = ${fmtNum(stVoc)} * (1 + ${fmtNum(m)} * sin(${fmtNum(TWO_PI * stModFreq)} * time)) * sin(${fmtNum(TWO_PI * stFc)} * time)\n`;
      }
      // FM via ngspice SFFM(VO VA FC MDI FS)
      const fm = Math.max(0.01, stModFreq);
      const mdi = stFreqDev / fm;
      return `V_${cardName} ${nPos} ${nNeg} SFFM(0 ${fmtNum(stVoc)} ${fmtNum(stFc)} ${fmtNum(mdi)} ${fmtNum(fm)})${ac}\n`;
    };

    const modFreqHz = Math.max(0.01, numParam(d, 'modFreqHz', 1000));
    const modDepth = Math.max(0, Math.min(1.5, numParam(d, 'modDepth', 0.7)));
    const freqDevHz = Math.max(0, numParam(d, 'freqDevHz', 75e3));

    if (mode === 'rx') {
      // Over-the-air wireless RX antenna: couples from every connected TX antenna (`antenna_tx`)
      // in the scene with configurable path loss (default 6 dB for benchtop testing), so a
      // standalone transmitter can be dropped into the canvas without wiring it to the receiver.
      const pathLossDb = Math.max(0, Math.min(160, numParam(d, 'pathLossDb', 6)));
      const alpha = Math.pow(10, -pathLossDb / 20);
      const coupled = (txAntennas ?? []).filter(tx => tx.inNet !== outNet);
      if (coupled.length > 0) {
        usesBSource = true;
        const terms = coupled.map(tx =>
          tx.gndNet === '0'
            ? `(${fmtNum(alpha)} * V(${tx.inNet}))`
            : `(${fmtNum(alpha)} * (V(${tx.inNet}) - V(${tx.gndNet})))`
        );
        cards += `B_rf_${node.id} ${nSig} ${gndNet} V = ${terms.join(' + ')}\n`;
      } else {
        cards += `V_rf_${node.id} ${nSig} ${gndNet} DC 0${acDrive}\n`;
      }
    } else if (mode === 'cw') {
      cards += emitSingleTone(`rf_${node.id}`, nSig, gndNet, 'cw', fc, voc, modFreqHz, 0, 0, acDrive);
    } else if (mode === 'am') {
      const modNet = net('mod_in');
      const hasExtMod = !modNet.startsWith('NC_');
      if (hasExtMod) {
        usesBSource = true;
        cards += `B_rf_${node.id} ${nSig} ${gndNet} V = ${fmtNum(voc)} * (1 + ${fmtNum(modDepth)} * V(${modNet})) * sin(${fmtNum(TWO_PI * fc)} * time)\n`;
      } else {
        cards += emitSingleTone(`rf_${node.id}`, nSig, gndNet, 'am', fc, voc, modFreqHz, modDepth, 0, acDrive);
      }
    } else if (mode === 'fm') {
      cards += emitSingleTone(`rf_${node.id}`, nSig, gndNet, 'fm', fc, voc, modFreqHz, 0, freqDevHz, acDrive);
    } else if (mode === 'ssb') {
      const isLsb = String(d.sideband ?? 'usb').toLowerCase() === 'lsb';
      const fSsb = isLsb ? Math.max(1, fc - modFreqHz) : fc + modFreqHz;
      cards += `V_rf_${node.id} ${nSig} ${gndNet} SINE(0 ${fmtNum(voc)} ${fmtNum(fSsb)})${acDrive}\n`;
    } else if (mode === 'ook' || mode === 'fsk' || mode === 'psk_qam') {
      usesBSource = true;
      const symRate = Math.max(1, numParam(d, 'symbolRateHz', Math.max(1000, fc / 20)));
      const symPeriod = 1 / symRate;
      const runLen = length > 0 ? length : 16 * symPeriod;
      const numSymbols = Math.max(4, Math.min(128, Math.ceil(runLen / symPeriod) + 1));
      const seed = numParam(d, 'prbsSeed', 1);
      const bitPattern = typeof d.bitPattern === 'string' ? d.bitPattern : undefined;
      const constellation = (
        typeof d.constellation === 'string'
          ? d.constellation.toUpperCase()
          : mode === 'ook' ? 'OOK' : mode === 'fsk' ? '2FSK' : '16QAM'
      ) as RfConstellation;

      if (mode === 'ook' || constellation === 'OOK') {
        const bits = generatePrbsBits(numSymbols, seed, bitPattern);
        const nEnv = `int_rfenv_${node.id}`;
        cards += `V_env_${node.id} ${nEnv} 0 ${buildSymbolPwl(bits, symPeriod)}\n`;
        cards += `B_rf_${node.id} ${nSig} ${gndNet} V = ${fmtNum(voc)} * V(${nEnv}) * sin(${fmtNum(TWO_PI * fc)} * time)\n`;
      } else if (mode === 'fsk' || constellation === '2FSK') {
        const bits = generatePrbsBits(numSymbols, seed, bitPattern);
        const fShift = Math.max(1, numParam(d, 'freqShiftHz', Math.max(symRate, fc * 0.01)));
        // Build continuous phase trajectory PWL for CPFSK
        const phiPts: string[] = ['0 0'];
        let phi = 0;
        for (let i = 0; i < bits.length; i++) {
          const sign = bits[i] ? 1 : -1;
          phi += TWO_PI * sign * fShift * symPeriod;
          phiPts.push(`${fmtNum((i + 1) * symPeriod)} ${fmtNum(phi)}`);
        }
        const nPhi = `int_rfphi_${node.id}`;
        cards += `V_phi_${node.id} ${nPhi} 0 PWL(${phiPts.join(' ')})\n`;
        cards += `B_rf_${node.id} ${nSig} ${gndNet} V = ${fmtNum(voc)} * sin(${fmtNum(TWO_PI * fc)} * time + V(${nPhi}))\n`;
      } else {
        // BPSK / QPSK / 16QAM
        const bitsPerSym = constellation === 'BPSK' ? 1 : constellation === 'QPSK' ? 2 : 4;
        const bits = generatePrbsBits(numSymbols * bitsPerSym, seed, bitPattern);
        const iVals: number[] = [];
        const qVals: number[] = [];
        const map2 = (b0: number, b1: number) => {
          const idx = (b0 << 1) | b1;
          return idx === 0 ? -3 : idx === 1 ? -1 : idx === 2 ? 1 : 3;
        };
        const norm16 = Math.SQRT1_2 / Math.sqrt(5); // 1/sqrt(10)
        for (let s = 0; s < numSymbols; s++) {
          const base = s * bitsPerSym;
          if (constellation === 'BPSK') {
            iVals.push(bits[base] ? 1 : -1);
            qVals.push(0);
          } else if (constellation === 'QPSK') {
            iVals.push((bits[base] ? 1 : -1) * Math.SQRT1_2);
            qVals.push((bits[base + 1] ? 1 : -1) * Math.SQRT1_2);
          } else {
            iVals.push(map2(bits[base], bits[base + 1]) * norm16);
            qVals.push(map2(bits[base + 2], bits[base + 3]) * norm16);
          }
        }
        const nI = `int_rfi_${node.id}`;
        const nQ = `int_rfq_${node.id}`;
        cards += `V_i_${node.id} ${nI} 0 ${buildSymbolPwl(iVals, symPeriod)}\n`;
        cards += `V_q_${node.id} ${nQ} 0 ${buildSymbolPwl(qVals, symPeriod)}\n`;
        const w = fmtNum(TWO_PI * fc);
        cards += `B_rf_${node.id} ${nSig} ${gndNet} V = ${fmtNum(voc)} * (V(${nI}) * cos(${w} * time) - V(${nQ}) * sin(${w} * time))\n`;
      }
    } else if (mode === 'multi') {
      const rawStations = Array.isArray(d.stations) ? (d.stations as RfStation[]) : [];
      const stations: RfStation[] = rawStations.length > 0
        ? rawStations
        : [{ freqHz: fc, levelDbm, mode: 'am', modFreqHz, modDepth }];
      let prevNet = gndNet;
      stations.forEach((st, idx) => {
        const nextNet = idx === stations.length - 1 ? nSig : `int_rfst_${node.id}_${idx}`;
        const stFc = Number.isFinite(st.freqHz) && st.freqHz > 0 ? st.freqHz : fc;
        const stDbm = Number.isFinite(st.levelDbm) ? st.levelDbm : levelDbm;
        const stVoc = dbmToVocPeak(stDbm, rs);
        const stMode = st.mode ?? 'cw';
        const stMf = st.modFreqHz ?? modFreqHz;
        const stMd = st.modDepth ?? modDepth;
        const stDev = st.freqDevHz ?? freqDevHz;
        const stAc = idx === 0 ? acDrive : '';
        cards += emitSingleTone(`rf_${node.id}_${idx}`, nextNet, prevNet, stMode, stFc, stVoc, stMf, stMd, stDev, stAc);
        prevNet = nextNet;
      });
    } else {
      cards += emitSingleTone(`rf_${node.id}`, nSig, gndNet, 'cw', fc, voc, modFreqHz, 0, 0, acDrive);
    }

    // Series AC injection when the active generator is a B-source
    let afterSigNet = nSig;
    if (usesBSource && acDrive) {
      const nAc = `int_rfac_${node.id}`;
      cards += `V_rfac_${node.id} ${nAc} ${nSig} DC 0${acDrive}\n`;
      afterSigNet = nAc;
    }

    // Optional band-limited thermal/channel noise floor via TRNOISE
    const explicitNoiseVrms = numParam(d, 'noiseVrms', 0);
    const hasNoiseFloor = d.noiseFloorDbmHz !== undefined && d.noiseFloorDbmHz !== null && d.noiseFloorDbmHz !== '';
    const noiseFloorDbmHz = numParam(d, 'noiseFloorDbmHz', -174);
    const noiseEnabled = d.noiseEnabled !== false && (explicitNoiseVrms > 0 || (hasNoiseFloor && noiseFloorDbmHz > -200));

    if (noiseEnabled) {
      // Sample interval matched to carrier Nyquist (at least 4x fc)
      const nt = Math.max(1e-12, Math.min(1 / (4 * fc), length > 0 ? length / 100 : 1 / (4 * fc)));
      const noiseBw = 1 / (2 * nt);
      const na = explicitNoiseVrms > 0
        ? explicitNoiseVrms
        : noiseFloorToVrms(noiseFloorDbmHz, rs, noiseBw);
      if (na > 1e-15) {
        cards += `V_noise_${node.id} ${nNoise} ${afterSigNet} TRNOISE(${fmtNum(na)} ${fmtNum(nt)} 0 0)\n`;
        cards += `R_src_${node.id} ${nNoise} ${outNet} ${fmtNum(rs)}\n`;
      } else {
        cards += `R_src_${node.id} ${afterSigNet} ${outNet} ${fmtNum(rs)}\n`;
      }
    } else {
      cards += `R_src_${node.id} ${afterSigNet} ${outNet} ${fmtNum(rs)}\n`;
    }

    return cards;
  },
  timeVarying: () => true,
};
