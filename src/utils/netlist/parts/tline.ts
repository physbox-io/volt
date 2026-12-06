import type { PartEmitter } from '../part';
import { numParam } from '../params';

/**
 * Lossless transmission line (ngspice `T` element).
 * Supports explicit time delay `td` (seconds) or electrical length
 * `electricalLengthDeg` at reference frequency `refFreqHz` (e.g. 90° quarter-wave).
 */
export const tline: PartEmitter = {
  emit: (node, { net }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const z0 = Math.max(1, numParam(d, 'z0', 50));
    const explicitTd = numParam(d, 'td', 0);
    let td: number;
    if (explicitTd > 0) {
      td = explicitTd;
    } else {
      const deg = numParam(d, 'electricalLengthDeg', 90);
      const refFreq = Math.max(1e3, numParam(d, 'refFreqHz', 100e6));
      td = Math.max(1e-12, (deg / 360) / refFreq);
    }
    const fmt = (v: number) => Number(v.toPrecision(6)).toString();
    return `T_${node.id} ${net('in')} ${net('gnd_in')} ${net('out')} ${net('gnd_out')} Z0=${fmt(z0)} TD=${fmt(td)}\n`;
  },
};
