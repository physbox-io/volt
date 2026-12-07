import type { PartEmitter } from '../part';
import { numParam } from '../params';

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function fmt(v: number): string {
  return Number(v.toPrecision(6)).toString();
}

/**
 * 8-bit Serial-In Parallel-Out (SIPO) Shift Register (74HC595-style).
 * Terminals:
 *   Left:  `ser`, `srclk`, `rclk`, `rst` (active-high asynchronous reset)
 *   Right: `q0`, `q1`, `q2`, `q3`, `q4`, `q5`, `q6`, `q7`
 */
export const shiftReg: PartEmitter = {
  emit: (node, { net }) => {
    const sid = safeId(node.id);
    const pins = [
      net('ser'),
      net('srclk'),
      net('rclk'),
      net('rst'),
      net('q0'),
      net('q1'),
      net('q2'),
      net('q3'),
      net('q4'),
      net('q5'),
      net('q6'),
      net('q7'),
    ];
    return `X_${sid} ${pins.join(' ')} SHIFTREG_${sid}\n`;
  },
  library: parts => {
    let lib = '';
    for (const node of parts) {
      const sid = safeId(node.id);
      const d = (node.data ?? {}) as Record<string, unknown>;
      const vdd = Math.max(0.5, numParam(d, 'vdd', 5));
      const vLo = fmt(vdd * 0.3);
      const vHi = fmt(vdd * 0.7);
      const vddStr = fmt(vdd);

      const shiftStages = Array.from({ length: 8 }, (_, i) => {
        const src = i === 0 ? 'dser' : `ds${i - 1}`;
        return `A_s${i} ${src} dsrclk NULL drst ds${i} dns${i} dff_${sid}`;
      }).join('\n');

      const latchStages = Array.from({ length: 8 }, (_, i) =>
        `A_l${i} ds${i} drclk NULL drst dl${i} dnl${i} dff_${sid}`
      ).join('\n');

      const outResistors = Array.from({ length: 8 }, (_, i) =>
        `R_q${i} aq${i} q${i} 50\nR_q${i}_g q${i} 0 100Meg`
      ).join('\n');

      lib += `
* 8-bit SIPO Shift Register (${node.id})
* Node order: SER SRCLK RCLK RST Q0 Q1 Q2 Q3 Q4 Q5 Q6 Q7
.SUBCKT SHIFTREG_${sid} ser srclk rclk rst q0 q1 q2 q3 q4 q5 q6 q7
R_ser ser 0 10Meg
R_srclk srclk 0 10Meg
R_rclk rclk 0 10Meg
R_rst rst 0 10Meg

A_in [ser srclk rclk rst] [dser dsrclk drclk drst] adc_${sid}
.model adc_${sid} adc_bridge(in_low=${vLo} in_high=${vHi})

* 8-bit shift chain clocked by SRCLK
${shiftStages}

* 8-bit output storage latch clocked by RCLK
${latchStages}

.model dff_${sid} d_dff(clk_delay=5n reset_delay=5n ic=0 rise_delay=2n fall_delay=2n)

A_out [dl0 dl1 dl2 dl3 dl4 dl5 dl6 dl7] [aq0 aq1 aq2 aq3 aq4 aq5 aq6 aq7] dac_${sid}
.model dac_${sid} dac_bridge(out_low=0 out_high=${vddStr} out_undef=0 t_rise=5n t_fall=5n)

${outResistors}
.ENDS SHIFTREG_${sid}
`;
    }
    return lib;
  },
};
