import type { PartEmitter } from '../part';
import { numParam } from '../params';

export const PHOTODIODE_DEFAULTS = {
  lightLevel: 0.5,
  lightSensitivity: 100, // uA at lightLevel = 1
  darkCurrentNa: 10, // nA
};

export const photodiode: PartEmitter = {
  emit: (node, { net }) => {
    const id = node.id;
    const data = node.data as Record<string, unknown>;
    const anode = net('anode');
    const cathode = net('cathode');

    const rawLight = numParam(data, 'lightLevel', PHOTODIODE_DEFAULTS.lightLevel);
    const lightLevel = Math.max(0, Math.min(1, rawLight));
    const sensitivityUa = Math.max(0, numParam(data, 'lightSensitivity', PHOTODIODE_DEFAULTS.lightSensitivity));
    const darkCurrentNa = Math.max(0, numParam(data, 'darkCurrentNa', PHOTODIODE_DEFAULTS.darkCurrentNa));

    const photoCurrentA = lightLevel * sensitivityUa * 1e-6 + darkCurrentNa * 1e-9;

    // Standard silicon junction diode + reverse photocurrent (cathode -> anode) + shunt for DC convergence.
    let cards = `D_pd_${id} ${anode} ${cathode} PD_MODEL_${id}\n`;
    cards += `.model PD_MODEL_${id} D(IS=1e-14 N=1.0 RS=10 CJO=10p)\n`;
    cards += `I_photo_${id} ${cathode} ${anode} DC ${photoCurrentA.toExponential(6)}\n`;
    cards += `R_pd_shunt_${id} ${anode} ${cathode} 1G\n`;
    return cards;
  },
};
