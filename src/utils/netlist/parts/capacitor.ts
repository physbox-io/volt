import type { PartEmitter } from '../part';
import { spiceValue } from '../values';
import { numParam } from '../params';

export const capacitor: PartEmitter = {
  emit: (node, { net }) => {
    const val = spiceValue(node.data.capacitance, node.data.label, '10u');
    const ic = numParam(node.data, 'ic', NaN);
    const icPart = Number.isFinite(ic) ? ` IC=${ic}` : '';
    const esr = numParam(node.data, 'esr', 0);
    if (esr > 0) {
      const mid = `int_cap_${node.id}`;
      return `R_esr_${node.id} ${net('in')} ${mid} ${esr}\n`
        + `C_${node.id} ${mid} ${net('out')} ${val}${icPart}\n`;
    }
    return `C_${node.id} ${net('in')} ${net('out')} ${val}${icPart}\n`;
  },
};
