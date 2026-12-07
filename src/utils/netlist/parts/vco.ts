import type { PartEmitter } from '../part';
import { numParam } from '../params';

const fmt = (v: number) => Number(v.toPrecision(6)).toString();
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

/**
 * Voltage-Controlled Oscillator (`vco`).
 * Terminals: `vctrl`, `out`, `gnd`.
 * Integrates instantaneous frequency f = clamp(fCenter + kvco * V(vctrl, gnd), fMin, fMax)
 * using a 1uF phase-integrator capacitor with smooth startup gating for clean DC OP convergence.
 */
export const vco: PartEmitter = {
  emit: (node, { net }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const fCenter = Math.max(0.1, numParam(d, 'fCenter', 1000));
    const kvco = numParam(d, 'kvco', 500);
    const fMin = Math.max(0.1, numParam(d, 'fMin', 10));
    const fMax = Math.max(fMin + 1, numParam(d, 'fMax', 100000));
    const waveform = d.vcoWaveform === 'square' ? 'square' : 'sine';
    const amplitude = numParam(d, 'amplitude', 2.5);
    const dcOffset = numParam(d, 'dcOffset', 2.5);

    const id = safeId(node.id);
    const vctrl = net('vctrl');
    const out = net('out');
    const gnd = net('gnd');

    const nFreq = `int_vcof_${id}`;
    const nPhi = `int_vcop_${id}`;
    const nOut = `int_vcoo_${id}`;

    // Smooth C-infinity clamp of f_raw to [fMin, fMax]
    const fRaw = `(${fmt(fCenter)} + (${fmt(kvco)}) * (V(${vctrl}) - V(${gnd})))`;
    const fLo = `(${fmt(fMin)} + 0.5 * ((${fRaw} - ${fmt(fMin)}) + sqrt((${fRaw} - ${fmt(fMin)})^2 + 1e-4)))`;
    const fClamped = `(${fmt(fMax)} - 0.5 * ((${fmt(fMax)} - ${fLo}) + sqrt((${fmt(fMax)} - ${fLo})^2 + 1e-4)))`;

    const twoPiMicro = fmt(2 * Math.PI * 1e-6);
    const waveExpr = waveform === 'square'
      ? `(${fmt(dcOffset)} + (${fmt(amplitude)}) * tanh(20 * sin(V(${nPhi}))))`
      : `(${fmt(dcOffset)} + (${fmt(amplitude)}) * sin(V(${nPhi})))`;

    return (
      `R_vco_in_${id} ${vctrl} ${gnd} 10MEG\n` +
      `B_vco_f_${id} ${nFreq} 0 V = ${fClamped}\n` +
      `R_vco_f_${id} ${nFreq} 0 1G\n` +
      `B_vco_phi_${id} 0 ${nPhi} I = ${twoPiMicro} * tanh(time / 1e-9) * V(${nFreq})\n` +
      `C_vco_phi_${id} ${nPhi} 0 1u\n` +
      `R_vco_phi_${id} ${nPhi} 0 1G\n` +
      `B_vco_out_${id} ${nOut} ${gnd} V = ${waveExpr}\n` +
      `R_vco_out_${id} ${nOut} ${out} 50\n`
    );
  },
  timeVarying: () => true,
};
