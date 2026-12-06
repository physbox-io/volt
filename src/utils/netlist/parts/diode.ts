import type { PartEmitter } from '../part';
import { numParam } from '../params';
import { resolveDiodeParams } from '../../deviceModels';

export const diode: PartEmitter = {
  emit: (node, { net }) => {
    const hasModel = typeof node.data?.model === 'string' && node.data.model !== '' && node.data.model !== 'generic';
    if (hasModel) {
      const { is, rs, n, cjo, tt } = resolveDiodeParams(node.data);
      const extras = [
        cjo && cjo !== '0' ? `CJO=${cjo}` : '',
        tt && tt !== '0' ? `TT=${tt}` : '',
      ].filter(Boolean).join(' ');
      return `D_${node.id} ${net('anode')} ${net('cathode')} DIODE_MODEL_${node.id}\n`
        + `.model DIODE_MODEL_${node.id} D(IS=${is} RS=${rs} N=${n}${extras ? ` ${extras}` : ''})\n`;
    }
    const rawDrop = numParam(node.data, 'v_drop', 0.7);
    const v_drop = rawDrop > 0 ? Math.max(0.05, rawDrop) : 0.7;
    const n_coeff = v_drop / 0.7;
    return `D_${node.id} ${net('anode')} ${net('cathode')} DIODE_MODEL_${node.id}\n`
      + `.model DIODE_MODEL_${node.id} D(IS=1e-14 RS=0.1 N=${n_coeff})\n`;
  },
};
