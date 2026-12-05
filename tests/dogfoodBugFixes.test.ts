import { describe, expect, it } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import { executeMcuCode, runSketches } from '../src/utils/mcu';
import { resolveFootprint } from '../src/utils/pcbFootprints';
import { resolveHandleToPin } from '../src/utils/pcbNets';
import { generatePcbLayout } from '../src/utils/pcbExporter';
import { MCU_PRESETS } from '../src/utils/mcuConfig';

describe('Volt MCP dogfooding regression fixes', () => {
  it('keeps MCU state JSON-serializable and structuredClone-safe while resuming across slices', () => {
    const code = `
      pinMode('D0', OUTPUT);
      let state = 0;
      let simLength = 25;
      while (true) {
        state = state ? 0 : 1;
        digitalWrite('D0', state);
        Serial.println('t=' + millis() + ' state=' + state);
        sleep(simLength);
      }
    `;
    const node: Node = {
      id: 'mcu1',
      type: 'mcu',
      position: { x: 0, y: 0 },
      data: { label: 'ATtiny85 Blinker', code },
    };

    const slice1 = runSketches([node], 0.06);
    expect(slice1.logs.mcu1.some(l => l.includes('Compilation Error'))).toBe(false);
    expect(slice1.logs.mcu1.length).toBeGreaterThanOrEqual(2);

    // Must not throw circular JSON or DataCloneError (Generator)
    expect(() => JSON.stringify(node)).not.toThrow();
    expect(() => structuredClone(node)).not.toThrow();

    // Resuming across a second slice preserves the live generator state
    const slice2 = runSketches([node], 0.06);
    expect(slice2.logs.mcu1.some(l => l.startsWith('t=75'))).toBe(true);
  });

  it('allows user MCU code to declare variables named state and simLength', () => {
    const res = executeMcuCode(
      `let state = 1; let simLength = 10; pinMode('D0', OUTPUT); digitalWrite('D0', state); sleep(simLength);`,
      0.02,
      {},
    );
    expect(res.logs.some(l => l.includes('SyntaxError'))).toBe(false);
    expect(res.pwlOutputs.D0?.some(p => p.v === 5)).toBe(true);
  });

  it('rejects invalid passive handles (a/b) on resistors and capacitors in PCB pin resolution', () => {
    const rFp = resolveFootprint(undefined, 'resistor');
    expect(resolveHandleToPin('resistor', 'in', rFp)).toBeDefined();
    expect(resolveHandleToPin('resistor', 'out', rFp)).toBeDefined();
    expect(resolveHandleToPin('resistor', 'a', rFp)).toBeUndefined();
    expect(resolveHandleToPin('resistor', 'b', rFp)).toBeUndefined();

    const cFp = resolveFootprint(undefined, 'capacitor');
    expect(resolveHandleToPin('capacitor', 'a', cFp)).toBeUndefined();
    expect(resolveHandleToPin('capacitor', 'in', cFp)).toBeDefined();
  });

  it('selects TO-92 for bs170/2n7000, SOT-23 for bss84, and TO-220 for power MOSFETs', () => {
    expect(resolveFootprint(undefined, 'nmos', undefined, { model: 'bs170' }).packageId).toBe('TO-92');
    expect(resolveFootprint(undefined, 'nmos', undefined, { model: '2n7000' }).packageId).toBe('TO-92');
    expect(resolveFootprint(undefined, 'pmos', undefined, { model: 'bss84' }).packageId).toBe('SOT-23');
    expect(resolveFootprint(undefined, 'nmos', undefined, { model: 'irf540n' }).packageId).toBe('TO-220');
    expect(resolveFootprint(undefined, 'nmos').packageId).toBe('TO-220');
  });

  it('populates handleId on unconnected MCU pads in PCB layout', () => {
    const mcuConfig = MCU_PRESETS.find(p => p.key === 'dip8_standard')!.config;
    const nodes: Node[] = [
      { id: 'mcu1', type: 'mcu', position: { x: 100, y: 100 }, data: { label: 'ATtiny85', mcuConfig } },
      { id: 'r1', type: 'resistor', position: { x: 300, y: 100 }, data: { label: '1k' } },
      { id: 'g1', type: 'ground', position: { x: 300, y: 200 }, data: { label: 'GND' } },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'mcu1', sourceHandle: 'D0', target: 'r1', targetHandle: 'in' },
      { id: 'e2', source: 'r1', sourceHandle: 'out', target: 'g1', targetHandle: 'in' },
      { id: 'e3', source: 'mcu1', sourceHandle: 'GND', target: 'g1', targetHandle: 'in' },
    ];

    const layout = generatePcbLayout(nodes, edges);
    const mcuPads = layout.pads.filter(p => p.componentId === 'mcu1');
    expect(mcuPads.length).toBe(8);
    expect(mcuPads.every(p => p.handleId.length > 0)).toBe(true);
    const handles = new Set(mcuPads.map(p => p.handleId));
    expect(handles.has('D2')).toBe(true);
    expect(handles.has('D3')).toBe(true);
    expect(handles.has('A0')).toBe(true);
    expect(handles.has('A1')).toBe(true);
  });
});
