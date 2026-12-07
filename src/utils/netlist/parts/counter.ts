import type { PartEmitter } from '../part';
import { numParam } from '../params';

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function fmt(v: number): string {
  return Number(v.toPrecision(6)).toString();
}

/**
 * 4-bit Synchronous Binary / Decade Counter (74HC161 / CD4017-style).
 * Terminals:
 *   Left:  `clk`, `rst` (active-high asynchronous reset)
 *   Right: `q0`, `q1`, `q2`, `q3`, `rco` (terminal count = modulus - 1)
 */
export const counter: PartEmitter = {
  emit: (node, { net }) => {
    const sid = safeId(node.id);
    const clk = net('clk');
    const rst = net('rst');
    const q0 = net('q0');
    const q1 = net('q1');
    const q2 = net('q2');
    const q3 = net('q3');
    const rco = net('rco');
    return `X_${sid} ${clk} ${rst} ${q0} ${q1} ${q2} ${q3} ${rco} COUNTER_${sid}\n`;
  },
  library: parts => {
    let lib = '';
    for (const node of parts) {
      const sid = safeId(node.id);
      const d = (node.data ?? {}) as Record<string, unknown>;
      const rawMod = Math.round(numParam(d, 'modulus', 16));
      const modulus = Math.max(2, Math.min(16, rawMod));
      const vdd = Math.max(0.5, numParam(d, 'vdd', 5));
      const vLo = fmt(vdd * 0.3);
      const vHi = fmt(vdd * 0.7);
      const vddStr = fmt(vdd);

      // Terminal count pattern: (modulus - 1) in 4-bit binary
      const tcVal = modulus - 1;
      const tcLits = [0, 1, 2, 3].map(b => (((tcVal >> b) & 1) ? `dq${b}` : `dnq${b}`)).join(' ');

      lib += `
* 4-bit Synchronous Modulo-${modulus} Counter (${node.id})
* Node order: CLK RST Q0 Q1 Q2 Q3 RCO
.SUBCKT COUNTER_${sid} clk rst q0 q1 q2 q3 rco
R_clk clk 0 10Meg
R_rst rst 0 10Meg

A_in [clk rst] [dclk drst] adc_${sid}
.model adc_${sid} adc_bridge(in_low=${vLo} in_high=${vHi})

* Next-state binary increment logic
A_inc1 [dq0 dq1] inc1 xor_${sid}
A_c1 [dq0 dq1] c1 and_${sid}
A_inc2 [c1 dq2] inc2 xor_${sid}
A_c2 [c1 dq2] c2 and_${sid}
A_inc3 [c2 dq3] inc3 xor_${sid}

* Terminal count (count == ${tcVal}) and synchronous rollover to 0
A_tc [${tcLits}] dtc and_${sid}
A_ntc dtc dntc inv_${sid}
A_d0 [dnq0 dntc] d0 and_${sid}
A_d1 [inc1 dntc] d1 and_${sid}
A_d2 [inc2 dntc] d2 and_${sid}
A_d3 [inc3 dntc] d3 and_${sid}

* 4 synchronous D flip-flops with active-high async reset
A_ff0 d0 dclk NULL drst dq0 dnq0 dff_${sid}
A_ff1 d1 dclk NULL drst dq1 dnq1 dff_${sid}
A_ff2 d2 dclk NULL drst dq2 dnq2 dff_${sid}
A_ff3 d3 dclk NULL drst dq3 dnq3 dff_${sid}

.model xor_${sid} d_xor(rise_delay=1n fall_delay=1n)
.model and_${sid} d_and(rise_delay=1n fall_delay=1n)
.model inv_${sid} d_inverter(rise_delay=1n fall_delay=1n)
.model dff_${sid} d_dff(clk_delay=5n reset_delay=5n ic=0 rise_delay=2n fall_delay=2n)

A_out [dq0 dq1 dq2 dq3 dtc] [aq0 aq1 aq2 aq3 arco] dac_${sid}
.model dac_${sid} dac_bridge(out_low=0 out_high=${vddStr} out_undef=0 t_rise=5n t_fall=5n)

R_q0 aq0 q0 50
R_q1 aq1 q1 50
R_q2 aq2 q2 50
R_q3 aq3 q3 50
R_rco arco rco 50
R_q0_g q0 0 100Meg
R_q1_g q1 0 100Meg
R_q2_g q2 0 100Meg
R_q3_g q3 0 100Meg
R_rco_g rco 0 100Meg
.ENDS COUNTER_${sid}
`;
    }
    return lib;
  },
};
