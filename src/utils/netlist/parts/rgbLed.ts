import type { PartEmitter } from '../part';

const RGB_CHANNELS: { id: 'r' | 'g' | 'b'; vf: number }[] = [
  { id: 'r', vf: 2.0 },
  { id: 'g', vf: 3.0 },
  { id: 'b', vf: 3.2 },
];

const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

export const rgbLed: PartEmitter = {
  emit: (node, { net }) => {
    const id = safeId(node.id);
    const isCommonAnode = node.data.common === 'anode';
    const commonNet = net('common');

    let cards = '';
    for (const ch of RGB_CHANNELS) {
      const chNet = net(ch.id);
      const intNode = `int_rgb_${id}_${ch.id}`;
      const modelName = `RGB_LED_${id}_${ch.id}`;
      const nCoeff = ch.vf / 1.2;

      if (isCommonAnode) {
        // Common anode -> 1-ohm sense resistor -> diode -> channel cathode
        cards += `R_ammeter_${id}_${ch.id} ${commonNet} ${intNode} 1\n`;
        cards += `D_${id}_${ch.id} ${intNode} ${chNet} ${modelName}\n`;
      } else {
        // Channel anode -> 1-ohm sense resistor -> diode -> common cathode
        cards += `R_ammeter_${id}_${ch.id} ${chNet} ${intNode} 1\n`;
        cards += `D_${id}_${ch.id} ${intNode} ${commonNet} ${modelName}\n`;
      }
      cards += `.model ${modelName} D(IS=1e-22 RS=5 N=${nCoeff.toFixed(4)})\n`;
    }
    return cards;
  },
};
