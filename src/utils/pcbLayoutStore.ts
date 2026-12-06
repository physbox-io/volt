/**
 * The saved board, and the one rule for using it.
 *
 * Laying a board out is a search against a wall-clock budget, so it answers
 * differently on different hardware — which is why a decided board is worth
 * saving and carrying between machines rather than re-deriving. Everything
 * that needs a board goes through here so that saving one is not a feature of
 * the export dialog: an agent milling over MCP gets the same board the panel
 * shows, laid out once, wherever it was laid out.
 *
 * The rule is that a snapshot is only ever used when it fingerprints as the
 * board currently on the canvas, under the settings currently asked for.
 * `restorePcbLayout` enforces that and returns null otherwise; this module
 * never second-guesses it, and the fallback is always to route.
 */

import type { Edge, Node } from '@xyflow/react';
import {
  restorePcbLayout,
  validatePcbOptions,
  type PcbLayoutResult,
  type PcbOptions,
} from './pcbExporter';
import { layoutWithOverrides } from './pcbNudge';
import { loadLayoutSnapshot, loadMachiningSettings, saveLayoutSnapshot } from './storage';

import type { PcbLayoutRequest, PcbLayoutResponse } from '../workers/pcbLayout.worker';

/** Strip non-cloneable / bulky simulation traces before posting nodes/edges to a Worker. */
function cloneableCircuit(nodes: Node[], edges: Edge[]) {
  const cleanNodes = nodes.map(n => {
    const d = (n.data ?? {}) as Record<string, unknown>;
    const cleanData: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(d)) {
      if (
        k === 'voltageData' || k === 'voltageData1' || k === 'voltageData2' ||
        k === 'current_array' || k === 'time_points' || k === 'timePoints' ||
        typeof v === 'function'
      ) continue;
      cleanData[k] = v;
    }
    return { id: n.id, type: n.type, position: n.position, data: cleanData };
  });
  const cleanEdges = edges.map(e => ({
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle,
    targetHandle: e.targetHandle,
  }));
  return { cleanNodes, cleanEdges };
}

function runLayoutInWorker(
  nodes: Node[],
  edges: Edge[],
  options: Partial<PcbOptions>
): Promise<PcbLayoutResult> {
  if (typeof Worker === 'undefined') {
    return Promise.resolve(layoutWithOverrides(nodes, edges, options));
  }
  return new Promise<PcbLayoutResult>(resolve => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('../workers/pcbLayout.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      resolve(layoutWithOverrides(nodes, edges, options));
      return;
    }

    const id = `mcp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const finish = (res: PcbLayoutResult) => {
      worker.terminate();
      resolve(res);
    };

    worker.onmessage = (evt: MessageEvent<PcbLayoutResponse>) => {
      const msg = evt.data;
      if (!msg || msg.id !== id || msg.type !== 'RESULT') return;
      if (msg.ok) {
        finish(msg.result as PcbLayoutResult);
      } else {
        const errMsg = 'error' in msg ? msg.error : 'PCB layout worker failed';
        finish({ ...layoutWithOverrides([], [], options), error: errMsg });
      }
    };
    worker.onerror = () => {
      worker.terminate();
      resolve(layoutWithOverrides(nodes, edges, options));
    };

    const { cleanNodes, cleanEdges } = cloneableCircuit(nodes, edges);
    worker.postMessage({
      type: 'LAYOUT',
      id,
      nodes: cleanNodes,
      edges: cleanEdges,
      options,
    } satisfies PcbLayoutRequest);
  });
}

/**
 * Worker-backed version of {@link layoutForCircuit}. Keeps the browser UI
 * completely responsive during MCP `GET_PCB_LAYOUT`, `GET_PCB_PREVIEW`, and
 * `MILL_PCB` calls, while still hitting the saved snapshot cache synchronously
 * when the board has not changed.
 */
export async function layoutForCircuitAsync(
  nodes: Node[],
  edges: Edge[],
  overrides?: Partial<PcbOptions>
): Promise<PcbLayoutResult> {
  const cleaned: Partial<PcbOptions> = {};
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (v !== undefined) (cleaned as Record<string, unknown>)[k] = v;
    }
  }
  const options = { ...loadMachiningSettings(), ...cleaned };
  const optionError = validatePcbOptions(cleaned);
  if (optionError) {
    return layoutWithOverrides(nodes, edges, options);
  }
  const restored = restorePcbLayout(loadLayoutSnapshot(), nodes, edges, options);
  if (restored) return restored;
  const fresh = await runLayoutInWorker(nodes, edges, options);
  if (fresh.snapshot) saveLayoutSnapshot(fresh.snapshot);
  return fresh;
}

/**
 * The board on the canvas: the saved one if it is still the same board, and a
 * freshly routed one if it is not.
 *
 * `options` is spread over the machining settings rather than replacing them,
 * so a caller overriding one figure still gets the board the user set up.
 */
export function layoutForCircuit(
  nodes: Node[],
  edges: Edge[],
  overrides?: Partial<PcbOptions>
): PcbLayoutResult {
  const cleaned: Partial<PcbOptions> = {};
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (v !== undefined) (cleaned as Record<string, unknown>)[k] = v;
    }
  }
  const options = { ...loadMachiningSettings(), ...cleaned };
  const optionError = validatePcbOptions(cleaned);
  if (optionError) {
    return layoutWithOverrides(nodes, edges, options);
  }
  const restored = restorePcbLayout(loadLayoutSnapshot(), nodes, edges, options);
  if (restored) return restored;
  const fresh = layoutWithOverrides(nodes, edges, options);
  if (fresh.snapshot) saveLayoutSnapshot(fresh.snapshot);
  return fresh;
}
