import type { PartEmitter } from '../part';
import { numParam } from '../params';

/**
 * Electromechanical SPDT relay:
 * - Coil between `coil_pos` and `coil_neg` with DC resistance `coilR`.
 * - Behavioral magnitude sensor `|V(coil_pos, coil_neg)|` so either coil
 *   polarity energizes the relay.
 * - Complementary ngspice voltage-controlled switches (`SW`) with hysteresis:
 *   - `com`–`no` closes when `|Vcoil| > vPullIn` and opens below `vDropOut`.
 *   - `com`–`nc` opens when `|Vcoil| > vPullIn` and closes below `vDropOut`.
 */
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

export const relay: PartEmitter = {
  emit: (node, { net }) => {
    const id = safeId(node.id);
    const coilPos = net('coil_pos');
    const coilNeg = net('coil_neg');
    const com = net('com');
    const no = net('no');
    const nc = net('nc');

    const coilR = Math.max(1e-3, numParam(node.data, 'coilR', 100));
    const vPullIn = Math.max(0.1, numParam(node.data, 'vPullIn', 3.5));
    const rawDropOut = numParam(node.data, 'vDropOut', 1.5);
    const vDropOut = Math.max(0, Math.min(vPullIn - 0.05, rawDropOut));
    const contactR = Math.max(1e-4, numParam(node.data, 'contactR', 0.05));

    const vt = (vPullIn + vDropOut) / 2;
    const vh = Math.max(0.01, (vPullIn - vDropOut) / 2);
    const senseNode = `int_${id}_vabs`;

    return (
      `R_coil_${id} ${coilPos} ${coilNeg} ${coilR}\n` +
      `B_rel_sense_${id} ${senseNode} 0 V = abs(V(${coilPos}, ${coilNeg}))\n` +
      `R_rel_sense_${id} ${senseNode} 0 1e6\n` +
      `S_no_${id} ${com} ${no} ${senseNode} 0 RELAY_NO_${id}\n` +
      `.model RELAY_NO_${id} SW(VT=${vt} VH=${vh} RON=${contactR} ROFF=1e9)\n` +
      `S_nc_${id} ${com} ${nc} 0 ${senseNode} RELAY_NC_${id}\n` +
      `.model RELAY_NC_${id} SW(VT=${-vt} VH=${vh} RON=${contactR} ROFF=1e9)\n`
    );
  },
};
