import type { PartEmitter } from '../part';
import { numParam } from '../params';

const fmt = (v: number) => Number(v.toPrecision(6)).toString();
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

function resolveOutputStage(data: Record<string, unknown>): 'open-collector' | 'push-pull' {
  if (data.outputStage === 'open-collector' || data.outputStage === 'push-pull') {
    return data.outputStage;
  }
  const model = typeof data.model === 'string' ? data.model.toLowerCase() : 'lm393';
  if (model === 'tlv3501' || model === 'ideal') return 'push-pull';
  return 'open-collector';
}

/**
 * Voltage Comparator (`comparator`).
 * Terminals: `in_pos`, `in_neg`, `vcc`, `vee`, `out`.
 *
 * - `'open-collector'` (LM393/LM339): pulls `out` low to `vee` (RON=20Ω) when
 *   V(in_pos) < V(in_neg), and releases to High-Z (ROFF=10MΩ) when V(in_pos) > V(in_neg).
 * - `'push-pull'` (TLV3501/Ideal): drives `out` rail-to-rail between `vee` and `vcc`
 *   (defaulting to 0V..vHigh if rails are left unconnected) through 50Ω.
 */
export const comparator: PartEmitter = {
  emit: (node, { net }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const stage = resolveOutputStage(d);
    const vHigh = numParam(d, 'vHigh', 5);

    const id = safeId(node.id);
    const inPos = net('in_pos');
    const inNeg = net('in_neg');
    const vcc = net('vcc');
    const vee = net('vee');
    const out = net('out');
    const veeSink = vee.startsWith('NC_') ? '0' : vee;

    const nVccDef = `int_cmpvcc_${id}`;
    let cards =
      `R_cmp_in_${id} ${inPos} ${inNeg} 10MEG\n` +
      `R_cmp_ip_${id} ${inPos} 0 100MEG\n` +
      `R_cmp_im_${id} ${inNeg} 0 100MEG\n` +
      `R_cmp_vee_${id} ${vee} 0 100MEG\n` +
      `V_cmp_vccdef_${id} ${nVccDef} 0 DC ${fmt(vHigh)}\n` +
      `R_cmp_vccdef_${id} ${nVccDef} ${vcc} 100MEG\n`;

    if (stage === 'open-collector') {
      // Switch closes (pulls out to vee, or ground if vee is unconnected) when V(in_neg) - V(in_pos) > VH
      cards += `S_cmp_${id} ${out} ${veeSink} ${inNeg} ${inPos} SW_CMP_${id}\n`;
    } else {
      // Push-pull stage with switch-based hysteresis driving rail-to-rail buffer
      const nOne = `int_cmp1_${id}`;
      const nDig = `int_cmpd_${id}`;
      const nOut = `int_cmpo_${id}`;
      cards +=
        `V_cmp_1_${id} ${nOne} 0 DC 1\n` +
        `R_cmp_pu_${id} ${nOne} ${nDig} 1k\n` +
        `C_cmp_dig_${id} ${nDig} 0 10p\n` +
        `S_cmp_${id} ${nDig} 0 ${inNeg} ${inPos} SW_CMP_${id}\n` +
        `B_cmp_out_${id} ${nOut} 0 V = V(${vee}) + (V(${vcc}) - V(${vee})) * (0.5 + 0.5 * tanh(20 * (V(${nDig}) - 0.5)))\n` +
        `R_cmp_out_${id} ${nOut} ${out} 50\n`;
    }

    return cards;
  },
  library: parts => {
    let lib = '';
    for (const node of parts) {
      const d = (node.data ?? {}) as Record<string, unknown>;
      const stage = resolveOutputStage(d);
      const hystV = Math.max(0.0001, numParam(d, 'hysteresisMv', 5) * 1e-3);
      const vh = hystV / 2;
      const id = safeId(node.id);
      const ron = stage === 'open-collector' ? '20' : '1';
      lib += `.model SW_CMP_${id} sw(vt=0 vh=${fmt(vh)} ron=${ron} roff=10MEG)\n`;
    }
    return lib;
  },
};
