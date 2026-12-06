import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { estimateBjtCollectorCurrent } from '../src/utils/deviceModels';
import { generateSpiceNetlist } from '../src/utils/spice';
import { AC_DRIVE_TYPES } from '../src/utils/probePoints';
import { classABamp, heltecGPIOToCYDSpeakerHIL } from '../src/utils/presets';
import { resolveFootprint } from '../src/utils/pcbFootprints';
import { generatePcbLayout, DEFAULT_PCB_OPTIONS } from '../src/utils/pcbExporter';

describe('dogfood audio + HIL + PCB fixes', () => {
  it('estimates BJT collector current accurately in active region and ~0A in cutoff', () => {
    // Class-AB quiescent point from classABamp: Vc=12V, Vb=6.628V, Ve=6.00635V, bf=200
    const iqNpn = estimateBjtCollectorCurrent('npn', { bf: 200 }, 12, 6.628, 6.00635);
    expect(iqNpn).toBeGreaterThan(2e-4);
    expect(iqNpn).toBeLessThan(4e-4); // ~0.29 mA, NOT 120 mA (|Vce|/50)

    // Cut-off NPN with 12V across Vce: should be ~0 A, not 240 mA
    const cutoffNpn = estimateBjtCollectorCurrent('npn', { bf: 200 }, 12, 0, 0);
    expect(cutoffNpn).toBeLessThan(1e-9);

    // Active PNP complement: Ve=6.00V, Vb=5.378V, Vc=0V
    const iqPnp = estimateBjtCollectorCurrent('pnp', { bf: 200 }, 0, 5.378, 6.0);
    expect(iqPnp).toBeGreaterThan(2e-4);
    expect(iqPnp).toBeLessThan(4e-4);

    // Cut-off PNP
    const cutoffPnp = estimateBjtCollectorCurrent('pnp', { bf: 200 }, 0, 12, 6);
    expect(cutoffPnp).toBeLessThan(1e-9);
  });

  it('supports microphone as an AC sweep source and emits AC 1 excitation', () => {
    expect(AC_DRIVE_TYPES.has('microphone')).toBe(true);

    const nodes: Node[] = [
      { id: 'mic1', type: 'microphone', position: { x: 0, y: 0 }, data: { label: 'Mic', amplification: 50 } },
      { id: 'r1', type: 'resistor', position: { x: 100, y: 0 }, data: { label: '10k' } },
      { id: 'g1', type: 'ground', position: { x: 100, y: 100 }, data: { label: 'GND' } },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'mic1', target: 'r1', sourceHandle: 'out', targetHandle: 'in' },
      { id: 'e2', source: 'r1', target: 'g1', sourceHandle: 'out', targetHandle: 'in' },
      { id: 'e3', source: 'mic1', target: 'g1', sourceHandle: 'gnd', targetHandle: 'in' },
    ];

    const built = generateSpiceNetlist(nodes, edges, {
      analysis: { kind: 'ac', sourceNodeId: 'mic1', fStart: 20, fStop: 20000, pointsPerDecade: 10 },
    });
    expect(built.netlist).toMatch(/V_mic1 int_mic_mic1 0 DC 0 AC 1/);
  });

  it('wires heltec1.GND to ground in heltecGPIOToCYDSpeakerHIL and fixes classABamp r2 orientation', () => {
    const r2 = classABamp.nodes.find(n => n.id === 'r2');
    expect(r2?.data.orientation).toBe('horizontal');

    const cydNet = generateSpiceNetlist(heltecGPIOToCYDSpeakerHIL.nodes, heltecGPIOToCYDSpeakerHIL.edges, {
      analysis: { kind: 'op' },
    });
    expect(cydNet.portToNet['heltec1-GND']).toBe('0');
  });

  it('maps high-power BJT models (2n3055, mj2955) to TO-220 instead of TO-92', () => {
    expect(resolveFootprint(undefined, 'npn', 3, { model: '2n3055' }).packageId).toBe('TO-220');
    expect(resolveFootprint(undefined, 'pnp', 3, { model: 'mj2955' }).packageId).toBe('TO-220');
    expect(resolveFootprint(undefined, 'npn', 3, { model: '2n2222' }).packageId).toBe('TO-92');
    expect(resolveFootprint(undefined, 'pnp', 3, { model: '2n2907' }).packageId).toBe('TO-92');
  });

  it('renders 2-layer composite legend in a dedicated footer strip below the board', () => {
    const nodes: Node[] = [
      { id: 'v1', type: 'voltage', position: { x: 0, y: 0 }, data: { label: '5V' } },
      { id: 'r1', type: 'resistor', position: { x: 100, y: 0 }, data: { label: '1k' } },
      { id: 'g1', type: 'ground', position: { x: 100, y: 100 }, data: { label: 'GND' } },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'v1', target: 'r1', sourceHandle: 'pos', targetHandle: 'in' },
      { id: 'e2', source: 'r1', target: 'g1', sourceHandle: 'out', targetHandle: 'in' },
      { id: 'e3', source: 'v1', target: 'g1', sourceHandle: 'neg', targetHandle: 'in' },
    ];
    const layout = generatePcbLayout(nodes, edges, { ...DEFAULT_PCB_OPTIONS, layers: 2 });
    expect(layout.svgComposite).toBeTruthy();

    const vbMatch = layout.svgComposite!.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    const legMatch = layout.svgComposite!.match(/class="pcb-legend"[^>]*transform="translate\(([\d.]+), ([\d.]+)\)"/);
    expect(vbMatch).toBeTruthy();
    expect(legMatch).toBeTruthy();

    const vhBase = layout.boardHeightMm + layout.boardOriginMm * 2;
    const vbHeight = Number(vbMatch![2]);
    const legendY = Number(legMatch![2]);
    expect(vbHeight).toBeGreaterThan(vhBase + 4);
    expect(legendY).toBeGreaterThan(vhBase);
  });
});
