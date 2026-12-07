/**
 * Standard device models and parameters for BJTs, MOSFETs, and Op-Amps.
 */

export interface BjtModelDef {
  id: string;
  name: string;
  polarity: 'npn' | 'pnp';
  description: string;
  bf: number;
  is: number;
  vaf: number;
  rb: number;
  cjc: string;
  cje: string;
  ikf: number;
  tf?: string;
  tr?: string;
}

export interface DiodeModelDef {
  id: string;
  name: string;
  description: string;
  vDrop: number;
  is: number;
  rs: number;
  n: number;
  cjo: string;
  tt: string;
}

export interface VaractorModelDef {
  id: string;
  name: string;
  description: string;
  cjo: string;
  vj: number;
  m: number;
  rs: number;
  is: number;
}

export interface JfetModelDef {
  id: string;
  name: string;
  polarity: 'njf' | 'pjf';
  description: string;
  vto: number;
  beta: number;
  lambda: number;
  rd: number;
  rs: number;
  cgs: string;
  cgd: string;
}

export interface MosfetModelDef {
  id: string;
  name: string;
  polarity: 'nmos' | 'pmos';
  description: string;
  vto: number;
  kp: number;
  lambda: number;
  rd: number;
  rs: number;
  cgs: string;
  cgd: string;
}

export interface OpAmpModelDef {
  id: string;
  name: string;
  description: string;
  gain: number;        // Open-loop DC gain (e.g. 100k, 200k)
  gbw: number;         // Gain-Bandwidth product in Hz (0 = ideal / infinite)
  rin: string;         // Differential input resistance (e.g. '100MEG', '2MEG', '1T')
  rout: number;        // Output resistance in Ohms (e.g. 0.01, 50, 75)
  vRailDropHi: number; // Headroom below positive rail VCC in Volts
  vRailDropLo: number; // Headroom above negative rail VEE in Volts
}

// ==========================================
// BJT Models
// ==========================================

export const BJT_NPN_MODELS: BjtModelDef[] = [
  {
    id: 'generic',
    name: 'Generic NPN',
    polarity: 'npn',
    description: 'Standard ideal small-signal model (β=300)',
    bf: 300,
    is: 1e-14,
    vaf: 100,
    rb: 10,
    cjc: '2p',
    cje: '4p',
    ikf: 0.4,
  },
  {
    id: '2n2222',
    name: '2N2222',
    polarity: 'npn',
    description: 'High-speed NPN switching transistor (800mA max)',
    bf: 200,
    is: 1.4e-14,
    vaf: 74,
    rb: 10,
    cjc: '8p',
    cje: '25p',
    ikf: 0.5,
  },
  {
    id: '2n3904',
    name: '2N3904',
    polarity: 'npn',
    description: 'Ubiquitous general-purpose small signal NPN (200mA max)',
    bf: 200,
    is: 1e-14,
    vaf: 74,
    rb: 20,
    cjc: '3.5p',
    cje: '4.5p',
    ikf: 0.1,
  },
  {
    id: 'bc547',
    name: 'BC547',
    polarity: 'npn',
    description: 'European standard low-noise / general-purpose NPN (100mA max)',
    bf: 300,
    is: 1.8e-14,
    vaf: 80,
    rb: 15,
    cjc: '4.5p',
    cje: '10p',
    ikf: 0.2,
  },
  {
    id: '2n3055',
    name: '2N3055',
    polarity: 'npn',
    description: 'Classic high-power NPN audio/power transistor (15A max)',
    bf: 50,
    is: 1e-11,
    vaf: 50,
    rb: 1,
    cjc: '150p',
    cje: '400p',
    ikf: 4.0,
  },
  {
    id: 'mpsh10',
    name: 'MPSH10',
    polarity: 'npn',
    description: 'VHF/UHF RF amplifier & oscillator NPN (fT≈650MHz, low Ccb)',
    bf: 100,
    is: 6.7e-15,
    vaf: 50,
    rb: 10,
    cjc: '0.65p',
    cje: '0.7p',
    ikf: 0.03,
    tf: '0.25n',
    tr: '2n',
  },
  {
    id: 'bf199',
    name: 'BF199',
    polarity: 'npn',
    description: 'Medium-frequency / FM IF RF NPN transistor (fT≈550MHz)',
    bf: 90,
    is: 1e-14,
    vaf: 60,
    rb: 12,
    cjc: '0.5p',
    cje: '1.5p',
    ikf: 0.05,
    tf: '0.28n',
    tr: '3n',
  },
  {
    id: 'bfr92a',
    name: 'BFR92A',
    polarity: 'npn',
    description: 'Wideband GHz RF NPN transistor (fT≈5GHz, ultra-low capacitance)',
    bf: 90,
    is: 2.2e-15,
    vaf: 30,
    rb: 5,
    cjc: '0.35p',
    cje: '0.6p',
    ikf: 0.04,
    tf: '0.03n',
    tr: '0.5n',
  },
  {
    id: '2n5179',
    name: '2N5179',
    polarity: 'npn',
    description: 'Low-noise VHF/UHF RF NPN transistor (fT≈900MHz)',
    bf: 80,
    is: 1e-14,
    vaf: 40,
    rb: 8,
    cjc: '0.7p',
    cje: '1.2p',
    ikf: 0.05,
    tf: '0.18n',
    tr: '2n',
  },
  {
    id: '2n3866',
    name: '2N3866',
    polarity: 'npn',
    description: 'VHF/UHF RF power driver NPN transistor (fT≈500MHz, 1W)',
    bf: 80,
    is: 1e-13,
    vaf: 50,
    rb: 4,
    cjc: '2.5p',
    cje: '6p',
    ikf: 0.4,
    tf: '0.3n',
    tr: '5n',
  },
];

export const BJT_PNP_MODELS: BjtModelDef[] = [
  {
    id: 'generic',
    name: 'Generic PNP',
    polarity: 'pnp',
    description: 'Standard ideal small-signal model (β=300)',
    bf: 300,
    is: 1e-14,
    vaf: 100,
    rb: 10,
    cjc: '2p',
    cje: '4p',
    ikf: 0.4,
  },
  {
    id: '2n2907',
    name: '2N2907',
    polarity: 'pnp',
    description: 'High-speed PNP switching transistor, complement to 2N2222',
    bf: 200,
    is: 1.4e-14,
    vaf: 74,
    rb: 10,
    cjc: '8p',
    cje: '25p',
    ikf: 0.5,
  },
  {
    id: '2n3906',
    name: '2N3906',
    polarity: 'pnp',
    description: 'General-purpose small signal PNP, complement to 2N3904',
    bf: 200,
    is: 1e-14,
    vaf: 74,
    rb: 20,
    cjc: '4.5p',
    cje: '10p',
    ikf: 0.1,
  },
  {
    id: 'bc557',
    name: 'BC557',
    polarity: 'pnp',
    description: 'European standard low-noise PNP, complement to BC547',
    bf: 300,
    is: 1.8e-14,
    vaf: 80,
    rb: 15,
    cjc: '4.5p',
    cje: '10p',
    ikf: 0.2,
  },
  {
    id: 'mj2955',
    name: 'MJ2955',
    polarity: 'pnp',
    description: 'Classic high-power PNP transistor, complement to 2N3055',
    bf: 50,
    is: 1e-11,
    vaf: 50,
    rb: 1,
    cjc: '150p',
    cje: '400p',
    ikf: 4.0,
  },
];

// ==========================================
// MOSFET Models
// ==========================================

export const MOSFET_NMOS_MODELS: MosfetModelDef[] = [
  {
    id: 'generic',
    name: 'Generic NMOS',
    polarity: 'nmos',
    description: 'Standard ideal NMOS model (Vth=2.0V, Kp=0.05)',
    vto: 2.0,
    kp: 0.05,
    lambda: 0.01,
    rd: 0,
    rs: 0,
    cgs: '0',
    cgd: '0',
  },
  {
    id: '2n7000',
    name: '2N7000',
    polarity: 'nmos',
    description: 'Ubiquitous small-signal N-channel FET (Vth=2.1V, Rds(on)≈3Ω)',
    vto: 2.1,
    kp: 0.12,
    lambda: 0.02,
    rd: 1.2,
    rs: 1.2,
    cgs: '25p',
    cgd: '5p',
  },
  {
    id: 'bs170',
    name: 'BS170',
    polarity: 'nmos',
    description: 'Popular small-signal N-channel switch (500mA max)',
    vto: 2.0,
    kp: 0.15,
    lambda: 0.02,
    rd: 0.8,
    rs: 0.8,
    cgs: '24p',
    cgd: '7p',
  },
  {
    id: 'irf540n',
    name: 'IRF540N',
    polarity: 'nmos',
    description: 'High-current power NMOS (33A, 100V, Rds(on)≈44mΩ)',
    vto: 3.6,
    kp: 1.5,
    lambda: 0.005,
    rd: 0.022,
    rs: 0.022,
    cgs: '1.2n',
    cgd: '120p',
  },
];

export const MOSFET_PMOS_MODELS: MosfetModelDef[] = [
  {
    id: 'generic',
    name: 'Generic PMOS',
    polarity: 'pmos',
    description: 'Standard ideal PMOS model (Vth=-2.0V, Kp=0.02)',
    vto: -2.0,
    kp: 0.02,
    lambda: 0.01,
    rd: 0,
    rs: 0,
    cgs: '0',
    cgd: '0',
  },
  {
    id: 'bss84',
    name: 'BSS84',
    polarity: 'pmos',
    description: 'Small-signal P-channel switch (Vth=-1.7V, Rds(on)≈8Ω)',
    vto: -1.7,
    kp: 0.04,
    lambda: 0.02,
    rd: 4.0,
    rs: 4.0,
    cgs: '20p',
    cgd: '6p',
  },
  {
    id: 'irf9540',
    name: 'IRF9540',
    polarity: 'pmos',
    description: 'High-current power PMOS (-23A, -100V, Rds(on)≈0.1Ω)',
    vto: -3.5,
    kp: 0.8,
    lambda: 0.005,
    rd: 0.058,
    rs: 0.058,
    cgs: '1.1n',
    cgd: '150p',
  },
];

// ==========================================
// Op-Amp Models
// ==========================================

export const OPAMP_MODELS: OpAmpModelDef[] = [
  {
    id: 'ideal',
    name: 'Ideal / Rail-to-Rail',
    description: 'Ideal op-amp with infinite bandwidth and zero rail voltage drop',
    gain: 100000,
    gbw: 0,
    rin: '100MEG',
    rout: 0.01,
    vRailDropHi: 0,
    vRailDropLo: 0,
  },
  {
    id: 'lm741',
    name: 'LM741',
    description: 'Industry-standard general purpose bipolar op-amp (GBW=1MHz, ±2V rail drop)',
    gain: 200000,
    gbw: 1e6,
    rin: '2MEG',
    rout: 75,
    vRailDropHi: 2.0,
    vRailDropLo: 2.0,
  },
  {
    id: 'lm358',
    name: 'LM358 / LM324',
    description: 'Single-supply dual op-amp (ground-sensing, swings to Vee, 1.5V drop from Vcc)',
    gain: 100000,
    gbw: 1e6,
    rin: '10MEG',
    rout: 50,
    vRailDropHi: 1.5,
    vRailDropLo: 0.05,
  },
  {
    id: 'tl072',
    name: 'TL072 / TL082',
    description: 'Low-noise JFET-input dual op-amp (high input impedance, GBW=3MHz)',
    gain: 200000,
    gbw: 3e6,
    rin: '1T',
    rout: 50,
    vRailDropHi: 1.5,
    vRailDropLo: 1.5,
  },
  {
    id: 'mcp6002',
    name: 'MCP6002',
    description: 'Modern 1MHz low-power rail-to-rail I/O CMOS op-amp (1.8V-6V supply)',
    gain: 100000,
    gbw: 1e6,
    rin: '1T',
    rout: 20,
    vRailDropHi: 0.02,
    vRailDropLo: 0.02,
  },
];

export function getBjtModel(polarity: 'npn' | 'pnp', modelId?: string): BjtModelDef | undefined {
  const list = polarity === 'npn' ? BJT_NPN_MODELS : BJT_PNP_MODELS;
  return list.find(m => m.id.toLowerCase() === modelId?.toLowerCase());
}

export function getMosfetModel(polarity: 'nmos' | 'pmos', modelId?: string): MosfetModelDef | undefined {
  const list = polarity === 'nmos' ? MOSFET_NMOS_MODELS : MOSFET_PMOS_MODELS;
  return list.find(m => m.id.toLowerCase() === modelId?.toLowerCase());
}

export function getOpAmpModel(modelId?: string): OpAmpModelDef | undefined {
  return OPAMP_MODELS.find(m => m.id.toLowerCase() === modelId?.toLowerCase());
}

// ==========================================
// Resolving a node's effective parameters
// ==========================================

/*
 * `data.model` used to be a label and nothing more.
 *
 * The properties panel wrote the part number AND copied every parameter of that
 * part onto the node, and the netlist read only the parameters — so the two
 * agreed as long as the dropdown was the only thing that ever set a model. It
 * was not. A preset, a saved circuit, an imported one, or anything driving the
 * app through MCP could set `model: '2n3904'` and get a transistor labelled
 * 2N3904 that simulated as the generic β=300 device, with nothing anywhere
 * saying so.
 *
 * So the model is resolved here instead, and it now means what it says: the
 * catalogue supplies the parameters, and an explicit field on the node overrides
 * the one it came with. Selecting a part in the UI still writes the parameters
 * out — that is what makes them editable, and an edit is what 'custom' records —
 * but nothing depends on it having done so.
 */

const GENERIC_BJT = { bf: 300, is: 1e-14, vaf: 100, ikf: 0.4, rb: 10, cjc: '2p', cje: '4p', tf: '0.4n', tr: '40n' } as const;

export interface ResolvedBjtParams {
  bf: number; is: number; vaf: number; ikf: number; rb: number; cjc: string; cje: string; tf: string; tr: string;
}

/** Node data as the netlist sees it: anything may be absent, and often is. */
type DeviceData = Record<string, unknown> | undefined | null;

const num = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;

/** cjc/cje/cgs/cgd carry SPICE suffixes ('2p'), so they stay strings. */
const str = (v: unknown): string | undefined =>
  v === undefined || v === null || v === '' ? undefined : String(v);

export function resolveBjtParams(polarity: 'npn' | 'pnp', data: DeviceData): ResolvedBjtParams {
  const d = data ?? {};
  const m = getBjtModel(polarity, typeof d.model === 'string' ? d.model : undefined);
  return {
    bf:  num(d.bf)  ?? m?.bf  ?? GENERIC_BJT.bf,
    is:  num(d.is)  ?? m?.is  ?? GENERIC_BJT.is,
    vaf: num(d.vaf) ?? m?.vaf ?? GENERIC_BJT.vaf,
    ikf: num(d.ikf) ?? m?.ikf ?? GENERIC_BJT.ikf,
    rb:  num(d.rb)  ?? m?.rb  ?? GENERIC_BJT.rb,
    cjc: str(d.cjc) ?? m?.cjc ?? GENERIC_BJT.cjc,
    cje: str(d.cje) ?? m?.cje ?? GENERIC_BJT.cje,
    tf:  str(d.tf)  ?? m?.tf  ?? GENERIC_BJT.tf,
    tr:  str(d.tr)  ?? m?.tr  ?? GENERIC_BJT.tr,
  };
}

const BJT_VT = 0.0258649; // kT/q at ngspice nominal 27 °C (300.15 K)

/**
 * Estimates BJT collector current magnitude |Ic| (amperes) from SPICE node
 * voltages (vc, vb, ve) using the Gummel-Poon transport equations matching
 * `src/utils/netlist/parts/bjt.ts` (BR=3). Avoids the old `|Vce| / 50`
 * placeholder that reported ~120 mA even when a transistor was cut off.
 */
export function estimateBjtCollectorCurrent(
  polarity: 'npn' | 'pnp',
  data: DeviceData,
  vc: number,
  vb: number,
  ve: number,
): number {
  const { is, vaf, ikf } = resolveBjtParams(polarity, data);
  const sign = polarity === 'pnp' ? -1 : 1;
  const vbe = sign * (vb - ve);
  const vbc = sign * (vb - vc);
  const vce = sign * (vc - ve);

  const ifwd = is * (Math.exp(Math.min(vbe / BJT_VT, 40)) - 1);
  const irev = is * (Math.exp(Math.min(vbc / BJT_VT, 40)) - 1);
  const qb = ikf > 0 && ifwd > 0 ? 0.5 * (1 + Math.sqrt(1 + (4 * ifwd) / ikf)) : 1;
  const early = vaf > 0 ? Math.max(0.1, 1 + vce / vaf) : 1;
  const ic = ((ifwd - irev) / qb) * early - irev / 3;
  return Number.isFinite(ic) ? Math.abs(ic) : 0;
}

/**
 * Estimates diode current magnitude |Id| (amperes) from terminal voltage
 * `dv = V(anode) - V(cathode)` using the exact SPICE diode equation emitted by
 * `src/utils/netlist/parts/diode.ts` (`IS=1e-14, RS=0.1, N=vDrop/0.7`).
 * Solves `dv = I * RS + N * VT * ln(1 + I / IS)` via Newton-Raphson.
 */
export function estimateDiodeCurrent(dv: number, vDrop = 0.7): number {
  const IS = 1e-14;
  const RS = 0.1;
  const vf = Number.isFinite(vDrop) && vDrop > 0 ? Math.max(0.05, vDrop) : 0.7;
  const nVt = (vf / 0.7) * BJT_VT;
  if (!Number.isFinite(dv)) return 0;
  if (dv <= 0) {
    return Math.abs(IS * (Math.exp(Math.max(-40, dv / nVt)) - 1));
  }
  // Low-current regime where I*RS is negligible
  const vKnee = nVt * Math.log(1 + 1e-6 / IS);
  if (dv < vKnee) {
    return Math.max(0, IS * (Math.exp(dv / nVt) - 1));
  }
  // Newton-Raphson for f(I) = I*RS + nVt*ln(1 + I/IS) - dv = 0
  let cur = Math.max(1e-6, (dv - nVt * Math.log(1 + 1 / IS)) / RS);
  for (let k = 0; k < 16; k++) {
    const f = cur * RS + nVt * Math.log(1 + cur / IS) - dv;
    const df = RS + nVt / (cur + IS);
    const next = cur - f / df;
    if (!Number.isFinite(next) || next <= 0) {
      cur *= 0.5;
    } else {
      if (Math.abs(next - cur) <= 1e-12 * Math.max(1, next)) {
        cur = next;
        break;
      }
      cur = next;
    }
  }
  return Number.isFinite(cur) && cur > 0 ? cur : 0;
}

/**
 * Estimates Zener diode current magnitude |Iz| (amperes) from terminal voltage
 * `dv = V(anode) - V(cathode)` matching `src/utils/netlist/parts/zener.ts`
 * (`IS=1e-11, BV=vz, IBV=1e-3, N=1`).
 */
export function estimateZenerCurrent(dv: number, vz = 5.1): number {
  const IS = 1e-11;
  const IBV = 1e-3;
  const bv = Number.isFinite(vz) && vz > 0 ? vz : 5.1;
  if (!Number.isFinite(dv)) return 0;
  if (dv > 0) {
    const cur = IS * (Math.exp(Math.min(40, dv / BJT_VT)) - 1);
    return Number.isFinite(cur) ? Math.max(0, cur) : 0;
  }
  const vrev = -dv;
  if (vrev > bv - 0.5) {
    const cur = IBV * Math.exp(Math.min(40, (vrev - bv) / BJT_VT));
    return Number.isFinite(cur) ? Math.max(0, cur) : 0;
  }
  return IS;
}

export interface ResolvedMosfetParams {
  vto: number; kp: number; lambda: number; rd: number; rs: number; cgs: string; cgd: string;
}

export function resolveMosfetParams(polarity: 'nmos' | 'pmos', data: DeviceData): ResolvedMosfetParams {
  const d = data ?? {};
  const m = getMosfetModel(polarity, typeof d.model === 'string' ? d.model : undefined);
  const isN = polarity === 'nmos';
  return {
    vto:    num(d.vto)    ?? m?.vto    ?? (isN ? 2.0 : -2.0),
    kp:     num(d.kp)     ?? m?.kp     ?? (isN ? 0.05 : 0.02),
    lambda: num(d.lambda) ?? m?.lambda ?? 0.01,
    rd:     num(d.rd)     ?? m?.rd     ?? 0,
    rs:     num(d.rs)     ?? m?.rs     ?? 0,
    cgs:    str(d.cgs)    ?? m?.cgs    ?? '0',
    cgd:    str(d.cgd)    ?? m?.cgd    ?? '0',
  };
}

export interface ResolvedOpAmpParams {
  gain: number; gbw: number; rin: string; rout: number; vRailDropHi: number; vRailDropLo: number;
}

export function resolveOpAmpParams(data: DeviceData): ResolvedOpAmpParams {
  const d = data ?? {};
  const m = getOpAmpModel(typeof d.model === 'string' ? d.model : undefined);
  return {
    gain:        num(d.gain)        ?? m?.gain        ?? 100000,
    gbw:         num(d.gbw)         ?? m?.gbw         ?? 0,
    rin:         str(d.rin)         ?? m?.rin         ?? '100MEG',
    rout:        num(d.rout)        ?? m?.rout        ?? 0.01,
    vRailDropHi: num(d.vRailDropHi) ?? m?.vRailDropHi ?? 0,
    vRailDropLo: num(d.vRailDropLo) ?? m?.vRailDropLo ?? 0,
  };
}


// ==========================================
// RF & Detector Diode Models
// ==========================================

export const DIODE_MODELS: DiodeModelDef[] = [
  {
    id: 'generic',
    name: 'Generic Silicon',
    description: 'Standard silicon junction diode (Vf≈0.7V)',
    vDrop: 0.7,
    is: 1e-14,
    rs: 0.1,
    n: 1.0,
    cjo: '0',
    tt: '0',
  },
  {
    id: '1n4148',
    name: '1N4148',
    description: 'Fast silicon switching diode (Vf≈0.7V, Cjo=4pF)',
    vDrop: 0.7,
    is: 2.52e-9,
    rs: 0.568,
    n: 1.752,
    cjo: '4p',
    tt: '6n',
  },
  {
    id: '1n34a',
    name: '1N34A (Germanium)',
    description: 'Classic germanium RF envelope detector diode (Vf≈0.25V, low Cjo)',
    vDrop: 0.25,
    is: 2e-6,
    rs: 5.0,
    n: 1.3,
    cjo: '0.8p',
    tt: '1n',
  },
  {
    id: '1n5711',
    name: '1N5711 (RF Schottky)',
    description: 'Low-capacitance RF Schottky barrier detector/mixer diode (Vf≈0.35V)',
    vDrop: 0.35,
    is: 3.15e-7,
    rs: 10.0,
    n: 1.08,
    cjo: '1.8p',
    tt: '0.1n',
  },
  {
    id: 'bat54',
    name: 'BAT54 (Schottky)',
    description: 'Small-signal Schottky diode (Vf≈0.32V, Cjo=7pF)',
    vDrop: 0.32,
    is: 1e-7,
    rs: 2.0,
    n: 1.05,
    cjo: '7p',
    tt: '5n',
  },
  {
    id: '1n4007',
    name: '1N4007',
    description: 'General-purpose 1A 1000V silicon power rectifier diode (Vf≈0.75V)',
    vDrop: 0.75,
    is: 7.02e-9,
    rs: 0.034,
    n: 1.8,
    cjo: '10p',
    tt: '5u',
  },
  {
    id: '1n5819',
    name: '1N5819 (Power Schottky)',
    description: '1A 40V Schottky barrier power rectifier diode (Vf≈0.35V)',
    vDrop: 0.35,
    is: 3.19e-5,
    rs: 0.045,
    n: 1.1,
    cjo: '110p',
    tt: '10n',
  },
];

export function getDiodeModel(modelId?: string): DiodeModelDef | undefined {
  return DIODE_MODELS.find(m => m.id.toLowerCase() === modelId?.toLowerCase());
}

export interface ResolvedDiodeParams {
  modelId?: string;
  vDrop: number;
  is: number;
  rs: number;
  n: number;
  cjo: string;
  tt: string;
}

export function resolveDiodeParams(data: DeviceData): ResolvedDiodeParams {
  const d = data ?? {};
  const m = getDiodeModel(typeof d.model === 'string' ? d.model : undefined);
  const rawDrop = num(d.v_drop);
  const vDrop = rawDrop !== undefined && rawDrop > 0 ? Math.max(0.05, rawDrop) : (m?.vDrop ?? 0.7);
  return {
    modelId: m?.id,
    vDrop,
    is: num(d.is) ?? m?.is ?? 1e-14,
    rs: num(d.rs) ?? m?.rs ?? 0.1,
    n: num(d.n) ?? (m ? m.n : vDrop / 0.7),
    cjo: str(d.cjo) ?? m?.cjo ?? '0',
    tt: str(d.tt) ?? m?.tt ?? '0',
  };
}

// ==========================================
// Varactor / Varicap Diode Models
// ==========================================

export const VARACTOR_MODELS: VaractorModelDef[] = [
  {
    id: 'bb105',
    name: 'BB105',
    description: 'VHF/UHF silicon tuning varactor (Cjo=20pF, M=0.5)',
    cjo: '20p',
    vj: 0.75,
    m: 0.5,
    rs: 0.5,
    is: 1e-14,
  },
  {
    id: 'mv2109',
    name: 'MV2109',
    description: 'Wide-range AM/FM tuning varactor (Cjo=68pF, M=0.48)',
    cjo: '68p',
    vj: 0.75,
    m: 0.48,
    rs: 0.8,
    is: 1e-14,
  },
  {
    id: 'smv1231',
    name: 'SMV1231',
    description: 'Hyperabrupt GHz RF varactor (Cjo=2.35pF, M=0.8)',
    cjo: '2.35p',
    vj: 1.5,
    m: 0.8,
    rs: 1.5,
    is: 1e-14,
  },
];

export function getVaractorModel(modelId?: string): VaractorModelDef | undefined {
  return VARACTOR_MODELS.find(m => m.id.toLowerCase() === modelId?.toLowerCase());
}

export interface ResolvedVaractorParams {
  cjo: string;
  vj: number;
  m: number;
  rs: number;
  is: number;
}

export function resolveVaractorParams(data: DeviceData): ResolvedVaractorParams {
  const d = data ?? {};
  const m = getVaractorModel(typeof d.model === 'string' ? d.model : undefined) ?? VARACTOR_MODELS[0];
  return {
    cjo: str(d.cjo) ?? m.cjo,
    vj: num(d.vj) ?? m.vj,
    m: num(d.m) ?? m.m,
    rs: num(d.rs) ?? m.rs,
    is: num(d.is) ?? m.is,
  };
}

// ==========================================
// JFET Models (RF LNA / Oscillator / Mixer)
// ==========================================

export const JFET_NJF_MODELS: JfetModelDef[] = [
  {
    id: 'generic',
    name: 'Generic NJF',
    polarity: 'njf',
    description: 'General-purpose N-channel JFET (Vto=-2V, Beta=1.5mA/V²)',
    vto: -2.0,
    beta: 1.5e-3,
    lambda: 0.01,
    rd: 1,
    rs: 1,
    cgs: '2p',
    cgd: '2p',
  },
  {
    id: 'j310',
    name: 'J310',
    polarity: 'njf',
    description: 'High-gm VHF/UHF RF N-channel JFET for LNAs, oscillators & mixers',
    vto: -3.5,
    beta: 3.0e-3,
    lambda: 0.005,
    rd: 1,
    rs: 1,
    cgs: '4.5p',
    cgd: '1.8p',
  },
  {
    id: '2n3819',
    name: '2N3819',
    polarity: 'njf',
    description: 'Classic VHF/UHF RF amplifier N-channel JFET (Vto=-3V)',
    vto: -3.0,
    beta: 1.3e-3,
    lambda: 0.004,
    rd: 1,
    rs: 1,
    cgs: '2.4p',
    cgd: '1.6p',
  },
  {
    id: 'mpf102',
    name: 'MPF102',
    polarity: 'njf',
    description: 'Popular RF/VHF oscillator & amplifier N-channel JFET',
    vto: -3.4,
    beta: 1.04e-3,
    lambda: 0.002,
    rd: 1,
    rs: 1,
    cgs: '2.8p',
    cgd: '2.4p',
  },
  {
    id: '2n5457',
    name: '2N5457',
    polarity: 'njf',
    description: 'Low-noise general-purpose audio/RF N-channel JFET',
    vto: -1.5,
    beta: 1.1e-3,
    lambda: 0.003,
    rd: 1,
    rs: 1,
    cgs: '2.3p',
    cgd: '2.3p',
  },
];

export const JFET_PJF_MODELS: JfetModelDef[] = [
  {
    id: 'generic',
    name: 'Generic PJF',
    polarity: 'pjf',
    description: 'General-purpose P-channel JFET (Vto=-2V, Beta=1mA/V²)',
    vto: -2.0,
    beta: 1.0e-3,
    lambda: 0.01,
    rd: 1,
    rs: 1,
    cgs: '2.5p',
    cgd: '2.5p',
  },
  {
    id: '2n5460',
    name: '2N5460',
    polarity: 'pjf',
    description: 'General-purpose P-channel JFET amplifier/switch',
    vto: -2.2,
    beta: 0.9e-3,
    lambda: 0.005,
    rd: 1,
    rs: 1,
    cgs: '3p',
    cgd: '2p',
  },
];

export function getJfetModel(polarity: 'njf' | 'pjf', modelId?: string): JfetModelDef | undefined {
  const list = polarity === 'njf' ? JFET_NJF_MODELS : JFET_PJF_MODELS;
  return list.find(m => m.id.toLowerCase() === modelId?.toLowerCase());
}

export interface ResolvedJfetParams {
  vto: number;
  beta: number;
  lambda: number;
  rd: number;
  rs: number;
  cgs: string;
  cgd: string;
}

export function resolveJfetParams(polarity: 'njf' | 'pjf', data: DeviceData): ResolvedJfetParams {
  const d = data ?? {};
  const m = getJfetModel(polarity, typeof d.model === 'string' ? d.model : undefined)
    ?? (polarity === 'njf' ? JFET_NJF_MODELS[0] : JFET_PJF_MODELS[0]);
  return {
    vto: num(d.vto) ?? m.vto,
    beta: num(d.beta) ?? m.beta,
    lambda: num(d.lambda) ?? m.lambda,
    rd: num(d.rd) ?? m.rd,
    rs: num(d.rs) ?? m.rs,
    cgs: str(d.cgs) ?? m.cgs,
    cgd: str(d.cgd) ?? m.cgd,
  };
}
