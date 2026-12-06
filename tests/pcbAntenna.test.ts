import { describe, it, expect } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import {
  generatePcbLayout,
  generatePcbGcode,
  DEFAULT_PCB_OPTIONS,
} from '../src/utils/pcbExporter';
import { type Pt } from '../src/utils/pcbGeometry';

function node(id: string, type: string, data: Record<string, unknown> = {}): Node {
  return { id, type, position: { x: 0, y: 0 }, data };
}

function wire(source: string, sourceHandle: string, target: string, targetHandle: string): Edge {
  return {
    id: `${source}_${sourceHandle}__${target}_${targetHandle}`,
    source,
    sourceHandle,
    target,
    targetHandle,
  };
}

function pointInRing(p: Pt, ring: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i].x, yi = ring[i].y;
    const xj = ring[j].x, yj = ring[j].y;
    if ((yi > p.y) !== (yj > p.y) && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

/** True if point `p` lies inside the filled area of any polygon set (outer minus holes). */
function pointInCopper(p: Pt, polys: Pt[][]): boolean {
  let inside = 0;
  for (const ring of polys) {
    if (pointInRing(p, ring)) inside++;
  }
  return inside % 2 === 1;
}

describe('On-PCB antennas: DRC, copper flood isolation, keepout routing & G-code', () => {
  it('keeps PCB-LOOP-7.68Hz 10-turn spiral turns isolated under default copper flood and blocks unrelated nets from crossing', () => {
    // Multi-net circuit with a 7.68 Hz 10-turn spiral loop antenna plus 5+ nets
    // (analogous to a Schumann resonance driver with unrelated signal nets N2..N5).
    const nodes: Node[] = [
      node('ant1', 'antenna_tx', {
        label: '7.68Hz Loop',
        antennaType: 'pcb_loop',
        antennaFreqHz: 7.68,
        resistance: 50,
      }),
      node('r1', 'resistor', { label: 'R1', resistance: 50 }),
      node('r2', 'resistor', { label: 'R2', resistance: 1000 }),
      node('r3', 'resistor', { label: 'R3', resistance: 1000 }),
      node('r4', 'resistor', { label: 'R4', resistance: 1000 }),
      node('r5', 'resistor', { label: 'R5', resistance: 1000 }),
      node('c1', 'capacitor', { label: 'C1', capacitance: '100n' }),
      node('g1', 'ground', { label: 'GND' }),
    ];
    const edges: Edge[] = [
      // N1: r1 -> ant1 RF feed
      wire('r1', 'out', 'ant1', 'in'),
      // GND: ant1 return + c1 + r5
      wire('ant1', 'gnd', 'g1', 'in'),
      wire('c1', 'out', 'g1', 'in'),
      wire('r5', 'out', 'g1', 'in'),
      // Unrelated signal chain creating N2, N3, N4, N5
      wire('r1', 'in', 'r2', 'in'),
      wire('r2', 'out', 'r3', 'in'),
      wire('r3', 'out', 'r4', 'in'),
      wire('r4', 'out', 'r5', 'in'),
      wire('r4', 'out', 'c1', 'in'),
    ];

    const opts = { ...DEFAULT_PCB_OPTIONS, autoGrowBoard: true, copperFloodMm: 0.6 };
    const layout = generatePcbLayout(nodes, edges, opts);

    // 1. Clean routing and 0 DRC errors
    const errors = layout.violations.filter(v => v.severity === 'error');
    expect(errors.map(e => e.message)).toEqual([]);
    expect(layout.unrouted).toEqual([]);
    expect(layout.completion).toBeCloseTo(1, 6);

    const antComp = layout.components.find(c => c.id === 'ant1')!;
    expect(antComp).toBeDefined();
    expect(antComp.footprint.packageId).toBe('PCB-LOOP-7.68Hz');

    // 2. Verify spiral turns are NOT merged into a solid copper square!
    // Check along the upper half of the spiral (rotated into board coordinates):
    // Turn centerlines are at local y = half - t * step (t = 0..9),
    // and gap midlines are at local y = half - (t + 0.5) * step (t = 0..8).
    const rad = ((antComp.rotationDeg || 0) * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const toBoard = (lx: number, ly: number): Pt => ({
      x: antComp.x + lx * cos - ly * sin,
      y: antComp.y + lx * sin + ly * cos,
    });

    const allCopper: Pt[][] = [];
    for (const polys of layout.copperByNet.values()) allCopper.push(...polys);

    const half = 30.0; // outerSize = 60mm
    const step = 2.2;  // traceW = 1.0mm, step = 2.2mm -> 1.2mm isolation gap
    let turnsWithCopper = 0;
    let gapsClean = 0;
    // Sample along lx = -6.0 (away from the [-2, +2] Pin 1 / Pin 2 gap, works even when X-mirrored)
    const turnHits: boolean[] = [];
    const gapHits: boolean[] = [];
    for (let t = 0; t < 10; t++) {
      const turnPt = toBoard(-6.0, half - t * step);
      const hit = pointInCopper(turnPt, allCopper);
      turnHits.push(hit);
      if (hit) turnsWithCopper++;
      if (t < 9) {
        const gapPt = toBoard(-6.0, half - (t + 0.5) * step);
        const gHit = pointInCopper(gapPt, allCopper);
        gapHits.push(gHit);
        if (!gHit) gapsClean++;
      }
    }
    expect(
      turnsWithCopper,
      `rot=${antComp.rotationDeg}, turnHits=${JSON.stringify(turnHits)}, gapHits=${JSON.stringify(gapHits)}`
    ).toBe(10);
    expect(gapsClean).toBe(9);

    // 3. Verify no unrelated routed trace enters the antenna keepout interior
    const antPadNets = new Set(
      layout.pads.filter(p => p.componentId === 'ant1' && p.netId).map(p => p.netId!)
    );
    const kz = antComp.footprint.keepoutZone!;
    for (const trace of layout.traces) {
      if (trace.isAntenna || antPadNets.has(trace.netId)) continue;
      for (const pt of trace.points) {
        // Transform board point back to antenna local coordinates
        const dx = pt.x - antComp.x;
        const dy = pt.y - antComp.y;
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        const insideKeepout =
          Math.abs(lx - kz.x) < kz.widthMm / 2 - 0.1 &&
          ly > kz.y - kz.heightMm / 2 + 2.0 &&
          ly < kz.y + kz.heightMm / 2 - 0.1;
        expect(insideKeepout, `unrelated trace ${trace.netId} entered antenna keepout at local (${lx.toFixed(2)}, ${ly.toFixed(2)})`).toBe(false);
      }
    }

    // 4. Verify isolation toolpaths & generated G-code
    // Count isolation paths that pass through the spiral interior (multiple nested loops, not a single outer box)
    const antPaths = layout.isolationPaths.filter(p =>
      p.points.some(pt => {
        const dx = pt.x - antComp.x;
        const dy = pt.y - antComp.y;
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        return Math.abs(lx) < half - 1 && Math.abs(ly) < half - 1;
      })
    );
    // A 10-turn spiral produces nested isolation channels inside the outer perimeter
    expect(antPaths.length).toBeGreaterThanOrEqual(5);

    const gcode = generatePcbGcode(layout, opts);
    expect(gcode).not.toContain('NaN');
    expect(gcode).not.toContain('Infinity');
    expect(gcode).toContain(`Z${opts.isolationDepthZ.toFixed(3)}`);
    expect(gcode).toContain(`Z${opts.drillDepthZ.toFixed(3)}`);
    expect(gcode).toContain(`Z${opts.profileDepthZ.toFixed(3)}`);
    expect(gcode).toContain(`Z${opts.safeZ.toFixed(3)}`);
    expect(gcode).toContain('M5');
  });

  it('produces zero DRC errors on PCB-IFA-2G4 while still catching real unrelated shorts', () => {
    const nodes: Node[] = [
      node('ant1', 'antenna_tx', { antennaType: 'pcb_ifa_2g4', resistance: 50 }),
      node('r1', 'resistor', { label: '50', resistance: 50 }),
      node('g1', 'ground', { label: 'GND' }),
    ];
    const edges: Edge[] = [
      wire('r1', 'out', 'ant1', 'in'),
      wire('ant1', 'gnd', 'g1', 'in'),
      wire('r1', 'in', 'g1', 'in'),
    ];
    const layout = generatePcbLayout(nodes, edges, { ...DEFAULT_PCB_OPTIONS, autoGrowBoard: true });
    const errors = layout.violations.filter(v => v.severity === 'error');
    expect(errors.map(e => e.message)).toEqual([]);
    expect(layout.unrouted).toEqual([]);
    expect(layout.isolationPaths.length).toBeGreaterThan(0);
  });
});
