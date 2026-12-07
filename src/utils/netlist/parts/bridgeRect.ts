import type { PartEmitter } from '../part';
import { numParam } from '../params';

/**
 * Full-wave bridge rectifier (4 silicon diodes):
 * - AC inputs: `ac1`, `ac2`
 * - DC outputs: `pos` (+), `neg` (-)
 */
export const bridgeRect: PartEmitter = {
  emit: (node, { net }) => {
    const id = node.id;
    const ac1 = net('ac1');
    const ac2 = net('ac2');
    const pos = net('pos');
    const neg = net('neg');

    const rawDrop = numParam(node.data, 'v_drop', 0.7);
    const vDrop = rawDrop > 0 ? Math.max(0.05, rawDrop) : 0.7;
    const nCoeff = Number((vDrop / 0.7).toFixed(4));
    const model = `BRIDGE_D_${id}`;

    return (
      `D_br1_${id} ${ac1} ${pos} ${model}\n` +
      `D_br2_${id} ${ac2} ${pos} ${model}\n` +
      `D_br3_${id} ${neg} ${ac1} ${model}\n` +
      `D_br4_${id} ${neg} ${ac2} ${model}\n` +
      `.model ${model} D(IS=1e-14 RS=0.1 N=${nCoeff})\n`
    );
  },
};
