import type { PartEmitter } from '../part';
import { numParam } from '../params';

export type OnPcbAntennaTopology = 'ifa' | 'meander' | 'patch' | 'loop';

export type OnPcbAntennaPresetId =
  | 'coax_50'
  | 'pcb_ifa'
  | 'pcb_meander'
  | 'pcb_patch'
  | 'pcb_loop'
  | 'pcb_ifa_2g4'
  | 'pcb_meander_915'
  | 'pcb_meander_433'
  | 'pcb_loop_nfc'
  | 'pcb_patch_2g4';

export interface OnPcbAntennaSpec {
  id: OnPcbAntennaPresetId;
  name: string;
  footprintId: string;
  topology?: OnPcbAntennaTopology;
  resonantFreqHz: number;
  radiationResistanceOhm: number;
  qFactor: number;
  gainDbi: number;
  description: string;
}

export const ON_PCB_ANTENNA_SPECS: OnPcbAntennaSpec[] = [
  {
    id: 'coax_50',
    name: '50 Ω Coax / SMA',
    footprintId: 'SMA-EDGE',
    resonantFreqHz: 0,
    radiationResistanceOhm: 50,
    qFactor: 0,
    gainDbi: 0,
    description: 'Broadband 50 Ω coax/SMA antenna feedpoint',
  },
  {
    id: 'pcb_ifa',
    name: 'PCB Inverted-F (Custom Freq)',
    footprintId: 'PCB-IFA',
    topology: 'ifa',
    resonantFreqHz: 2.44e9,
    radiationResistanceOhm: 50,
    qFactor: 12,
    gainDbi: 2.1,
    description: 'Parametric FR-4 Inverted-F PCB trace antenna synthesized for any frequency (antennaFreqHz)',
  },
  {
    id: 'pcb_meander',
    name: 'PCB Meander Monopole (Custom Freq)',
    footprintId: 'PCB-MEANDER',
    topology: 'meander',
    resonantFreqHz: 915e6,
    radiationResistanceOhm: 50,
    qFactor: 15,
    gainDbi: 1.5,
    description: 'Parametric FR-4 meandered monopole PCB antenna synthesized for any frequency (antennaFreqHz)',
  },
  {
    id: 'pcb_patch',
    name: 'PCB Microstrip Patch (Custom Freq)',
    footprintId: 'PCB-PATCH',
    topology: 'patch',
    resonantFreqHz: 2.44e9,
    radiationResistanceOhm: 50,
    qFactor: 25,
    gainDbi: 5.5,
    description: 'Parametric FR-4 microstrip patch PCB antenna synthesized for any frequency (antennaFreqHz)',
  },
  {
    id: 'pcb_loop',
    name: 'PCB Spiral Loop (Custom Freq)',
    footprintId: 'PCB-LOOP',
    topology: 'loop',
    resonantFreqHz: 13.56e6,
    radiationResistanceOhm: 50,
    qFactor: 20,
    gainDbi: -6.0,
    description: 'Parametric planar spiral loop PCB antenna synthesized for any frequency (antennaFreqHz)',
  },
  {
    id: 'pcb_ifa_2g4',
    name: 'PCB IFA 2.4 GHz',
    footprintId: 'PCB-IFA-2G4',
    topology: 'ifa',
    resonantFreqHz: 2.44e9,
    radiationResistanceOhm: 50,
    qFactor: 12,
    gainDbi: 2.1,
    description: '2.4 GHz Inverted-F PCB trace antenna (BLE/Wi-Fi, ~25×7 mm)',
  },
  {
    id: 'pcb_meander_915',
    name: 'PCB Meander 915 MHz',
    footprintId: 'PCB-MEANDER-915',
    topology: 'meander',
    resonantFreqHz: 915e6,
    radiationResistanceOhm: 50,
    qFactor: 15,
    gainDbi: 1.5,
    description: '868/915 MHz meandered monopole PCB antenna (LoRa/ISM, ~32×10 mm)',
  },
  {
    id: 'pcb_meander_433',
    name: 'PCB Meander 433 MHz',
    footprintId: 'PCB-MEANDER-433',
    topology: 'meander',
    resonantFreqHz: 433.92e6,
    radiationResistanceOhm: 50,
    qFactor: 18,
    gainDbi: 0.8,
    description: '433 MHz meandered monopole PCB antenna (ISM, ~42×12 mm)',
  },
  {
    id: 'pcb_loop_nfc',
    name: 'PCB Loop 13.56 MHz',
    footprintId: 'PCB-LOOP-NFC',
    topology: 'loop',
    resonantFreqHz: 13.56e6,
    radiationResistanceOhm: 50,
    qFactor: 20,
    gainDbi: -6.0,
    description: '13.56 MHz planar spiral loop PCB antenna (NFC/HF, ~28×28 mm)',
  },
  {
    id: 'pcb_patch_2g4',
    name: 'PCB Patch 2.4 GHz',
    footprintId: 'PCB-PATCH-2G4',
    topology: 'patch',
    resonantFreqHz: 2.44e9,
    radiationResistanceOhm: 50,
    qFactor: 25,
    gainDbi: 5.5,
    description: '2.4 GHz microstrip patch PCB antenna (~38×29 mm)',
  },
];

export function getOnPcbAntennaSpec(id?: string): OnPcbAntennaSpec | undefined {
  return ON_PCB_ANTENNA_SPECS.find(s => s.id === id);
}

/**
 * TX Antenna / RF Load (`antenna_tx`).
 * Models a radiation resistance `resistance` (default 50 Ω) with optional
 * series reactance `reactance` (ohms at `refFreqHz`) or an on-PCB resonant
 * RLC feedpoint model when `antennaType` is a PCB trace antenna preset.
 */
export const antennaTx: PartEmitter = {
  emit: (node, { net }) => {
    const d = (node.data ?? {}) as Record<string, unknown>;
    const spec = typeof d.antennaType === 'string' ? getOnPcbAntennaSpec(d.antennaType) : undefined;
    const r = Math.max(0.1, numParam(d, 'resistance', spec?.radiationResistanceOhm ?? 50));
    const x = numParam(d, 'reactance', 0);
    const customFreq = numParam(d, 'antennaFreqHz', 0);
    const resonantFreq = customFreq > 0 ? customFreq : (spec?.resonantFreqHz || 0);
    const refFreq = Math.max(1e3, numParam(d, 'refFreqHz', resonantFreq || 1e6));
    const nIn = net('in');
    const nGnd = net('gnd');
    const fmt = (v: number) => Number(v.toPrecision(6)).toString();

    // Resonant series-RLC feedpoint for on-PCB trace antennas (realistic BW & off-resonance VSWR)
    if (spec && resonantFreq > 0 && spec.qFactor > 0 && x === 0) {
      const w0 = 2 * Math.PI * resonantFreq;
      const l = (spec.qFactor * r) / w0;
      const c = 1 / (w0 * w0 * l);
      const n1 = `int_ant1_${node.id}`;
      const n2 = `int_ant2_${node.id}`;
      return `R_ant_${node.id} ${nIn} ${n1} ${fmt(r)}\n`
        + `L_ant_${node.id} ${n1} ${n2} ${fmt(l)}\n`
        + `C_ant_${node.id} ${n2} ${nGnd} ${fmt(c)}\n`;
    }

    if (Math.abs(x) > 1e-6) {
      const w = 2 * Math.PI * refFreq;
      const mid = `int_antx_${node.id}`;
      if (x > 0) {
        const l = x / w;
        return `R_ant_${node.id} ${nIn} ${mid} ${fmt(r)}\n`
          + `L_ant_${node.id} ${mid} ${nGnd} ${fmt(l)}\n`;
      } else {
        const c = 1 / (w * Math.abs(x));
        return `R_ant_${node.id} ${nIn} ${mid} ${fmt(r)}\n`
          + `C_ant_${node.id} ${mid} ${nGnd} ${fmt(c)}\n`;
      }
    }

    return `R_ant_${node.id} ${nIn} ${nGnd} ${fmt(r)}\n`;
  },
};
