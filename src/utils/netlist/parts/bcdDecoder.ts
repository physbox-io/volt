import type { PartEmitter } from '../part';
import { numParam } from '../params';

function safeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

function fmt(v: number): string {
  return Number(v.toPrecision(6)).toString();
}

/**
 * BCD-to-7-Segment Decoder (CD4511-style, active-high outputs, blanks 10–15).
 * Terminals:
 *   Left:  `b0` (LSB), `b1`, `b2`, `b3` (MSB)
 *   Right: `a`, `b`, `c`, `d`, `e`, `f`, `g`
 */
export const bcdDecoder: PartEmitter = {
  emit: (node, { net }) => {
    const sid = safeId(node.id);
    const pins = [
      net('b0'),
      net('b1'),
      net('b2'),
      net('b3'),
      net('a'),
      net('b'),
      net('c'),
      net('d'),
      net('e'),
      net('f'),
      net('g'),
    ];
    return `X_${sid} ${pins.join(' ')} BCDDEC_${sid}\n`;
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

      // Minterms 0..9 (inputs 10..15 blank all segments, like CD4511)
      const minterms = Array.from({ length: 10 }, (_, n) => {
        const lits = [0, 1, 2, 3].map(b => (((n >> b) & 1) ? `db${b}` : `dnb${b}`)).join(' ');
        return `A_m${n} [${lits}] m${n} and_${sid}`;
      }).join('\n');

      lib += `
* BCD-to-7-Segment Decoder (${node.id})
* Node order: B0 B1 B2 B3 A B C D E F G
.SUBCKT BCDDEC_${sid} b0 b1 b2 b3 a b c d e f g
R_b0 b0 0 10Meg
R_b1 b1 0 10Meg
R_b2 b2 0 10Meg
R_b3 b3 0 10Meg

A_in [b0 b1 b2 b3] [db0 db1 db2 db3] adc_${sid}
.model adc_${sid} adc_bridge(in_low=${vLo} in_high=${vHi})

A_nb0 db0 dnb0 inv_${sid}
A_nb1 db1 dnb1 inv_${sid}
A_nb2 db2 dnb2 inv_${sid}
A_nb3 db3 dnb3 inv_${sid}

${minterms}

* Segment OR gates (active-high)
A_sa [m0 m2 m3 m5 m6 m7 m8 m9] da or_${sid}
A_sb [m0 m1 m2 m3 m4 m7 m8 m9] db or_${sid}
A_sc [m0 m1 m3 m4 m5 m6 m7 m8 m9] dc or_${sid}
A_sd [m0 m2 m3 m5 m6 m8 m9] dd or_${sid}
A_se [m0 m2 m6 m8] de or_${sid}
A_sf [m0 m4 m5 m6 m8 m9] df or_${sid}
A_sg [m2 m3 m4 m5 m6 m8 m9] dg or_${sid}

.model inv_${sid} d_inverter(rise_delay=1n fall_delay=1n)
.model and_${sid} d_and(rise_delay=1n fall_delay=1n)
.model or_${sid} d_or(rise_delay=1n fall_delay=1n)

A_out [da db dc dd de df dg] [aa ab ac ad ae af ag] dac_${sid}
.model dac_${sid} dac_bridge(out_low=0 out_high=${vddStr} out_undef=0 t_rise=5n t_fall=5n)

R_a aa a 50
R_b ab b 50
R_c ac c 50
R_d ad d 50
R_e ae e 50
R_f af f 50
R_g ag g 50
R_a_g a 0 100Meg
R_b_g b 0 100Meg
R_c_g c 0 100Meg
R_d_g d 0 100Meg
R_e_g e 0 100Meg
R_f_g f 0 100Meg
R_g_g g 0 100Meg
.ENDS BCDDEC_${sid}
`;
    }
    return lib;
  },
};
