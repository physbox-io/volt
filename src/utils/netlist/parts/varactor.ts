import type { PartEmitter } from '../part';
import { resolveVaractorParams } from '../../deviceModels';

export const varactor: PartEmitter = {
  emit: (node, { net }) => {
    const { cjo, vj, m, rs, is } = resolveVaractorParams(node.data);
    const model = `VARACTOR_${node.id}`;
    return `D_${node.id} ${net('anode')} ${net('cathode')} ${model}\n`
      + `.model ${model} D(IS=${is} RS=${rs} CJO=${cjo} VJ=${vj} M=${m})\n`;
  },
};
