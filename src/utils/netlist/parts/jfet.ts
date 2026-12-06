import type { PartEmitter } from '../part';
import { resolveJfetParams } from '../../deviceModels';

const jfet = (polarity: 'njf' | 'pjf'): PartEmitter => ({
  emit: (node, { net }) => {
    const model = `${polarity.toUpperCase()}_MODEL_${node.id}`;
    const { vto, beta, lambda, rd, rs, cgs, cgd } = resolveJfetParams(polarity, node.data);
    return `J_${node.id} ${net('d')} ${net('g')} ${net('s')} ${model}\n`
      + `.model ${model} ${polarity.toUpperCase()}(VTO=${vto} BETA=${beta} LAMBDA=${lambda} RD=${rd} RS=${rs} CGS=${cgs} CGD=${cgd})\n`;
  },
});

export const njf = jfet('njf');
export const pjf = jfet('pjf');
