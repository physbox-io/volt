import type { PartEmitter } from '../part';

/**
 * LM386 audio power amplifier (`lm386`), pins numbered as on the DIP-8:
 * 1 GAIN, 2 -IN, 3 +IN, 4 GND, 5 OUT, 6 VS, 7 BYPASS, 8 GAIN.
 *
 * Built around the chip's own resistor network rather than a gain figure, so
 * the parts people hang on pins 1, 5, 7 and 8 do what they do on the bench.
 * Two followers copy the inputs onto the ends of 150R + 1.35k (pin 8 is the
 * junction, pin 1 the far end), and the loop holds the currents into the two
 * ends equal:
 *
 *   from the supply:  VS -15k- pin 7 -15k- the -IN end
 *   from the output:  OUT -15k- pin 1, the +IN end
 *
 * which centres OUT on VS/2 and gives 2 x 15k / 1.5k = 20, or 200 with a
 * capacitor from pin 1 to pin 8.
 *
 * The output stage is held 0.9V inside each rail, less 1.5R per amp, and VS
 * carries the 4mA quiescent current plus whatever the output sources.
 *
 * Not modelled: input bias current (250nA), noise, and thermal shutdown.
 */
export const lm386: PartEmitter = {
  emit: (node, { net }) => {
    const pins = ['1', '2', '3', '4', '5', '6', '7', '8'].map(net);
    return `X_${node.id} ${pins.join(' ')} LM386\n`;
  },
  library: () => `
* LM386 Audio Power Amplifier Macro Model
* Node order: GAIN1 IN- IN+ GND OUT VS BYPASS GAIN8
.SUBCKT LM386 1 2 3 4 5 6 7 8
R_INN 2 4 50k
R_INP 3 4 50k

* Input followers, each through an ammeter
E_NEG fn 4 2 4 1
V_NEG fn en DC -0.65
E_POS fp 4 3 4 1
V_POS fp 1 DC -0.65

* The gain, feedback and bias resistors
R_G1 en 8 150
R_G2 8 1 1.35k
R_B1 6 7 15k
R_B2 7 en 15k
R_FB 5 1 15k

* Current-difference amplifier; the pole sets 300kHz closed loop
F_NEG 4 x V_NEG -1
F_POS 4 x V_POS 1
R_X x 4 30MEG
C_X x 4 70p
D_XH x 6 DCLAMP
D_XL 4 x DCLAMP

* Output stage: mid-supply, swinging to 0.9V inside each rail
B_HALF half 0 V = 0.5 * ((0.5 * V(6, 4) - 0.9) + sqrt((0.5 * V(6, 4) - 0.9)^2 + 1e-4))
B_OUT drv 4 V = 0.5 * V(6, 4) + V(half) * tanh(2 * (V(x, 4) - 0.5 * V(6, 4)) / V(half))
V_OUT drv sen DC 0
R_OUT sen 5 1.5

* Supply current: quiescent, and what the output sources
B_VS 6 4 I = 4m * tanh(V(6, 4)) + 0.5 * (I(V_OUT) + sqrt(I(V_OUT)^2 + 1e-9))

.MODEL DCLAMP D(IS=1e-14 N=1)
.ENDS LM386
`,
};
