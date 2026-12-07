import type { PartEmitter } from '../part';
import { numParam } from '../params';

/**
 * Silicon Controlled Rectifier (SCR) using the classic coupled PNP+NPN
 * two-transistor regenerative latch model:
 * - Terminals: `anode`, `cathode`, `gate`.
 * - Latches when `V(anode, cathode) > 0` and gate voltage exceeds `vGateTrigger`.
 * - Turns off naturally when anode current drops below holding current `iHoldMa`.
 */
const safeId = (id: string) => id.replace(/[^a-zA-Z0-9_]/g, '_');

export const scr: PartEmitter = {
  emit: (node, { net }) => {
    const id = safeId(node.id);
    const anode = net('anode');
    const cathode = net('cathode');
    const gate = net('gate');

    const vGateTrigger = Math.max(0.5, numParam(node.data, 'vGateTrigger', 0.8));
    const iHoldMa = Math.max(0.1, numParam(node.data, 'iHoldMa', 10));
    const rOn = Math.max(0.01, numParam(node.data, 'rOn', 0.2));

    // Gate-cathode shunt resistor sets holding current: I_hold ≈ Vbe_on / R_gk
    const rGk = Math.max(5, Number((0.65 / (iHoldMa * 1e-3)).toFixed(3)));
    // Gate series resistor sets trigger voltage threshold above Vbe_on (~0.65V)
    const rGate = Math.max(5, Number((rGk * Math.max(0.05, (vGateTrigger - 0.65) / 0.65)).toFixed(3)));

    const aInt = `int_${id}_a`;
    const pb = `int_${id}_pb`;
    const gk = `int_${id}_gk`;

    return (
      `R_ron_${id} ${anode} ${aInt} ${rOn}\n` +
      `Q_pnp_${id} ${gk} ${pb} ${aInt} SCR_PNP_${id}\n` +
      `Q_npn_${id} ${pb} ${gk} ${cathode} SCR_NPN_${id}\n` +
      `R_g_${id} ${gate} ${gk} ${rGate}\n` +
      `R_gk_${id} ${gk} ${cathode} ${rGk}\n` +
      `R_ak_${id} ${anode} ${cathode} 1e7\n` +
      `C_ak_${id} ${anode} ${cathode} 10p\n` +
      `.model SCR_PNP_${id} PNP(IS=1e-13 BF=5 BR=0.5 RB=2 RC=0.1 RE=0.1 CJE=10p CJC=5p)\n` +
      `.model SCR_NPN_${id} NPN(IS=1e-13 BF=50 BR=1 RB=2 RC=0.1 RE=0.1 CJE=10p CJC=5p)\n`
    );
  },
};

/**
 * TRIAC (bidirectional thyristor) modeled as an anti-parallel pair of coupled
 * PNP+NPN SCRs between `mt2` and `mt1`, triggered in all quadrants when
 * `|V(gate, mt1)| > vGateTrigger`. Latches for the remainder of the active
 * half-cycle and commutates off at current zero-crossing (`< iHoldMa`).
 */
export const triac: PartEmitter = {
  emit: (node, { net }) => {
    const id = safeId(node.id);
    const mt1 = net('mt1');
    const mt2 = net('mt2');
    const gate = net('gate');

    const vGateTrigger = Math.max(0.5, numParam(node.data, 'vGateTrigger', 0.8));
    const iHoldMa = Math.max(0.1, numParam(node.data, 'iHoldMa', 10));
    const rOn = Math.max(0.01, numParam(node.data, 'rOn', 0.2));

    const rGk = Math.max(5, Number((0.65 / (iHoldMa * 1e-3)).toFixed(3)));
    // Trigger current needed to lift V(gk) above ~0.75V across R_gk (with margin)
    const iTrig = Number((1.5 / rGk).toFixed(5));

    const mt2Int = `int_${id}_mt2`;
    const pb1 = `int_${id}_pb1`;
    const gk1 = `int_${id}_gk1`;
    const pb2 = `int_${id}_pb2`;
    const gk2 = `int_${id}_gk2`;

    // Smooth bidirectional gate trigger drive (triggers on + or - gate pulse relative to MT1)
    const gateDrive = `${iTrig} * 0.5 * (1 + tanh((abs(V(${gate}, ${mt1})) - ${vGateTrigger}) / 0.05))`;

    return (
      `R_ron_${id} ${mt2} ${mt2Int} ${rOn}\n` +
      // Forward SCR: conducts mt2 -> mt1
      `Q_p1_${id} ${gk1} ${pb1} ${mt2Int} TRIAC_PNP_${id}\n` +
      `Q_n1_${id} ${pb1} ${gk1} ${mt1} TRIAC_NPN_${id}\n` +
      `R_gk1_${id} ${gk1} ${mt1} ${rGk}\n` +
      `B_g1_${id} ${mt1} ${gk1} I = ${gateDrive}\n` +
      // Reverse SCR: conducts mt1 -> mt2
      `Q_p2_${id} ${gk2} ${pb2} ${mt1} TRIAC_PNP_${id}\n` +
      `Q_n2_${id} ${pb2} ${gk2} ${mt2Int} TRIAC_NPN_${id}\n` +
      `R_gk2_${id} ${gk2} ${mt2Int} ${rGk}\n` +
      `B_g2_${id} ${mt2Int} ${gk2} I = ${gateDrive}\n` +
      // Gate input load & main-terminal snubber for convergence
      `R_gate_${id} ${gate} ${mt1} 100\n` +
      `R_mt_${id} ${mt2} ${mt1} 1e7\n` +
      `C_mt_${id} ${mt2} ${mt1} 10p\n` +
      `.model TRIAC_PNP_${id} PNP(IS=1e-13 BF=5 BR=0.5 RB=2 RC=0.1 RE=0.1 CJE=10p CJC=5p)\n` +
      `.model TRIAC_NPN_${id} NPN(IS=1e-13 BF=50 BR=1 RB=2 RC=0.1 RE=0.1 CJE=10p CJC=5p)\n`
    );
  },
};
