import type { PartEmitter } from '../part';
import { spiceValue } from '../values';
import { numParam } from '../params';
import { inductorIc } from '../../simState';

export const inductor: PartEmitter = {
  emit: (node, { net, initialConditions }) => {
    const val = spiceValue(node.data.inductance, node.data.label, '100u');
    const carriedIc = inductorIc(initialConditions, `L_${node.id}`);
    const explicitIc = numParam(node.data, 'ic', NaN);
    const icPart = carriedIc || (Number.isFinite(explicitIc) ? ` IC=${explicitIc}` : '');
    const dcr = numParam(node.data, 'dcr', 0) || numParam(node.data, 'esr', 0);
    if (dcr > 0) {
      const mid = `int_ind_${node.id}`;
      return `R_dcr_${node.id} ${net('in')} ${mid} ${dcr}\n`
        + `L_${node.id} ${mid} ${net('out')} ${val}${icPart}\n`;
    }
    return `L_${node.id} ${net('in')} ${net('out')} ${val}${icPart}\n`;
  },
};
