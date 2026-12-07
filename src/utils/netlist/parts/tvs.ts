import type { PartEmitter } from '../part';
import { parseEngValue } from '../../engValue';

/**
 * Transient Voltage Suppressor (TVS) clamping diode:
 * - Unidirectional (`bidirectional !== true`): single low-Rs avalanche diode
 *   clamping reverse surges at `vClamp` and forward-conducting at ~0.7V.
 * - Bidirectional (`bidirectional === true`): two series back-to-back clamping
 *   diodes clamping surges symmetrically at `±vClamp`.
 */
export const tvs: PartEmitter = {
  emit: (node, { net }) => {
    const id = node.id;
    const anode = net('anode');
    const cathode = net('cathode');

    const rawClamp = Number(node.data.vClamp);
    const parsed = Number.isFinite(rawClamp) && rawClamp > 0
      ? rawClamp
      : parseEngValue(String(node.data.label || '5.6V'));
    const vClamp = parsed !== null && parsed > 0 ? parsed : 5.6;
    const bidirectional = Boolean(node.data.bidirectional);

    if (bidirectional) {
      // One diode is forward-biased (~0.65V) while the other breaks down at BV,
      // so set BV = vClamp - 0.65 to clamp symmetrically near ±vClamp.
      const bv = Math.max(0.5, Number((vClamp - 0.65).toFixed(4)));
      const mid = `int_${id}_mid`;
      return (
        `D_${id}_a ${anode} ${mid} TVS_MODEL_${id}\n` +
        `D_${id}_b ${cathode} ${mid} TVS_MODEL_${id}\n` +
        `.model TVS_MODEL_${id} D(IS=1e-11 RS=0.05 BV=${bv} IBV=1e-3)\n`
      );
    }

    return (
      `D_${id} ${anode} ${cathode} TVS_MODEL_${id}\n` +
      `.model TVS_MODEL_${id} D(IS=1e-11 RS=0.05 BV=${vClamp} IBV=1e-3)\n`
    );
  },
};
