import type { PartEmitter } from '../part';
import { numParam } from '../params';

/**
 * Phototransistor optocoupler (e.g. PC817, 4N25):
 * - Input LED between `anode` and `cathode` with a 0V sense source measuring
 *   forward LED current `I(V_opto_sense_<id>)`.
 * - Galvanically isolated output behavioral current source sinking
 *   `CTR * max(0, I_led) * tanh(max(0, Vce) / 0.2)` from `collector` to `emitter`,
 *   modeling saturation near Vce = 0 and blocking reverse conduction.
 */
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

export const optocoupler: PartEmitter = {
  emit: (node, { net }) => {
    const id = safeId(node.id);
    const anode = net('anode');
    const cathode = net('cathode');
    const collector = net('collector');
    const emitter = net('emitter');

    const ctrPct = Math.max(1, numParam(node.data, 'ctr', 100));
    const ctr = ctrPct / 100;
    const vLed = Math.max(0.4, numParam(node.data, 'vLed', 1.2));
    // At ~10mA with IS=1e-14, Vt*ln(1e-2/1e-14) ≈ 0.714V; scale N to match vLed.
    const nCoeff = Number((vLed / 0.714).toFixed(4));
    const anInt = `int_${id}_an`;
    const vSense = `V_opto_sense_${id}`;

    return (
      `${vSense} ${anode} ${anInt} DC 0\n` +
      `D_opto_${id} ${anInt} ${cathode} OPTO_LED_${id}\n` +
      `.model OPTO_LED_${id} D(IS=1e-14 RS=2 N=${nCoeff})\n` +
      `B_opto_${id} ${collector} ${emitter} I = ${ctr} * (I(${vSense}) > 0 ? I(${vSense}) : 0) * (V(${collector}, ${emitter}) > 0 ? tanh(V(${collector}, ${emitter}) / 0.2) : 0)\n` +
      `R_opto_ce_${id} ${collector} ${emitter} 100MEG\n`
    );
  },
};
