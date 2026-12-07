import type { PartEmitter } from '../part';
import { numParam } from '../params';

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function fmt(v: number): string {
  return Number(v.toPrecision(6)).toString();
}

/**
 * Rising-Edge JK Flip-Flop with active-high asynchronous clear (`clr`).
 * Terminals:
 *   Left:  `j`, `clk`, `k`, `clr`
 *   Right: `q`, `qbar`
 */
export const jkff: PartEmitter = {
  emit: (node, { net }) => {
    const sid = safeId(node.id);
    const j = net('j');
    const clk = net('clk');
    const k = net('k');
    const clr = net('clr');
    const q = net('q');
    const qbar = net('qbar');
    return `X_${sid} ${j} ${clk} ${k} ${clr} ${q} ${qbar} JKFF_${sid}\n`;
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

      lib += `
* Rising-Edge JK Flip-Flop (${node.id})
* Node order: J CLK K CLR Q QBAR
.SUBCKT JKFF_${sid} j clk k clr q qbar
R_j j 0 10Meg
R_clk clk 0 10Meg
R_k k 0 10Meg
R_clr clr 0 10Meg

A_in [j k clk clr] [dj dk dclk dclr] adc_${sid}
.model adc_${sid} adc_bridge(in_low=${vLo} in_high=${vHi})

A_jk dj dk dclk NULL dclr dq dnq jkff_${sid}
.model jkff_${sid} d_jkff(clk_delay=5n reset_delay=5n ic=0 rise_delay=2n fall_delay=2n)

A_out [dq dnq] [aq anq] dac_${sid}
.model dac_${sid} dac_bridge(out_low=0 out_high=${vddStr} out_undef=0 t_rise=5n t_fall=5n)

R_q aq q 50
R_qbar anq qbar 50
R_q_g q 0 100Meg
R_qbar_g qbar 0 100Meg
.ENDS JKFF_${sid}
`;
    }
    return lib;
  },
};
