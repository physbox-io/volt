import type { PartEmitter } from '../part';
import { numParam } from '../params';

export const PIEZO_DEFAULTS = {
  resonantFreq: 2700,
  capacitanceNf: 20,
  vThreshold: 2.5,
  tapVoltage: 3,
  tapTimeMs: 10,
  vibrationFreq: 200,
  q: 20,
};

/** Compute the Butterworth-Van Dyke (BVD) equivalent circuit values for a passive piezo. */
export function computeBvdParams(resonantFreqHz: number, capacitanceNf: number, q = PIEZO_DEFAULTS.q) {
  const fRes = Math.max(50, resonantFreqHz);
  const cp = Math.max(0.1, capacitanceNf) * 1e-9;
  const cm = cp / 10;
  const w0 = 2 * Math.PI * fRes;
  const lm = 1 / (w0 * w0 * cm);
  const rm = (w0 * lm) / Math.max(1, q);
  return { fRes, cp, cm, lm, rm };
}

const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

export const piezo: PartEmitter = {
  emit: (node, { net, time }) => {
    const id = safeId(node.id);
    const data = node.data as Record<string, unknown>;
    const p = net('pos');
    const n = net('neg');

    if (data.piezoMode === 'active') {
      const vThresh = Math.max(0.1, numParam(data, 'vThreshold', PIEZO_DEFAULTS.vThreshold));
      // Polarized buzzer current (~15 mA at 3V, ~25 mA at 5V) when V(pos, neg) >= vThreshold + DC shunt.
      let cards = `B_piezo_${id} ${p} ${n} I = (V(${p}, ${n}) / 200) * 0.5 * (1 + tanh((V(${p}, ${n}) - ${vThresh}) * 6))\n`;
      cards += `R_piezo_shunt_${id} ${p} ${n} 10Meg\n`;
      return cards;
    }

    // Passive mode: Butterworth-Van Dyke (BVD) equivalent circuit.
    const fRes = numParam(data, 'resonantFreq', PIEZO_DEFAULTS.resonantFreq);
    const cpNf = numParam(data, 'capacitanceNf', PIEZO_DEFAULTS.capacitanceNf);
    const { fRes: clampedFRes, cp, cm, lm, rm } = computeBvdParams(fRes, cpNf);

    let cards = '';
    // Static parallel capacitance + 10M DC convergence shunt.
    cards += `C_piezo_p_${id} ${p} ${n} ${cp.toExponential(6)}\n`;
    cards += `R_piezo_shunt_${id} ${p} ${n} 10Meg\n`;

    // Series motional branch: Rm - Lm - Cm (+ optional mechanical sensor source).
    cards += `R_piezo_m_${id} ${p} int_${id}_m1 ${rm.toPrecision(6)}\n`;
    cards += `L_piezo_m_${id} int_${id}_m1 int_${id}_m2 ${lm.toExponential(6)}\n`;

    const sensorMode = data.sensorMode;
    if (sensorMode === 'tap') {
      const tapVoltage = Math.max(0, numParam(data, 'tapVoltage', PIEZO_DEFAULTS.tapVoltage));
      const tapTimeMs = Math.max(0, numParam(data, 'tapTimeMs', PIEZO_DEFAULTS.tapTimeMs));
      if (time > tapTimeMs / 1000 + 0.05) {
        // Tap impulse has already completed in an earlier slice; omit to avoid re-triggering.
        cards += `C_piezo_m_${id} int_${id}_m2 ${n} ${cm.toExponential(6)}\n`;
      } else {
        const td = Math.max(0, tapTimeMs / 1000 - time);
        // Damped sinusoidal mechanical impulse at the element's resonance.
        const theta = clampedFRes * 0.45;
        cards += `C_piezo_m_${id} int_${id}_m2 int_${id}_m3 ${cm.toExponential(6)}\n`;
        cards += `V_piezo_mech_${id} int_${id}_m3 ${n} SIN(0 ${tapVoltage} ${clampedFRes} ${td.toExponential(6)} ${theta.toPrecision(6)})\n`;
      }
    } else if (sensorMode === 'vibration') {
      const tapVoltage = Math.max(0, numParam(data, 'tapVoltage', PIEZO_DEFAULTS.tapVoltage));
      const vibFreq = Math.max(1, numParam(data, 'vibrationFreq', PIEZO_DEFAULTS.vibrationFreq));
      // Scale source by (1 + Cp/Cm) = 11 so low-frequency capacitive voltage division
      // produces ~tapVoltage open-circuit across pos-neg.
      const vMech = tapVoltage * (1 + cp / cm);
      const phaseDeg = ((time * vibFreq) % 1) * 360;
      cards += `C_piezo_m_${id} int_${id}_m2 int_${id}_m3 ${cm.toExponential(6)}\n`;
      cards += `V_piezo_mech_${id} int_${id}_m3 ${n} SIN(0 ${vMech.toPrecision(6)} ${vibFreq} 0 0 ${phaseDeg.toFixed(3)})\n`;
    } else {
      cards += `C_piezo_m_${id} int_${id}_m2 ${n} ${cm.toExponential(6)}\n`;
    }

    return cards;
  },
  audio: () => true,
  timeVarying: node =>
    node.data.piezoMode !== 'active' &&
    (node.data.sensorMode === 'tap' || node.data.sensorMode === 'vibration'),
};
