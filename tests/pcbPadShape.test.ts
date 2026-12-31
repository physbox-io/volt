import { describe, it, expect } from 'vitest';
import { generatePcbLayout, padPolygon, padReach, DEFAULT_PCB_OPTIONS, type PcbLayoutResult } from '../src/utils/pcbExporter';
import { routeBoard, type RoutePin, type RouterOptions } from '../src/utils/pcbRouter';
import type { PadSpec } from '../src/utils/pcbFootprints';
import { presets } from '../src/utils/presets';

/** Pads are kept clear of by their outline, corners included, not by a circle through their sides. */

type P = { x: number; y: number };
const toSeg = (p: P, a: P, b: P) => {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
};
/** Least gap from a trace centreline to a polygon's edge. */
const gapTo = (points: P[], poly: P[]) => {
  let d = Infinity;
  for (let i = 0; i + 1 < points.length; i++) for (let k = 0; k < poly.length; k++) {
    const a = points[i], b = points[i + 1], c = poly[k], e = poly[(k + 1) % poly.length];
    d = Math.min(d, toSeg(a, c, e), toSeg(b, c, e), toSeg(c, a, b), toSeg(e, a, b));
  }
  return d;
};
// A trace is drawn between cells, so half a diagonal step may cut in by this much at most.
const GRID_SAG = 0.03;

const spec = (shape: PadSpec['shape'], padWidth: number, padHeight: number): PadSpec =>
  ({ pinNumber: 1, x: 0, y: 0, padWidth, padHeight, shape, drillDiameter: 0 });

describe('padReach', () => {
  it('is the outline padPolygon cuts, for every shape, turned either way', () => {
    for (const s of [spec('rect', 1.6, 1.6), spec('rect', 2.4, 0.6), spec('oval', 2.4, 1.2), spec('circle', 1.8, 1.8)]) {
      for (const rot of [0, 90] as const) {
        const { padRadiusMm: r, coreXMm: cx, coreYMm: cy } = padReach(s, rot, 0.1);
        const poly = padPolygon({ componentId: 'a', handleId: '1', pinNumber: 1, netId: null, x: 0, y: 0, spec: s } as never, rot, 0.1);
        for (const p of poly) {
          const d = Math.hypot(Math.max(0, Math.abs(p.x) - cx), Math.max(0, Math.abs(p.y) - cy));
          expect(Math.abs(d - r), `${s.shape} ${rot}`).toBeLessThan(0.03);
        }
      }
    }
  });
});

describe('routing past pads', () => {
  const opts = {
    boardWidthMm: 30, boardHeightMm: 30, gridMm: 0.25, traceWidthMm: 0.4, clearanceMm: 0.4,
    edgeClearanceMm: 1, bendPenalty: 1.5, budgetMs: 2000,
  } as RouterOptions;
  const pin = (netId: string, key: string, x: number, y: number, more: Partial<RoutePin> = {}): RoutePin =>
    ({ netId, key, componentId: key, x, y, padRadiusMm: 0.5, ...more });

  it('goes round the corner of a square pad at full clearance', () => {
    // On the diagonal, where a circle through the pad's sides lets a trace cut the corner.
    const pads = [pin('A', 'a', 8, 22), pin('A', 'b', 22, 8), pin('B', 'c', 15, 15, { padRadiusMm: 0, coreXMm: 2, coreYMm: 2 }), pin('B', 'd', 3, 3)];
    const r = routeBoard(pads, opts);
    expect(r.completion).toBe(1);
    const square = [{ x: 13, y: 13 }, { x: 17, y: 13 }, { x: 17, y: 17 }, { x: 13, y: 17 }];
    for (const t of r.traces.filter(t => t.netId === 'A')) {
      expect(gapTo(t.points, square) - 0.2).toBeGreaterThanOrEqual(0.4 - GRID_SAG);
    }
  });

  it('uses the room beside a long thin pad', () => {
    // Two long pads end to end across the way, with 1.6mm between their flanks and the walls.
    const wall = (y: number) => Array.from({ length: 30 }, (_, i) => ({ x: i + 0.5, y, radiusMm: 0.5 }));
    const long = { x: 15, y: 15, radiusMm: 0, coreXMm: 4, coreYMm: 0.3 };
    const pins = [pin('A', 'a', 4, 15), pin('A', 'b', 26, 15)];
    expect(routeBoard(pins, { ...opts, obstacles: [...wall(12.5), ...wall(17.5), long] }).completion).toBe(1);
    // As a circle the same pad shuts the corridor.
    expect(routeBoard(pins, { ...opts, obstacles: [...wall(12.5), ...wall(17.5), { x: 15, y: 15, radiusMm: 4 }] }).completion).toBe(0);
  });

  it('holds the clearance to every pad of real boards', () => {
    const keys = ['timer555Blink', 'bjtAmp', 'opAmpAmp', 'boostConverter'] as (keyof typeof presets)[];
    for (const key of keys) {
      const L: PcbLayoutResult = generatePcbLayout(presets[key].nodes, presets[key].edges, { ...DEFAULT_PCB_OPTIONS, placementSearch: false });
      const turn = new Map(L.components.map(c => [c.id, c.rotationDeg]));
      let least = Infinity;
      for (const t of L.traces) for (const p of L.pads) {
        if (p.netId === t.netId) continue;
        // Antenna copper is part of its footprint, not something the router laid.
        least = Math.min(least, gapTo(t.points, padPolygon(p, turn.get(p.componentId)!, 0)) - DEFAULT_PCB_OPTIONS.traceWidthMm / 2);
      }
      expect(least, String(key)).toBeGreaterThanOrEqual(DEFAULT_PCB_OPTIONS.clearanceMm);
    }
  }, 90_000);
});
