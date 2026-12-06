import type { PartEmitter } from '../part';
import { numParam } from '../params';
import { parseEngValue } from '../../engValue';

export interface CrystalPreset {
  id: string;
  label: string;
  freqHz: number;
  q: number;
  rm: number;
  c0: number;
}

export const CRYSTAL_PRESETS: CrystalPreset[] = [
  { id: '455khz', label: '455 kHz', freqHz: 455e3, q: 2000, rm: 50, c0: 10e-12 },
  { id: '1mhz', label: '1 MHz', freqHz: 1e6, q: 10000, rm: 100, c0: 5e-12 },
  { id: '3.579mhz', label: '3.579 MHz', freqHz: 3.579545e6, q: 25000, rm: 60, c0: 5e-12 },
  { id: '10.7mhz', label: '10.7 MHz', freqHz: 10.7e6, q: 20000, rm: 30, c0: 4.5e-12 },
  { id: '16mhz', label: '16 MHz', freqHz: 16e6, q: 30000, rm: 25, c0: 4e-12 },
  { id: '27mhz', label: '27 MHz', freqHz: 27e6, q: 25000, rm: 20, c0: 3.5e-12 },
  { id: '100mhz', label: '100 MHz', freqHz: 100e6, q: 15000, rm: 35, c0: 3e-12 },
];

export interface ResolvedCrystalBvd {
  freqHz: number;
  lm: number;
  cm: number;
  rm: number;
  c0: number;
  q: number;
}

/**
 * Computes Butterworth-Van Dyke (BVD) equivalent parameters (Lm, Cm, Rm, C0)
 * from frequency + Q (or explicit Lm/Cm/Rm/C0 overrides).
 */
export function resolveCrystalBvd(data: Record<string, unknown> | undefined): ResolvedCrystalBvd {
  const d = data ?? {};
  const presetId = typeof d.preset === 'string' ? d.preset.toLowerCase() : undefined;
  const preset = presetId
    ? CRYSTAL_PRESETS.find(p => p.id === presetId)
    : undefined;
  const freqHz = Math.max(1e3, numParam(d, 'frequency', preset?.freqHz ?? 10.7e6));
  const q = Math.max(50, numParam(d, 'q', preset?.q ?? 20000));
  const rm = Math.max(1, numParam(d, 'rm', preset?.rm ?? 30));
  const parseVal = (v: unknown): number | undefined => {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
    if (typeof v === 'string' && v.trim()) {
      const p = parseEngValue(v);
      if (p !== null && p > 0) return p;
    }
    return undefined;
  };
  const w0 = 2 * Math.PI * freqHz;
  const lm = parseVal(d.lm) ?? (q * rm) / w0;
  const cm = parseVal(d.cm) ?? 1 / (w0 * w0 * lm);
  const c0 = parseVal(d.c0) ?? preset?.c0 ?? 4.5e-12;
  return { freqHz, lm, cm, rm, c0, q };
}

export const crystal: PartEmitter = {
  emit: (node, { net }) => {
    const { lm, cm, rm, c0 } = resolveCrystalBvd(node.data as Record<string, unknown>);
    const nIn = net('in');
    const nOut = net('out');
    const n1 = `int_xtal1_${node.id}`;
    const n2 = `int_xtal2_${node.id}`;
    const fmt = (v: number) => Number(v.toPrecision(7)).toString();
    const ic = numParam(node.data, 'ic', NaN);
    const icPart = Number.isFinite(ic) ? ` IC=${ic}` : '';
    return `R_xtal_${node.id} ${nIn} ${n1} ${fmt(rm)}\n`
      + `L_xtal_${node.id} ${n1} ${n2} ${fmt(lm)}${icPart}\n`
      + `C_xtal_${node.id} ${n2} ${nOut} ${fmt(cm)}\n`
      + `C0_xtal_${node.id} ${nIn} ${nOut} ${fmt(c0)}\n`;
  },
};
