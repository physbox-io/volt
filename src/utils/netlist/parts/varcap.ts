import type { PartEmitter } from '../part';
import { parseEngValue } from '../../engValue';
import { numParam } from '../params';

/**
 * Resolves a variable/trimmer capacitor's instantaneous capacitance in Farads
 * from `minCapacitance`, `maxCapacitance`, and `position` (0..1 or 0..100).
 */
export function resolveVarcapFarads(data: Record<string, unknown> | undefined): number {
  const d = data ?? {};
  const parseCap = (v: unknown, fallback: number): number => {
    if (typeof v === 'number' && Number.isFinite(v) && v > 0) return v;
    if (typeof v === 'string' && v.trim()) {
      const p = parseEngValue(v);
      if (p !== null && p > 0) return p;
    }
    return fallback;
  };
  const cMin = parseCap(d.minCapacitance ?? d.cMin, 10e-12);
  const cMax = Math.max(cMin, parseCap(d.maxCapacitance ?? d.cMax, 365e-12));
  const rawPos = numParam(d, 'position', 0.5);
  // Accept both 0..1 fraction and 0..100 percentage (values > 1 treated as %)
  const frac = rawPos > 1 ? Math.max(0, Math.min(1, rawPos / 100)) : Math.max(0, Math.min(1, rawPos));
  return cMin + (cMax - cMin) * frac;
}

export const varcap: PartEmitter = {
  emit: (node, { net }) => {
    const c = resolveVarcapFarads(node.data as Record<string, unknown>);
    const val = Number(c.toPrecision(6)).toString();
    const ic = numParam(node.data, 'ic', NaN);
    const icPart = Number.isFinite(ic) ? ` IC=${ic}` : '';
    return `C_${node.id} ${net('in')} ${net('out')} ${val}${icPart}\n`;
  },
};
