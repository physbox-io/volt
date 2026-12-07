import { describe, it, expect } from 'vitest';
import type { Node, Edge } from '@xyflow/react';
import {
  generatePcbLayout,
  generatePcbGcode,
  DEFAULT_PCB_OPTIONS,
} from '../src/utils/pcbExporter';
import {
  STANDARD_FOOTPRINTS,
  generateOnPcbAntennaFootprint,
  type AntennaCopperTrace,
} from '../src/utils/pcbFootprints';
import { layoutForCircuitAsync } from '../src/utils/pcbLayoutStore';
import { saveLayoutSnapshot } from '../src/utils/storage';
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

  it('excludes components marked excludeFromPcb from PCB layout and net extraction', () => {
    const nodes: Node[] = [
      node('rf_tx', 'rf_source', { mode: 'am', carrierFreqHz: 7.68, excludeFromPcb: true }),
      node('ant_tx', 'antenna_tx', { antennaType: 'pcb_loop', antennaFreqHz: 7.68, excludeFromPcb: true }),
      node('rf_rx', 'rf_source', { mode: 'rx', antennaType: 'coax_50', carrierFreqHz: 7.68 }),
      node('r1', 'resistor', { label: '1k', resistance: 1000 }),
      node('g1', 'ground', { label: 'GND' }),
    ];
    const edges: Edge[] = [
      wire('rf_tx', 'out', 'ant_tx', 'in'),
      wire('rf_tx', 'gnd', 'g1', 'in'),
      wire('ant_tx', 'gnd', 'g1', 'in'),
      wire('rf_rx', 'out', 'r1', 'in'),
      wire('r1', 'out', 'g1', 'in'),
      wire('rf_rx', 'gnd', 'g1', 'in'),
    ];
    const layout = generatePcbLayout(nodes, edges, { ...DEFAULT_PCB_OPTIONS, autoGrowBoard: true });
    const ids = layout.components.map(c => c.id);
    expect(ids).toContain('rf_rx');
    expect(ids).toContain('r1');
    expect(ids).not.toContain('rf_tx');
    expect(ids).not.toContain('ant_tx');
    expect(layout.unrouted).toEqual([]);
    expect(layout.completion).toBeCloseTo(1, 6);
  });

  it('generates zero self-intersecting spiral segments on PCB-LOOP-NFC and parametric PCB-LOOP-* footprints', () => {
    const segsIntersect = (a: AntennaCopperTrace, b: AntennaCopperTrace): boolean => {
      const eps = 1e-6;
      const orient = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) =>
        (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      const onSeg = (ax: number, ay: number, bx: number, by: number, px: number, py: number) =>
        px >= Math.min(ax, bx) - eps &&
        px <= Math.max(ax, bx) + eps &&
        py >= Math.min(ay, by) - eps &&
        py <= Math.max(ay, by) + eps;

      const o1 = orient(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1);
      const o2 = orient(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2);
      const o3 = orient(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1);
      const o4 = orient(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2);

      if (((o1 > eps && o2 < -eps) || (o1 < -eps && o2 > eps)) &&
          ((o3 > eps && o4 < -eps) || (o3 < -eps && o4 > eps))) {
        return true;
      }
      if (Math.abs(o1) <= eps && onSeg(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1)) return true;
      if (Math.abs(o2) <= eps && onSeg(a.x1, a.y1, a.x2, a.y2, b.x2, b.y2)) return true;
      if (Math.abs(o3) <= eps && onSeg(b.x1, b.y1, b.x2, b.y2, a.x1, a.y1)) return true;
      if (Math.abs(o4) <= eps && onSeg(b.x1, b.y1, b.x2, b.y2, a.x2, a.y2)) return true;
      return false;
    };

    const footprints = [
      STANDARD_FOOTPRINTS['PCB-LOOP-NFC'],
      generateOnPcbAntennaFootprint('loop', 7.68),
      generateOnPcbAntennaFootprint('loop', 125e3),
      generateOnPcbAntennaFootprint('loop', 13.56e6),
      generateOnPcbAntennaFootprint('loop', 27.12e6),
      generateOnPcbAntennaFootprint('loop', 144e6),
      generateOnPcbAntennaFootprint('loop', 2.44e9),
    ];

    for (const fp of footprints) {
      const segs = fp.copperTraces ?? [];
      expect(segs.length, fp.packageId).toBeGreaterThanOrEqual(4);
      for (let i = 0; i < segs.length; i++) {
        for (let j = i + 2; j < segs.length; j++) {
          expect(
            segsIntersect(segs[i], segs[j]),
            `${fp.packageId}: non-adjacent segments ${i} and ${j} cross on the same layer`
          ).toBe(false);
        }
      }
    }

    // Also verify PCB-LOOP-NFC routes cleanly with 0 DRC errors
    const nodes: Node[] = [
      node('ant1', 'antenna_tx', { antennaType: 'pcb_loop_nfc', resistance: 50 }),
      node('r1', 'resistor', { label: '50', resistance: 50 }),
      node('g1', 'ground', { label: 'GND' }),
    ];
    const edges: Edge[] = [
      wire('r1', 'out', 'ant1', 'in'),
      wire('ant1', 'gnd', 'g1', 'in'),
      wire('r1', 'in', 'g1', 'in'),
    ];
    const layout = generatePcbLayout(nodes, edges, { ...DEFAULT_PCB_OPTIONS, autoGrowBoard: true });
    expect(layout.violations.filter(v => v.severity === 'error')).toEqual([]);
    expect(layout.unrouted).toEqual([]);
    expect(layout.completion).toBeCloseTo(1, 6);
  });

  it('connects both outer shield pads (pad 2 and pad 3) of SMA-EDGE to GND', () => {
    const nodes: Node[] = [
      node('ant1', 'antenna_tx', { antennaType: 'coax_50', resistance: 50 }),
      node('r1', 'resistor', { label: '50', resistance: 50 }),
      node('g1', 'ground', { label: 'GND' }),
    ];
    const edges: Edge[] = [
      wire('r1', 'out', 'ant1', 'in'),
      wire('ant1', 'gnd', 'g1', 'in'),
      wire('r1', 'in', 'g1', 'in'),
    ];
    const layout = generatePcbLayout(nodes, edges, { ...DEFAULT_PCB_OPTIONS, autoGrowBoard: true });
    expect(layout.violations.filter(v => v.severity === 'error')).toEqual([]);
    expect(layout.unrouted).toEqual([]);
    expect(layout.completion).toBeCloseTo(1, 6);

    const antPads = layout.pads.filter(p => p.componentId === 'ant1');
    const pad1 = antPads.find(p => String(p.pinNumber) === '1');
    const pad2 = antPads.find(p => String(p.pinNumber) === '2');
    const pad3 = antPads.find(p => String(p.pinNumber) === '3');
    expect(pad1?.netId).toBeTruthy();
    expect(pad2?.netId).toBeTruthy();
    expect(pad3?.netId).toBe(pad2?.netId);
    expect(pad3?.netId).not.toBe(pad1?.netId);
  });

  it('reuses the cached layout snapshot across repeated layoutForCircuitAsync calls even when localStorage is unavailable', async () => {
    saveLayoutSnapshot(null);
    const nodes: Node[] = [
      node('r1', 'resistor', { label: '1k', resistance: 1000, voltageData: [0, 1, 2] }),
      node('r2', 'resistor', { label: '1k', resistance: 1000 }),
      node('g1', 'ground', { label: 'GND' }),
    ];
    const edges: Edge[] = [
      { ...wire('r1', 'out', 'r2', 'in'), type: 'smoothstep', data: { color: '#fff' } },
      { ...wire('r2', 'out', 'g1', 'in'), type: 'smoothstep', data: {} },
      { ...wire('r1', 'in', 'g1', 'in'), type: 'smoothstep', data: {} },
    ];

    const first = await layoutForCircuitAsync(nodes, edges, { autoGrowBoard: true });
    expect(first.snapshot).toBeDefined();
    const second = await layoutForCircuitAsync(nodes, edges, { autoGrowBoard: true });
    expect(second.snapshot?.boardKey).toBe(first.snapshot?.boardKey);
    expect(second.components).toEqual(first.components);
    expect(second.traces).toEqual(first.traces);
    saveLayoutSnapshot(null);
  });
});
