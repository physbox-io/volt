import type { PartEmitter } from './part';
import { jumper } from './parts/jumper';
import { resistor } from './parts/resistor';
import { capacitor } from './parts/capacitor';
import { inductor } from './parts/inductor';
import { voltage } from './parts/voltage';
import { acvoltage } from './parts/acvoltage';
import { led } from './parts/led';
import { diode } from './parts/diode';
import { zener } from './parts/zener';
import { switchPart } from './parts/switch';
import { opamp } from './parts/opamp';
import { timer555 } from './parts/timer555';
import { lm386 } from './parts/lm386';
import { multimeter } from './parts/multimeter';
import { signalgen } from './parts/signalgen';
import { scope } from './parts/scope';
import { potentiometer } from './parts/potentiometer';
import { sevenseg } from './parts/sevenseg';
import { currentsource } from './parts/currentsource';
import { speaker } from './parts/speaker';
import { microphone } from './parts/microphone';
import { npn, pnp } from './parts/bjt';
import { nmos, pmos } from './parts/mosfet';
import { and, or, nand, nor, xor, not } from './parts/logicGates';
import { mcu } from './parts/mcu';
import { transformer } from './parts/transformer';
import { dff } from './parts/dff';
import { ldr } from './parts/ldr';
import { heltec } from './parts/heltec';
import { dcmotor } from './parts/dcmotor';
import { stepper } from './parts/stepper';
import { stepdriver } from './parts/stepdriver';
import { hbridge } from './parts/hbridge';
import { fuse } from './parts/fuse';
import { meshsignal } from './parts/meshsignal';
import { rfSource } from './parts/rfSource';
import { varactor } from './parts/varactor';
import { varcap } from './parts/varcap';
import { crystal } from './parts/crystal';
import { tline } from './parts/tline';
import { antennaTx } from './parts/rfLoad';
import { njf, pjf } from './parts/jfet';
import { rfMixer } from './parts/rfMixer';
import { pll } from './parts/pll';
import { vco } from './parts/vco';
import { comparator } from './parts/comparator';
import { vreg } from './parts/vreg';
import { analogSwitch } from './parts/analogSwitch';
import { relay } from './parts/relay';
import { optocoupler } from './parts/optocoupler';
import { bridgeRect } from './parts/bridgeRect';
import { scr, triac } from './parts/thyristor';
import { tvs } from './parts/tvs';
import { counter } from './parts/counter';
import { shiftReg } from './parts/shiftReg';
import { bcdDecoder } from './parts/bcdDecoder';
import { schmittInv } from './parts/schmitt';
import { jkff } from './parts/jkff';
import { clockSource } from './parts/clockSource';
import { piezo } from './parts/piezo';
import { servo } from './parts/servo';
import { thermistor } from './parts/thermistor';
import { photodiode } from './parts/photodiode';
import { rgbLed } from './parts/rgbLed';

/**
 * How each part type reaches SPICE, by `node.type`. A new part is a file in
 * `parts/` and a line here.
 *
 * The order matters only for `library` entries: their subcircuits are written
 * in this order.
 */
export const partEmitters: Record<string, PartEmitter> = {
  jumper,
  resistor,
  capacitor,
  inductor,
  voltage,
  acvoltage,
  led,
  diode,
  zener,
  switch: switchPart,
  opamp,
  timer555,
  lm386,
  multimeter,
  signalgen,
  scope,
  potentiometer,
  sevenseg,
  currentsource,
  speaker,
  microphone,
  npn,
  pnp,
  nmos,
  pmos,
  and,
  or,
  nand,
  nor,
  xor,
  not,
  mcu,
  transformer,
  dff,
  ldr,
  heltec_v4: heltec,
  dcmotor,
  stepper,
  stepdriver,
  hbridge,
  fuse,
  meshsignal,
  rf_source: rfSource,
  varactor,
  varcap,
  crystal,
  tline,
  antenna_tx: antennaTx,
  njf,
  pjf,
  rf_mixer: rfMixer,
  pll,
  vco,
  comparator,
  vreg,
  analog_switch: analogSwitch,
  relay,
  optocoupler,
  bridge_rect: bridgeRect,
  scr,
  triac,
  tvs,
  counter,
  shift_reg: shiftReg,
  bcd_decoder: bcdDecoder,
  schmitt_inv: schmittInv,
  jk_ff: jkff,
  clock: clockSource,
  piezo,
  servo,
  thermistor,
  photodiode,
  rgb_led: rgbLed,
};
