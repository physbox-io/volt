import type { PartEmitter } from '../part';
import { numParam } from '../params';

const fmt = (v: number) => Number(v.toPrecision(6)).toString();
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

/**
 * Analog Switch (`analog_switch`, e.g., CD4066 / 74HC4066).
 * Terminals: `in`, `out`, `ctrl`, `gnd`.
 * Voltage-controlled bilateral switch between `in` and `out`, controlled by V(ctrl, gnd).
 */
export const analogSwitch: PartEmitter = {
  emit: (node, { net }) => {
    const id = safeId(node.id);
    const pinIn = net('in');
    const pinOut = net('out');
    const ctrl = net('ctrl');
    const gnd = net('gnd');

    return (
      `R_asw_ctrl_${id} ${ctrl} ${gnd} 10MEG\n` +
      `S_asw_${id} ${pinIn} ${pinOut} ${ctrl} ${gnd} SW_ASW_${id}\n`
    );
  },
  library: parts => {
    let lib = '';
    for (const node of parts) {
      const d = (node.data ?? {}) as Record<string, unknown>;
      const rOn = Math.max(0.01, numParam(d, 'rOn', 50));
      const rOff = Math.max(1e3, numParam(d, 'rOff', 1e9));
      const vThreshold = numParam(d, 'vThreshold', 2.5);
      const id = safeId(node.id);
      lib += `.model SW_ASW_${id} sw(vt=${fmt(vThreshold)} vh=0.1 ron=${fmt(rOn)} roff=${fmt(rOff)})\n`;
    }
    return lib;
  },
};
