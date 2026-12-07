import type { PartEmitter } from '../part';
import { numParam } from '../params';

const fmt = (v: number) => Number(v.toPrecision(6)).toString();
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

/**
 * Behavioral CD4046-style Phase-Locked Loop (`pll`).
 * Terminals: `ref`, `sig_in`, `vco_in`, `pc_out`, `vco_out`, `gnd`.
 *
 * - Feedback divider (`divideN >= 1`): when `divideN > 1`, divides `sig_in` by `divideN`
 *   using an XSPICE digital modulo-N counter before the phase detector so wiring
 *   `vco_out -> sig_in` locks `f_vco = divideN * f_ref`.
 * - Phase Detector (`pdMode`: `'xor'` default or `'pfd'`):
 *   - `'xor'` (CD4046 PC1): analog XOR phase detector around `vdd / 2`.
 *   - `'pfd'` (Type-II 3-state edge-triggered PFD): XSPICE `d_dff` UP/DN + `d_and` reset
 *     driving `pc_out` via push-pull `vdd * (0.5 + 0.5 * (vUp - vDn))` through 1kΩ.
 * - Internal VCO: maps `V(vco_in, gnd)` in `[0, vdd]` to `[fMin, fMax]`, integrates phase
 *   on a 1uF capacitor, and drives `vco_out` (square wave 0..vdd) directly from `V(nPhi)` through 100Ω.
 */
export const pll: PartEmitter = {
  emit: (node, { net }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const pdMode = d.pdMode === 'pfd' ? 'pfd' : 'xor';
    const fMin = Math.max(1, numParam(d, 'fMin', 500));
    const fMax = Math.max(fMin + 1, numParam(d, 'fMax', 5000));
    const divideN = Math.max(1, Math.min(256, Math.round(numParam(d, 'divideN', 1))));
    const vdd = Math.max(0.5, numParam(d, 'vdd', 5));
    const vth = vdd / 2;

    const id = safeId(node.id);
    const ref = net('ref');
    const sigIn = net('sig_in');
    const vcoIn = net('vco_in');
    const pcOut = net('pc_out');
    const vcoOut = net('vco_out');
    const gnd = net('gnd');

    const nPc = `int_pllpc_${id}`;
    const nFreq = `int_pllf_${id}`;
    const nPhi = `int_pllp_${id}`;
    const nVco = `int_pllv_${id}`;

    let xspiceCards = '';
    const needDigital = pdMode === 'pfd' || divideN > 1;
    const dRef = `dref_${id}`;
    const dSig = `dsig_${id}`;
    let dFb = dSig;

    if (needDigital) {
      const vLo = fmt(vdd * 0.3);
      const vHi = fmt(vdd * 0.7);
      let refA = ref;
      let sigA = sigIn;
      if (gnd !== '0') {
        refA = `int_pllrg_${id}`;
        sigA = `int_pllsg_${id}`;
        xspiceCards +=
          `B_pll_rg_${id} ${refA} 0 V = V(${ref}) - V(${gnd})\n` +
          `R_pll_rg_${id} ${refA} 0 1G\n` +
          `B_pll_sg_${id} ${sigA} 0 V = V(${sigIn}) - V(${gnd})\n` +
          `R_pll_sg_${id} ${sigA} 0 1G\n`;
      }

      if (pdMode === 'pfd') {
        const nHi = `int_pllhi_${id}`;
        xspiceCards +=
          `V_pll_hi_${id} ${nHi} 0 DC ${fmt(vdd)}\n` +
          `A_pll_adc_${id} [${refA} ${sigA} ${nHi}] [${dRef} ${dSig} dhi_${id}] adc_pll_${id}\n`;
      } else {
        xspiceCards += `A_pll_adc_${id} [${sigA}] [${dSig}] adc_pll_${id}\n`;
      }
      xspiceCards += `.model adc_pll_${id} adc_bridge(in_low=${vLo} in_high=${vHi})\n`;

      if (divideN === 2) {
        xspiceCards +=
          `A_pll_div0_${id} dnq0_${id} ${dSig} NULL NULL dq0_${id} dnq0_${id} dff_plldiv_${id}\n` +
          `.model dff_plldiv_${id} d_dff(clk_delay=2n reset_delay=2n ic=0 rise_delay=2n fall_delay=2n)\n`;
        dFb = `dq0_${id}`;
      } else if (divideN > 2) {
        const bits = Math.ceil(Math.log2(divideN));
        const tcVal = divideN - 1;
        const tcLits = Array.from({ length: bits }, (_, b) =>
          ((tcVal >> b) & 1) ? `dq${b}_${id}` : `dnq${b}_${id}`,
        ).join(' ');
        xspiceCards +=
          `A_pll_tc_${id} [${tcLits}] dtc_${id} and_plldiv_${id}\n` +
          `A_pll_ntc_${id} dtc_${id} dntc_${id} inv_plldiv_${id}\n` +
          `A_pll_d0_${id} [dnq0_${id} dntc_${id}] dd0_${id} and_plldiv_${id}\n`;
        for (let b = 1; b < bits; b++) {
          const prevCarry = b === 1 ? `dq0_${id}` : `dc${b - 1}_${id}`;
          xspiceCards += `A_pll_inc${b}_${id} [${prevCarry} dq${b}_${id}] dinc${b}_${id} xor_plldiv_${id}\n`;
          if (b < bits - 1) {
            xspiceCards += `A_pll_c${b}_${id} [${prevCarry} dq${b}_${id}] dc${b}_${id} and_plldiv_${id}\n`;
          }
          xspiceCards += `A_pll_d${b}_${id} [dinc${b}_${id} dntc_${id}] dd${b}_${id} and_plldiv_${id}\n`;
        }
        for (let b = 0; b < bits; b++) {
          xspiceCards += `A_pll_div${b}_${id} dd${b}_${id} ${dSig} NULL NULL dq${b}_${id} dnq${b}_${id} dff_plldiv_${id}\n`;
        }
        xspiceCards +=
          `.model dff_plldiv_${id} d_dff(clk_delay=2n reset_delay=2n ic=0 rise_delay=2n fall_delay=2n)\n` +
          `.model and_plldiv_${id} d_and(rise_delay=1n fall_delay=1n)\n` +
          `.model xor_plldiv_${id} d_xor(rise_delay=1n fall_delay=1n)\n` +
          `.model inv_plldiv_${id} d_inverter(rise_delay=1n fall_delay=1n)\n`;
        dFb = `dq${bits - 1}_${id}`;
      }
    }

    let pdCards = '';
    if (pdMode === 'pfd') {
      // Type-II 3-state edge-triggered PFD + tri-state charge pump:
      // UP clocked by ref, DN clocked by feedback, async reset by UP & DN.
      // Tri-state current source drives pc_out (clamped smoothly to [gnd, gnd+vdd]).
      const nUp = `int_pllup_${id}`;
      const nDn = `int_plldn_${id}`;
      const nVdd = `int_pllvdd_${id}`;
      pdCards =
        `A_pll_pfd_up_${id} dhi_${id} ${dRef} NULL drst_${id} dup_${id} dnup_${id} dff_pfd_${id}\n` +
        `A_pll_pfd_dn_${id} dhi_${id} ${dFb} NULL drst_${id} ddn_${id} dndn_${id} dff_pfd_${id}\n` +
        `A_pll_pfd_rst_${id} [dup_${id} ddn_${id}] drst_${id} and_pfd_${id}\n` +
        `.model dff_pfd_${id} d_dff(clk_delay=2n reset_delay=5n ic=0 rise_delay=2n fall_delay=2n)\n` +
        `.model and_pfd_${id} d_and(rise_delay=10n fall_delay=2n)\n` +
        `A_pll_pfd_dac_${id} [dup_${id} ddn_${id}] [${nUp} ${nDn}] dac_pfd_${id}\n` +
        `.model dac_pfd_${id} dac_bridge(out_low=0 out_high=1 out_undef=0 t_rise=5n t_fall=5n)\n` +
        `R_pll_up_${id} ${nUp} 0 100MEG\n` +
        `R_pll_dn_${id} ${nDn} 0 100MEG\n` +
        `V_pll_vdd_${id} ${nVdd} ${gnd} DC ${fmt(vdd)}\n` +
        `B_pll_pc_${id} ${gnd} ${pcOut} I = 0.5m * (V(${nUp}) - V(${nDn}))\n` +
        `D_pll_clo_${id} ${gnd} ${pcOut} D_PLL_CLAMP_${id}\n` +
        `D_pll_chi_${id} ${pcOut} ${nVdd} D_PLL_CLAMP_${id}\n` +
        `.model D_PLL_CLAMP_${id} D(IS=1e-9 N=0.5 RS=10)\n` +
        `R_pll_pc_${id} ${pcOut} ${gnd} 100MEG\n`;
    } else {
      // Type-I XOR phase detector (CD4046 PC1)
      const uRef = `tanh(20 * ((V(${ref}) - V(${gnd})) - ${fmt(vth)}))`;
      let uSig: string;
      if (divideN > 1) {
        const nSigDiv = `int_pllsdiv_${id}`;
        pdCards +=
          `A_pll_div_dac_${id} [${dFb}] [${nSigDiv}] dac_plldiv_${id}\n` +
          `.model dac_plldiv_${id} dac_bridge(out_low=0 out_high=${fmt(vdd)} out_undef=0 t_rise=5n t_fall=5n)\n` +
          `R_pll_sdiv_${id} ${nSigDiv} 0 100MEG\n`;
        uSig = `tanh(20 * (V(${nSigDiv}) - ${fmt(vth)}))`;
      } else {
        uSig = `tanh(20 * ((V(${sigIn}) - V(${gnd})) - ${fmt(vth)}))`;
      }
      pdCards +=
        `B_pll_pc_${id} ${nPc} ${gnd} V = ${fmt(vdd)} * (0.5 - 0.5 * (${uRef}) * (${uSig}))\n` +
        `R_pll_pc_${id} ${nPc} ${pcOut} 1k\n`;
    }

    // Internal VCO frequency mapping: V(vco_in, gnd) in [0, vdd] -> [fMin, fMax]
    // In PFD mode, include a small proportional lead term (0 when locked) to guarantee
    // phase margin even when the external loop filter is a bare RC without a series zero resistor.
    const vCtrlExpr = pdMode === 'pfd'
      ? `((V(${vcoIn}) - V(${gnd})) + ${fmt(0.25 * vdd)} * (V(int_pllup_${id}) - V(int_plldn_${id})))`
      : `(V(${vcoIn}) - V(${gnd}))`;
    const fRaw = `(${fmt(fMin)} + ${fmt((fMax - fMin) / vdd)} * ${vCtrlExpr})`;
    const fLo = `(${fmt(fMin)} + 0.5 * ((${fRaw} - ${fmt(fMin)}) + sqrt((${fRaw} - ${fmt(fMin)})^2 + 1e-4)))`;
    const fClamped = `(${fmt(fMax)} - 0.5 * ((${fmt(fMax)} - ${fLo}) + sqrt((${fmt(fMax)} - ${fLo})^2 + 1e-4)))`;
    const twoPiMicro = fmt(2 * Math.PI * 1e-6);

    return (
      `R_pll_ref_${id} ${ref} ${gnd} 10MEG\n` +
      `R_pll_sig_${id} ${sigIn} ${gnd} 10MEG\n` +
      `R_pll_vin_${id} ${vcoIn} ${gnd} 10MEG\n` +
      xspiceCards +
      pdCards +
      `B_pll_f_${id} ${nFreq} 0 V = ${fClamped}\n` +
      `R_pll_f_${id} ${nFreq} 0 1G\n` +
      `B_pll_phi_${id} 0 ${nPhi} I = ${twoPiMicro} * tanh(time / 1e-9) * V(${nFreq})\n` +
      `C_pll_phi_${id} ${nPhi} 0 1u\n` +
      `R_pll_phi_${id} ${nPhi} 0 1G\n` +
      `B_pll_vco_${id} ${nVco} ${gnd} V = ${fmt(vdd)} * (0.5 + 0.5 * tanh(10 * sin(V(${nPhi}))))\n` +
      `R_pll_vco_${id} ${nVco} ${vcoOut} 100\n`
    );
  },
  timeVarying: () => true,
};
