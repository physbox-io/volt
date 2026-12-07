import type { HeltecV4NodeData, NetLabelNodeData, PowerRailNodeData } from '../../types/nodes';
import { DEFAULT_NET_LABEL, DEFAULT_RAIL, POWER_RAIL_PRESETS } from '../../utils/netNaming';

/**
 * The seed data a part is dropped onto the canvas with, and the fixed tables
 * the properties panels offer.
 *
 * The registry is the only caller, but each factory used to sit in its part's
 * own component file — which cost that file React Fast Refresh, since a module
 * that exports anything but components is reloaded whole. On this canvas a full
 * reload resets the simulation and the circuit view mid-edit.
 */

export function transformerDefaultData() {
  return { label: 'Transformer', l_pri: '10m', l_sec: '10m', k: 0.99, l_pri_label: '10mH', l_sec_label: '10mH' };
}

export function dffDefaultData() {
  return { label: 'DFF' };
}

export function ldrDefaultData() {
  return { label: 'LDR', r_dark: 100000, r_dark_label: '100k', lightLevel: 0.5 };
}

/** The board's GPIO pins, in the order the symbol and the netlist walk them. */
export const HELTEC_V4_GPIO_PINS = ['GPIO_1', 'GPIO_3', 'GPIO_33', 'GPIO_36', 'GPIO_37', 'GPIO_41'];

export function heltecV4DefaultData(): HeltecV4NodeData {
  return {
    label: 'Heltec V4',
    ip: '192.168.1.244',
    hilExecutionMode: 'native',
    hilMemoizationEnabled: true,
    hilInputDP: 3,
    hilIcDP: 3,
    hilMaxConsecutiveHits: 50,
    pins: {
      GPIO_1: 'analog_in',
      GPIO_3: 'digital_out',
      GPIO_33: 'digital_in',
      GPIO_36: 'digital_in',
      GPIO_37: 'digital_in',
      GPIO_41: 'digital_in'
    },
    pinVoltages: {
      GPIO_1: 0.0,
      GPIO_3: 0.0,
      GPIO_33: 0.0,
      GPIO_36: 0.0,
      GPIO_37: 0.0,
      GPIO_41: 0.0
    },
    // Opt-in: nothing contacts the board over ws:// until the user clicks Connect on
    // the node (or starts a HIL run). Auto-connecting from an https page is blocked as
    // mixed content and can take WebSerial down with it.
    hilEnabled: false,
    isConnected: false
  };
}

export const PIN_HEADER_LIMITS = { minRows: 1, maxRows: 8, minCols: 1, maxCols: 40 };

export function pinHeaderDefaultData(label?: string) {
  return {
    label: label || 'Header',
    rows: 1,
    cols: 8,
    pitchMm: 2.54,
    rowSpacingMm: 2.54,
  };
}

export function viaDefaultData(label?: string) {
  return {
    label: label || 'Via',
    drillDiameterMm: 0.6,
    padDiameterMm: 1.2,
  };
}

/** Common metric screw sizes, with the clearance drill for each. */
export const MOUNTING_HOLE_PRESETS = [
  { id: 'M2', label: 'M2', holeMm: 2.2, keepoutMm: 4.5 },
  { id: 'M2.5', label: 'M2.5', holeMm: 2.7, keepoutMm: 5.5 },
  { id: 'M3', label: 'M3', holeMm: 3.2, keepoutMm: 6.5 },
  { id: 'M4', label: 'M4', holeMm: 4.3, keepoutMm: 8.0 },
];

export function mountingHoleDefaultData(label?: string) {
  return {
    label: label || 'Mount',
    screwSize: 'M3',
    holeDiameterMm: 3.2,
    keepoutDiameterMm: 6.5,
  };
}

export function jumperDefaultData(label?: string) {
  return {
    label: label || 'Jumper',
    pitchMm: 5.08,
    drillDiameterMm: 0.8,
  };
}

export function cutoutDefaultData(label?: string) {
  return {
    label: label || 'Cutout',
    cutoutShape: 'rect' as const,
    cutoutWidthMm: 10,
    cutoutHeightMm: 6,
  };
}

/**
 * A net label is dropped on a net of its own; `FlowArea` renames it past the
 * labels already on the canvas, since two labels sharing a name are one net.
 */
export function netLabelDefaultData(label?: string): NetLabelNodeData {
  return { label: label || 'Net', net: DEFAULT_NET_LABEL };
}

export function powerRailDefaultData(label?: string): PowerRailNodeData {
  const rail = label && POWER_RAIL_PRESETS.some(p => p.rail === label) ? label : DEFAULT_RAIL;
  return {
    label: rail,
    rail,
    voltage: POWER_RAIL_PRESETS.find(p => p.rail === rail)?.voltage ?? 5,
  };
}


export function rfSourceDefaultData() {
  return {
    label: 'RF Antenna',
    mode: 'am',
    carrierFreqHz: 200e3,
    signalLevelDbm: -20,
    noiseFloorDbmHz: -140,
    sourceImpedanceOhm: 50,
    modFreqHz: 1000,
    modDepth: 0.7,
    antennaType: 'coax_50',
  };
}

export function antennaTxDefaultData() {
  return {
    label: 'TX Antenna',
    resistance: 50,
    reactance: 0,
    antennaType: 'coax_50',
  };
}

export function varactorDefaultData() {
  return { label: 'BB105', model: 'bb105' };
}

export function varcapDefaultData() {
  return { label: 'VarCap', minCapacitance: '10p', maxCapacitance: '365p', position: 0.5 };
}

export function crystalDefaultData() {
  return { label: '10.7MHz', preset: '10.7mhz', frequency: 10.7e6, q: 20000, rm: 30 };
}

export function tlineDefaultData() {
  return { label: '50Ω λ/4', z0: 50, electricalLengthDeg: 90, refFreqHz: 100e6 };
}

export function njfDefaultData() {
  return { label: 'J310', model: 'j310' };
}

export function pjfDefaultData() {
  return { label: '2N5460', model: '2n5460' };
}

export function rfMixerDefaultData() {
  return { label: 'RF Mixer', conversionLossDb: 6, portImpedanceOhm: 50 };
}

export function zenerDefaultData() {
  return { label: '5.1V', zenerVoltage: 5.1 };
}

export function pllDefaultData() {
  return { label: 'CD4046', pdMode: 'xor' as const, fMin: 500, fMax: 5000, divideN: 1, vdd: 5 };
}

export function vcoDefaultData() {
  return { label: 'VCO', fCenter: 1000, kvco: 500, fMin: 10, fMax: 100000, vcoWaveform: 'sine' as const, amplitude: 2.5, dcOffset: 2.5 };
}

export function comparatorDefaultData() {
  return { label: 'LM393', model: 'lm393' as const, outputStage: 'open-collector' as const, hysteresisMv: 5, vHigh: 5 };
}

export function vregDefaultData() {
  return { label: '7805', regModel: '7805' as const, vOut: 5, vDropout: 2.0, iLimit: 1.0 };
}

export function analogSwitchDefaultData() {
  return { label: 'CD4066', rOn: 50, rOff: 1e9, vThreshold: 2.5 };
}

export function relayDefaultData() {
  return { label: '5V Relay', coilR: 100, vPullIn: 3.5, vDropOut: 1.5, contactR: 0.05 };
}

export function optocouplerDefaultData() {
  return { label: 'PC817', optoModel: 'PC817' as const, ctr: 100, vLed: 1.2 };
}

export function bridgeRectDefaultData() {
  return { label: 'Bridge', v_drop: 0.7 };
}

export function scrDefaultData() {
  return { label: 'SCR', vGateTrigger: 0.8, iHoldMa: 10, rOn: 0.2 };
}

export function triacDefaultData() {
  return { label: 'TRIAC', vGateTrigger: 0.8, iHoldMa: 10, rOn: 0.2 };
}

export function tvsDefaultData() {
  return { label: '5.6V', vClamp: 5.6, bidirectional: false };
}

export function counterDefaultData() {
  return { label: 'Counter', modulus: 16, vdd: 5 };
}

export function shiftRegDefaultData() {
  return { label: '74HC595', vdd: 5 };
}

export function bcdDecoderDefaultData() {
  return { label: 'CD4511', vdd: 5 };
}

export function schmittInvDefaultData() {
  return { label: '74HC14', vThresholdHigh: 3.0, vThresholdLow: 1.5, vdd: 5, icFamily: '74hc' as const };
}

export function jkFfDefaultData() {
  return { label: 'JK FF', vdd: 5 };
}

export function clockDefaultData() {
  return { label: '1kHz', frequency: 1000, vHigh: 5, dutyCycle: 50, manualMode: false, logicHigh: false };
}

export function piezoDefaultData() {
  return {
    label: '2.7kHz Piezo',
    piezoMode: 'passive' as const,
    resonantFreq: 2700,
    capacitanceNf: 20,
    vThreshold: 2.5,
    sensorMode: 'none' as const,
    tapVoltage: 3,
    tapTimeMs: 10,
    vibrationFreq: 200,
    voltageScale: 5,
    muted: false,
  };
}

export function servoDefaultData() {
  return { label: 'Servo', minPulseMs: 1.0, maxPulseMs: 2.0 };
}

export function thermistorDefaultData() {
  return { label: '10k NTC', thermistorType: 'ntc' as const, r25: 10000, beta: 3950, temperatureC: 25 };
}

export function photodiodeDefaultData() {
  return { label: 'Photodiode', lightLevel: 0.5, lightSensitivity: 100, darkCurrentNa: 10 };
}

export function rgbLedDefaultData() {
  return { label: 'RGB LED', common: 'cathode' as const };
}
