import type { PartEmitter } from '../part';
import { numParam } from '../params';

/**
 * Analog Multiplier / RF Mixer (`rf_mixer`).
 * Terminals: `rf_in`, `lo_in`, `if_out`, `gnd`.
 * Computes V(if_out) = gain * (V(rf_in) - V(gnd)) * (V(lo_in) - V(gnd)) behind
 * configurable port impedances (default 50 Ω) and conversion loss (default 6 dB).
 */
export const rfMixer: PartEmitter = {
  emit: (node, { net }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const convLossDb = numParam(d, 'conversionLossDb', 6);
    const portZ = Math.max(1, numParam(d, 'portImpedanceOhm', 50));
    // Conversion gain (linear voltage ratio; 6 dB loss => 0.5, multiplied by 2 for open-circuit behind Zout)
    const gain = 2 * Math.pow(10, -convLossDb / 20);
    const fmt = (v: number) => Number(v.toPrecision(6)).toString();
    const rf = net('rf_in');
    const lo = net('lo_in');
    const ifOut = net('if_out');
    const gnd = net('gnd');
    const nInt = `int_mix_${node.id}`;
    return `R_mixrf_${node.id} ${rf} ${gnd} ${fmt(portZ)}\n`
      + `R_mixlo_${node.id} ${lo} ${gnd} ${fmt(portZ)}\n`
      + `B_mix_${node.id} ${nInt} ${gnd} V = ${fmt(gain)} * (V(${rf}) - V(${gnd})) * (V(${lo}) - V(${gnd}))\n`
      + `R_mixif_${node.id} ${nInt} ${ifOut} ${fmt(portZ)}\n`;
  },
};
