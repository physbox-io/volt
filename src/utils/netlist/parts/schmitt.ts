import type { PartEmitter } from '../part';
import { numParam } from '../params';

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function fmt(v: number): string {
  return Number(v.toPrecision(6)).toString();
}

/**
 * Schmitt Trigger Inverter (74HC14-style).
 * Terminals:
 *   Left:  `in1`
 *   Right: `out`
 *
 * Uses a native SPICE hysteretic voltage-controlled switch (`SW` with `VT` and `VH`)
 * rather than XSPICE `adc_bridge` (which outputs UNKNOWN between `in_low` and `in_high`)
 * so the inverter holds its previous logic state throughout the hysteresis deadband.
 */
export const schmittInv: PartEmitter = {
  emit: (node, { net }) => {
    const sid = safeId(node.id);
    const in1 = net('in1');
    const out = net('out');
    return `X_${sid} ${in1} ${out} SCHMITT_${sid}\n`;
  },
  library: parts => {
    let lib = '';
    for (const node of parts) {
      const sid = safeId(node.id);
      const d = (node.data ?? {}) as Record<string, unknown>;
      const vdd = Math.max(0.5, numParam(d, 'vdd', 5));
      const rawHi = numParam(d, 'vThresholdHigh', 3.0);
      const rawLo = numParam(d, 'vThresholdLow', 1.5);
      const vHi = Math.max(rawHi, rawLo + 0.02);
      const vLo = Math.min(rawLo, vHi - 0.02);
      const vMid = (vHi + vLo) / 2;
      const vHyst = (vHi - vLo) / 2;
      const halfVdd = vdd / 2;

      lib += `
* Schmitt Trigger Inverter (${node.id}, Vth+=${fmt(vHi)}V, Vth-=${fmt(vLo)}V, VDD=${fmt(vdd)}V)
* Node order: IN1 OUT
.SUBCKT SCHMITT_${sid} in1 out
R_in in1 0 100Meg
V_rail vdd_int 0 DC ${fmt(vdd)}
R_pu vdd_int state 10k
C_state state 0 1p
* Switch closes (pulls state low) when V(in1) > VT+VH, opens when V(in1) < VT-VH
S_hyst state 0 in1 0 SMOD_${sid}
.MODEL SMOD_${sid} SW(VT=${fmt(vMid)} VH=${fmt(vHyst)} RON=10 ROFF=1G)

* Smooth buffered output stage with 50 ohm output impedance
B_out drv 0 V = ${fmt(vdd)} / (1 + exp(-(V(state) - ${fmt(halfVdd)}) / 0.05))
R_out drv out 50
C_out out 0 10p
R_out_g out 0 100Meg
.ENDS SCHMITT_${sid}
`;
    }
    return lib;
  },
};
