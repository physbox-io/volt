import { describe, it, expect } from 'vitest';
import { negotiateRoutes, type NegotiateGrid, type NegotiateNet } from '../src/utils/pcbNegotiate';
import { requiredConnections, routeBoard, type RoutePin, type RouterOptions } from '../src/utils/pcbRouter';

/** Negotiated routing: nets that block each other in any fixed order settle it between them. */

const blank = (cols: number, rows: number): NegotiateGrid =>
  ({ cols, rows, gridMm: 0.5, cells: new Int32Array(cols * rows) });
const at = (g: NegotiateGrid, x: number, y: number) => y * g.cols + x;
const opts = () => ({ spacingMm: 1, bendPenalty: 1.5, deadline: Date.now() + 5000 });

/** Least distance between two nets' trace cells, in mm. */
function closest(g: NegotiateGrid, a: number[][], b: number[][]): number {
  let d = Infinity;
  for (const p of a.flat()) for (const q of b.flat()) {
    d = Math.min(d, Math.hypot((p % g.cols) - (q % g.cols), Math.floor(p / g.cols) - Math.floor(q / g.cols)));
  }
  return d * g.gridMm;
}

describe('negotiateRoutes', () => {
  it('moves one net aside when two want the same gap', () => {
    const g = blank(40, 40);
    // A wall with a narrow gap in the middle and another low down.
    for (let y = 0; y < 40; y++) if (y !== 20 && !(y > 32 && y < 38)) g.cells[at(g, 20, y)] = -1;
    const nets: NegotiateNet[] = [
      { index: 1, pins: [at(g, 5, 18), at(g, 35, 18)] },
      { index: 2, pins: [at(g, 5, 22), at(g, 35, 22)] },
    ];
    const { branches, pieces } = negotiateRoutes(g, nets, opts());
    expect(pieces.map(p => p.length)).toEqual([1, 1]);
    expect(closest(g, branches[0], branches[1])).toBeGreaterThanOrEqual(1);
  });

  it('leaves an impossible crossing open, and the rest legal', () => {
    const g = blank(30, 30);
    // Two nets joining opposite edges of a closed box have to cross.
    const nets: NegotiateNet[] = [
      { index: 1, pins: [at(g, 0, 15), at(g, 29, 15)] },
      { index: 2, pins: [at(g, 15, 0), at(g, 15, 29)] },
    ];
    const { branches, pieces } = negotiateRoutes(g, nets, opts());
    expect(pieces.map(p => p.length).sort()).toEqual([1, 2]);
    expect(closest(g, branches[0], branches[1])).toBeGreaterThanOrEqual(1);
  });

  it('does not let diagonals cross between cells on a grid as coarse as the spacing', () => {
    const g: NegotiateGrid = { cols: 7, rows: 7, gridMm: 1, cells: new Int32Array(49) };
    const nets: NegotiateNet[] = [
      { index: 1, pins: [at(g, 0, 0), at(g, 6, 6)] },
      { index: 2, pins: [at(g, 5, 0), at(g, 0, 5)] },
    ];
    const { pieces } = negotiateRoutes(g, nets, opts());
    expect(pieces.map(p => p.length).sort()).toEqual([1, 2]);
  });

  it('counts a soldered link as joined', () => {
    const g = blank(30, 30);
    for (let y = 0; y < 30; y++) g.cells[at(g, 15, y)] = -1;
    const pins = [at(g, 3, 5), at(g, 12, 5), at(g, 18, 5), at(g, 27, 5)];
    expect(negotiateRoutes(g, [{ index: 1, pins }], opts()).pieces[0]).toHaveLength(2);
    expect(negotiateRoutes(g, [{ index: 1, pins, links: [[1, 2]] }], opts()).pieces[0]).toHaveLength(1);
  });
});

describe('routeBoard with crowded nets', () => {
  const options: RouterOptions = {
    boardWidthMm: 40, boardHeightMm: 40, gridMm: 0.25, traceWidthMm: 0.4, clearanceMm: 0.4,
    edgeClearanceMm: 1.5, bendPenalty: 1.5, budgetMs: 15000,
  } as RouterOptions;

  /** Random two- and four-pin nets on a 5mm pitch: more than any one order fits. */
  function board(seed: number): RoutePin[] {
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const spots = Array.from({ length: 36 }, (_, i) => ({ x: 5 + (i % 6) * 6, y: 5 + Math.floor(i / 6) * 6 }));
    spots.sort(() => rnd() - 0.5);
    const sizes = [6, 4, 3, 3, 2, 2, 2, 2];
    return sizes.flatMap((n, k) => spots.splice(0, n).map((p, i) => ({
      netId: `n${k}`, key: `c${k}_${i}-a`, componentId: `c${k}_${i}`, ...p, padRadiusMm: 0.9,
    })));
  }

  it('reports exactly the connections it is short, and keeps every net clear of the others', () => {
    for (const seed of [11, 12, 13]) {
      const pins = board(seed);
      const r = routeBoard(pins, options);
      const required = requiredConnections(pins);
      expect(r.completion).toBeCloseTo((required - r.unrouted.length) / required, 6);
      const samples = r.traces.flatMap(t => t.points.slice(1).flatMap((b, i) => {
        const a = t.points[i], n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.2));
        return Array.from({ length: n + 1 }, (_, k) => ({ net: t.netId, x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
      }));
      let least = Infinity;
      for (const a of samples) {
        for (const b of samples) if (a.net < b.net) least = Math.min(least, Math.hypot(a.x - b.x, a.y - b.y));
        for (const p of pins) if (p.netId !== a.net) least = Math.min(least, Math.hypot(a.x - p.x, a.y - p.y) - p.padRadiusMm + 0.2);
      }
      // Centreline spacing, less what sampling a diagonal on the grid can lose.
      expect(least).toBeGreaterThan(0.75);
    }
  }, 60_000);
});
