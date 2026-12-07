import type { PartEmitter } from '../part';
import { numParam } from '../params';

const fmt = (v: number) => Number(v.toPrecision(6)).toString();
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

export const VREG_PRESETS: Record<string, { vOut: number; vDropout: number; iLimit: number; label: string }> = {
  '7805': { vOut: 5.0, vDropout: 2.0, iLimit: 1.0, label: '7805' },
  '7812': { vOut: 12.0, vDropout: 2.0, iLimit: 1.0, label: '7812' },
  ams1117_3v3: { vOut: 3.3, vDropout: 1.1, iLimit: 1.0, label: 'AMS1117-3.3' },
  lm317: { vOut: 1.25, vDropout: 2.0, iLimit: 1.5, label: 'LM317' },
};

/**
 * Linear Voltage Regulator (`vreg`).
 * Terminals: `in`, `out`, `gnd` (acts as ADJ pin for LM317).
 *
 * Behavioral 3-pin pass regulator:
 * - V_target = min(vOut, max(0, V(in, gnd) - vDropout)) (smooth C-infinity clamp)
 * - Output impedance 0.05Ω with smooth current limiting above `iLimit`
 * - Quiescent ground current ~5mA when powered
 * - Input current equals load current + quiescent current (KCL-accurate)
 */
export const vreg: PartEmitter = {
  emit: (node, { net }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const model = typeof d.regModel === 'string' ? d.regModel : '7805';
    const preset = VREG_PRESETS[model] ?? VREG_PRESETS['7805'];
    const vOut = Math.max(0.1, numParam(d, 'vOut', preset.vOut));
    const vDropout = Math.max(0, numParam(d, 'vDropout', preset.vDropout));
    const iLimit = Math.max(0.01, numParam(d, 'iLimit', preset.iLimit));

    const id = safeId(node.id);
    const pinIn = net('in');
    const pinOut = net('out');
    const pinGnd = net('gnd');

    const nHead = `int_vrh_${id}`;
    const nReg = `int_vrr_${id}`;
    const nInt = `int_vri_${id}`;
    const nSense = `int_vrs_${id}`;

    const vInGnd = `(V(${pinIn}) - V(${pinGnd}))`;
    const headExpr = `0.5 * ((${vInGnd} - ${fmt(vDropout)}) + sqrt((${vInGnd} - ${fmt(vDropout)})^2 + 1e-4))`;
    const regExpr = `0.5 * (${fmt(vOut)} + V(${nHead}) - sqrt((${fmt(vOut)} - V(${nHead}))^2 + 1e-4))`;
    const iLoadPos = `0.5 * (I(V_vreg_s_${id}) + sqrt(I(V_vreg_s_${id})^2 + 1e-12))`;
    const iOver = `0.5 * ((I(V_vreg_s_${id}) - ${fmt(iLimit)}) + sqrt((I(V_vreg_s_${id}) - ${fmt(iLimit)})^2 + 1e-6))`;
    const iqBase = model === 'lm317' ? 50e-6 : 5e-3;
    const iQuiescent = `${fmt(iqBase)} * 0.5 * (1 + tanh(2 * (${vInGnd} - 1)))`;
    const vDroop = `(V(${nReg}) - 100 * (${iOver}))`;
    const vClamped = `0.5 * (${vDroop} + sqrt((${vDroop})^2 + 1e-6))`;

    return (
      `R_vreg_bleed_${id} ${pinIn} ${pinGnd} 100MEG\n` +
      `B_vreg_h_${id} ${nHead} 0 V = ${headExpr}\n` +
      `R_vreg_h_${id} ${nHead} 0 1G\n` +
      `B_vreg_r_${id} ${nReg} 0 V = ${regExpr}\n` +
      `R_vreg_r_${id} ${nReg} 0 1G\n` +
      `B_vreg_v_${id} ${nInt} ${pinGnd} V = ${vClamped}\n` +
      `V_vreg_s_${id} ${nInt} ${nSense} DC 0\n` +
      `R_vreg_out_${id} ${nSense} ${pinOut} 0.05\n` +
      `B_vreg_iin_${id} ${pinIn} ${pinGnd} I = ${iQuiescent} + ${iLoadPos}\n`
    );
  },
};
