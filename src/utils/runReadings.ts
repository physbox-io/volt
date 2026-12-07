import type { Node, Edge } from '@xyflow/react';

/*
 * What a run writes onto the parts: node voltages, scope traces, MCU logs,
 * motor speeds, fuse and latch state. None of it is the circuit as drawn.
 *
 * Reset strips exactly these, and the undo history ignores them (plus the
 * glow a stopped run leaves on an LED) when it decides whether anything has
 * changed — or else every run was an edit: an undo step for nothing, and a
 * tab that asked before closing over a circuit nobody had touched.
 */
export const RUN_READINGS = [
  'voltage', 'voltage_array', 'voltageData', 'voltageData1', 'voltageData2',
  'current_array', 'time_points', 'timePoints',
  'segmentVoltages', 'segmentVoltageArrays',
  'pinVoltages', 'state', 'logs', 'isSimulating',
  'rpm', 'angleDeg', 'servoAngleDeg', 'blown', 'signalValue', 'latchedHigh',
  'rfPowerDbm', 'rfPowerMw', 'vswr', 'vPeak',
  'rBrightness', 'gBrightness', 'bBrightness',
] as const;

/** Reset's list, plus what a stop paints on an LED, which Reset leaves. */
const NOT_EDITS = [...RUN_READINGS, 'brightness', 'isExploded', 'selected'];

/** A node's data without its run readings. */
export function withoutRunReadings(data: Record<string, unknown>, nodeType?: string): Record<string, unknown> {
  const kept = { ...data };
  for (const key of RUN_READINGS) {
    // On a powerrail node, `voltage` is the user-configured rail potential, not a run reading.
    if (key === 'voltage' && nodeType === 'powerrail') continue;
    delete kept[key];
  }
  return kept;
}

/** A node's data as the undo history compares it: only what someone drew or set. */
export function editableData(data: Record<string, unknown>, nodeType?: string): Record<string, unknown> {
  const kept = { ...data };
  for (const key of NOT_EDITS) {
    if (key === 'voltage' && nodeType === 'powerrail') continue;
    delete kept[key];
  }
  return kept;
}

/**
 * Nodes cleaned for persistence (cloud autosave, presets, share links, JSON export).
 *
 * Without this, a transient run leaves megabytes of `current_array`, `time_points`,
 * `voltage_array` and scope/speaker waveform arrays on `node.data`, which blows past
 * both localStorage and the 31 MB cloud document limit.
 */
export function stripNodesForSave(nodes: Node[]): Node[] {
  return nodes.map((n) => ({
    ...n,
    selected: false,
    data: editableData((n.data ?? {}) as Record<string, unknown>, n.type),
  }));
}

/** Edges cleaned for persistence: keeps only user-placed waypoints, dropping run traces. */
export function stripEdgesForSave(edges: Edge[]): Edge[] {
  return edges.map((e) => ({
    ...e,
    data: e.data?.waypoints ? { waypoints: e.data.waypoints } : undefined,
  }));
}
