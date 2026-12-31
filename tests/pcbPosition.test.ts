import { describe, it, expect } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { generatePcbLayout, layoutArrangement } from '../src/utils/pcbExporter';

/** `data.pcbPosition`: a board arrangement the schematic does not have to be drawn like. */

const r = (id: string, x: number, y: number, pcbPosition?: unknown): Node =>
  ({ id, type: 'resistor', position: { x, y }, data: { resistance: 1000, ...(pcbPosition ? { pcbPosition } : {}) } });
const edges: Edge[] = [
  { id: 'a', source: 'r1', sourceHandle: 'out', target: 'r2', targetHandle: 'in' },
  { id: 'b', source: 'r2', sourceHandle: 'out', target: 'r3', targetHandle: 'in' },
];
const placed = (nodes: Node[]) =>
  Object.fromEntries(layoutArrangement(nodes, edges, { routingBudgetMs: 0 }).components.map(c => [c.id, c]));

describe('a part with its own board position', () => {
  it('goes there, whatever the schematic says', () => {
    const asDrawn = placed([r('r1', 0, 0), r('r2', 200, 0), r('r3', 400, 300)]);
    expect(asDrawn.r1.x).toBeLessThan(asDrawn.r3.x);
    const own = placed([
      r('r1', 0, 0, { x: 40, y: 0 }), r('r2', 200, 0, { x: 20, y: 0 }), r('r3', 400, 300, { x: 0, y: 30 }),
    ]);
    expect(own.r1.x).toBeGreaterThan(own.r2.x);
    expect(own.r2.x).toBeGreaterThan(own.r3.x);
  });

  it('makes the same board as a schematic drawn that way', () => {
    const at = [[40, 0], [20, 0], [0, 30]];
    const drawn = generatePcbLayout(at.map(([x, y], i) => r(`r${i + 1}`, x, y)), edges);
    const own = generatePcbLayout(at.map(([x, y], i) => r(`r${i + 1}`, i * 200, 0, { x, y })), edges);
    expect(own.components.map(c => [c.x, c.y, c.rotationDeg])).toEqual(drawn.components.map(c => [c.x, c.y, c.rotationDeg]));
    expect(own.completion).toBe(1);
  });

  it('turns to the rotation given, in quarter turns only', () => {
    const own = placed([r('r1', 0, 0, { x: 0, y: 0, rotationDeg: 270 }), r('r2', 200, 0, { x: 20, y: 0, rotationDeg: 45 }), r('r3', 400, 0, { x: 40, y: 30 })]);
    expect([own.r1.rotationDeg, own.r2.rotationDeg, own.r3.rotationDeg]).toEqual([270, 0, 0]);
    expect(own.r1.heightMm).toBeGreaterThan(own.r1.widthMm);
  });

  it('leaves a part without one somewhere legal, and ignores a broken one', () => {
    const { overlaps } = layoutArrangement(
      [r('r1', 0, 0, { x: 0, y: 0 }), r('r2', 9000, 0), r('r3', 400, 0, { x: 40, y: 30 })], edges, { routingBudgetMs: 0 });
    expect(overlaps).toBe(0);
    const plain = placed([r('r1', 0, 0), r('r2', 200, 0), r('r3', 400, 300)]);
    const broken = placed([r('r1', 0, 0, { x: 'left', y: 0 }), r('r2', 200, 0), r('r3', 400, 300)]);
    expect(broken.r1.x).toBe(plain.r1.x);
  });
});
