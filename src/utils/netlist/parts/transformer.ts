import type { PartEmitter } from '../part';
import { spiceValue } from '../values';
import { numParam } from '../params';
import { parseEngValue } from '../../engValue';
import { inductorIc } from '../../simState';

export const transformer: PartEmitter = {
  emit: (node, { net, initialConditions }) => {
    const lpri = spiceValue(node.data.l_pri, node.data.l_pri_label, '10mH');
    const lsec = spiceValue(node.data.l_sec, node.data.l_sec_label, '10mH');
    const rawK = numParam(node.data, 'k', 0.99);
    const k = Math.max(0.001, Math.min(0.9999, rawK));
    const rPri = Math.max(1e-4, numParam(node.data, 'r_pri', numParam(node.data, 'dcr', 0.1)));
    const rSec = Math.max(1e-4, numParam(node.data, 'r_sec', numParam(node.data, 'dcr', 0.1)));
    const p1 = net('p1');
    const p2 = net('p2');
    const s1 = net('s1');
    const s2 = net('s2');

    if (node.data?.centerTapped) {
      const ct = net('ct');
      // Split secondary into two coupled half-windings (L_half = L_sec / 4 so series total = L_sec)
      const lSecNum = parseEngValue(lsec) ?? 10e-3;
      const lHalf = `${Number((lSecNum / 4).toPrecision(6))}`;
      const rHalf = Math.max(1e-4, rSec / 2);
      return `R_pri_${node.id} ${p1} int_pri_${node.id} ${rPri}\n`
        + `L_pri_${node.id} int_pri_${node.id} ${p2} ${lpri}${inductorIc(initialConditions, `L_pri_${node.id}`)}\n`
        + `R_sec1_${node.id} ${s1} int_sec1_${node.id} ${rHalf}\n`
        + `L_sec1_${node.id} int_sec1_${node.id} ${ct} ${lHalf}${inductorIc(initialConditions, `L_sec1_${node.id}`)}\n`
        + `R_sec2_${node.id} ${ct} int_sec2_${node.id} ${rHalf}\n`
        + `L_sec2_${node.id} int_sec2_${node.id} ${s2} ${lHalf}${inductorIc(initialConditions, `L_sec2_${node.id}`)}\n`
        + `K_${node.id}_1 L_pri_${node.id} L_sec1_${node.id} ${k}\n`
        + `K_${node.id}_2 L_pri_${node.id} L_sec2_${node.id} ${k}\n`
        + `K_${node.id}_3 L_sec1_${node.id} L_sec2_${node.id} ${k}\n`;
    }

    // Small winding resistance prevents DC voltage-source/inductor singular matrix
    // when an ideal voltage or AC source is connected directly across the primary.
    return `R_pri_${node.id} ${p1} int_pri_${node.id} ${rPri}\n`
      + `L_pri_${node.id} int_pri_${node.id} ${p2} ${lpri}${inductorIc(initialConditions, `L_pri_${node.id}`)}\n`
      + `R_sec_${node.id} ${s1} int_sec_${node.id} ${rSec}\n`
      + `L_sec_${node.id} int_sec_${node.id} ${s2} ${lsec}${inductorIc(initialConditions, `L_sec_${node.id}`)}\n`
      + `K_${node.id} L_pri_${node.id} L_sec_${node.id} ${k}\n`;
  },
};
