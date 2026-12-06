import { describe, it, expect } from 'vitest';
import type { Edge, Node } from '@xyflow/react';
import {
  boardShapingOptions,
  generatePcbLayout,
  layoutBoardKey,
  validatePcbOptions,
} from '../src/utils/pcbExporter';
import { editableData, withoutRunReadings } from '../src/utils/runReadings';
import { buildSweepableTargets } from '../src/utils/parameterSweep';
import { runErc } from '../src/utils/erc';
import { generateSpiceNetlist } from '../src/utils/spice';
import { MCU_PRESETS } from '../src/utils/mcuConfig';
import { formatMachineError } from '../src/utils/machineMcp';

describe('PCB option validation and layout cache determinism', () => {
  it('rejects non-positive geometry options and invalid layer counts', () => {
    expect(validatePcbOptions({ traceWidthMm: -1 })).toMatch(/traceWidthMm/);
    expect(validatePcbOptions({ clearanceMm: 0 })).toMatch(/clearanceMm/);
    expect(validatePcbOptions({ vBitTipMm: 0 })).toMatch(/vBitTipMm/);
    expect(validatePcbOptions({ profileToolDiaMm: -0.5 })).toMatch(/profileToolDiaMm/);
    expect(validatePcbOptions({ boardWidthMm: -50 })).toMatch(/boardWidthMm/);
    expect(validatePcbOptions({ layers: 3 as unknown as 1 })).toMatch(/layers/);
    expect(validatePcbOptions({ routingBudgetMs: -10 })).toMatch(/routingBudgetMs/);
    expect(validatePcbOptions({ traceWidthMm: 0.4, clearanceMm: 0.3, layers: 2 })).toBeNull();
  });

  it('returns an error from generatePcbLayout on negative traceWidthMm', () => {
    const nodes: Node[] = [
      { id: 'r1', type: 'resistor', position: { x: 0, y: 0 }, data: { label: '1k' } },
      { id: 'v1', type: 'voltage', position: { x: 100, y: 0 }, data: { label: '5V', value: 5 } },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'v1', sourceHandle: 'pos', target: 'r1', targetHandle: 'in' },
      { id: 'e2', source: 'r1', sourceHandle: 'out', target: 'v1', targetHandle: 'neg' },
    ];
    const res = generatePcbLayout(nodes, edges, { traceWidthMm: -1 });
    expect(res.error).toMatch(/traceWidthMm/);
  });

  it('produces the same layoutBoardKey when toggling rubOutClearing', () => {
    const nodes: Node[] = [
      { id: 'r1', type: 'resistor', position: { x: 0, y: 0 }, data: { label: '1k' } },
    ];
    const k1 = layoutBoardKey(nodes, [], { rubOutClearing: false });
    const k2 = layoutBoardKey(nodes, [], { rubOutClearing: true });
    expect(k1).toBe(k2);
    expect(boardShapingOptions({ rubOutClearing: true })).toEqual({});
  });
});

describe('runReadings preserves powerrail voltage', () => {
  it('keeps voltage on powerrail nodes while still stripping it from other nodes', () => {
    const railData = { label: '+3.3V', rail: 'VLOGIC', voltage: 3.3, current_array: [1, 2] };
    expect(withoutRunReadings(railData, 'powerrail')).toEqual({ label: '+3.3V', rail: 'VLOGIC', voltage: 3.3 });
    expect(editableData(railData, 'powerrail')).toEqual({ label: '+3.3V', rail: 'VLOGIC', voltage: 3.3 });

    const resData = { label: '1k', voltage: 2.5, current_array: [0.0025] };
    expect(withoutRunReadings(resData, 'resistor')).toEqual({ label: '1k' });
    expect(editableData(resData, 'resistor')).toEqual({ label: '1k' });
  });
});

describe('sweepableTargets DC voltage reading', () => {
  it('reads data.value when label is descriptive text', () => {
    const nodes: Node[] = [
      { id: 'v12', type: 'voltage', position: { x: 0, y: 0 }, data: { label: '12V Motor Supply', value: 12 } },
    ];
    const targets = buildSweepableTargets(nodes, () => 'V1');
    expect(targets).toHaveLength(1);
    expect(targets[0].currentValue).toBe(12);
  });
});

describe('ERC suppresses unused GPIO spam on wired MCUs', () => {
  it('does not emit floating warnings for unused pins of a wired Arduino Nano', () => {
    const nano = MCU_PRESETS.find(p => p.key === 'arduino_nano')!.config;
    const nodes: Node[] = [
      { id: 'mcu1', type: 'mcu', position: { x: 0, y: 0 }, data: { mcuConfig: nano } },
      { id: 'r1', type: 'resistor', position: { x: 100, y: 0 }, data: { label: '1k' } },
      { id: 'g1', type: 'ground', position: { x: 200, y: 0 }, data: {} },
    ];
    const edges: Edge[] = [
      { id: 'e1', source: 'mcu1', sourceHandle: 'D3', target: 'r1', targetHandle: 'in' },
      { id: 'e2', source: 'r1', sourceHandle: 'out', target: 'g1', targetHandle: 'in' },
      { id: 'e3', source: 'mcu1', sourceHandle: 'GND1', target: 'g1', targetHandle: 'in' },
    ];
    const { pins, portToNet } = generateSpiceNetlist(nodes, edges, { analysis: { kind: 'op' } });
    const advisories = runErc({ nodes, pins, portToNet, nameOf: id => id });
    expect(advisories.filter(a => a.id.startsWith('erc:floating:mcu1:'))).toEqual([]);
  });
});

describe('formatMachineError rewrites internal names to Volt MCP tool names', () => {
  it('maps machine_connect, run_job, frame_job, and non-circular arm refusal', () => {
    expect(
      formatMachineError('MACHINE_SETTINGS', 'No machine is connected. Connect one in the app, or call machine_connect, first.'),
    ).toBe('No machine is connected. Connect one in the app, or call circuit_machine_connect, first.');
    expect(
      formatMachineError('MILL_PCB', 'The machine is not armed, so "run_job" was refused.'),
    ).toBe('The machine is not armed, so "circuit_mill_pcb" was refused.');
    expect(
      formatMachineError('MACHINE_FRAME_JOB', 'The machine is not armed, so "frame_job" was refused.'),
    ).toBe('The machine is not armed, so "circuit_machine_frame_job" was refused.');
    expect(
      formatMachineError('MACHINE_ARM', 'The machine is not armed, so "arm" was refused. Click ARM, then try again.'),
    ).toMatch(/cannot be armed remotely/i);
  });
});
