import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Node, Edge } from '@xyflow/react';

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(k: string) { return this.map.has(k) ? this.map.get(k)! : null; }
  setItem(k: string, v: string) { this.map.set(k, String(v)); }
  removeItem(k: string) { this.map.delete(k); }
  clear() { this.map.clear(); }
}
(globalThis as unknown as { localStorage: MemoryStorage }).localStorage = new MemoryStorage();

import { stripNodesForSave, stripEdgesForSave } from '../src/utils/runReadings';
import {
  PWL_BLOB_MIN_POINTS,
  decodePwlPoints,
  encodePwlPoints,
  externalizableChars,
  externalizePwlData,
  forgetUploadedBlobs,
  hasBlobRefs,
  resolvePwlBlobs,
  type PwlBlobRef,
} from '../src/utils/circuitBlobs';

const { requestBlobUploads, putCloudDocument, FakeApiError } = vi.hoisted(() => {
  class FakeApiError extends Error {
    status: number;
    code?: string;
    body: Record<string, unknown>;
    constructor(message: string, status: number, body: Record<string, unknown> = {}) {
      super(message);
      this.status = status;
      this.body = body;
      this.code = typeof body.code === 'string' ? body.code : undefined;
    }
  }
  return {
    requestBlobUploads: vi.fn(),
    putCloudDocument: vi.fn(async (_input: unknown) => ({ id: 'doc_test', revision: 1 })),
    FakeApiError,
  };
});

vi.mock('../src/utils/apiClient', () => ({
  isProAccount: () => true,
  isProRequired: () => false,
  getStoredAuthToken: () => 'token',
  putCloudDocument: (input: unknown) => putCloudDocument(input),
  fetchCloudDocument: async () => { throw new FakeApiError('nope', 404); },
  deleteCloudDocument: async () => true,
  requestBlobUploads: (...args: unknown[]) => requestBlobUploads(...(args as [])),
  PhysBoxApiError: FakeApiError,
}));

function makePwl(count: number) {
  const out = new Array<{ t: number; v: number }>(count);
  for (let i = 0; i < count; i++) {
    out[i] = { t: i / 8000, v: Math.sin(i * 0.1) * 0.5 };
  }
  return out;
}

describe('stripNodesForSave / stripEdgesForSave', () => {
  it('strips transient simulation waveform arrays while keeping user-authored data', () => {
    const pwl = [{ t: 0, v: 0.1 }, { t: 0.001, v: -0.1 }];
    const nodes: Node[] = [
      {
        id: 'r1',
        type: 'resistor',
        position: { x: 0, y: 0 },
        selected: true,
        data: { label: '1k', current_array: [0.001, 0.002], time_points: [0, 1] },
      },
      {
        id: 'mm1',
        type: 'multimeter',
        position: { x: 100, y: 0 },
        data: { label: 'DMM', mode: 'voltage', voltage: 5, voltage_array: [5, 5], time_points: [0, 1] },
      },
      {
        id: 'sc1',
        type: 'scope',
        position: { x: 200, y: 0 },
        data: { label: 'Scope', voltageData1: [{ t: 0, v: 1 }], voltageData2: [{ t: 0, v: 2 }] },
      },
      {
        id: 'spk1',
        type: 'speaker',
        position: { x: 300, y: 0 },
        data: { label: 'Speaker', impedance: 8, voltageData: [{ t: 0, v: 0.5 }] },
      },
      {
        id: 'led1',
        type: 'led',
        position: { x: 400, y: 0 },
        data: { label: 'Red', brightness: 0.8, isExploded: true, current_array: [0.02], time_points: [0] },
      },
      {
        id: 'rail1',
        type: 'powerrail',
        position: { x: 500, y: 0 },
        data: { label: '+3.3V', rail: 'VLOGIC', voltage: 3.3 },
      },
      {
        id: 'mic1',
        type: 'microphone',
        position: { x: 600, y: 0 },
        data: { label: 'Mic', pwlData: pwl },
      },
      {
        id: 'ant1',
        type: 'antenna_tx',
        position: { x: 700, y: 0 },
        data: { label: 'TX', resistance: 50, rfPowerDbm: 10, rfPowerMw: 10, vswr: 1.2, vPeak: 1 },
      },
    ];

    const edges: Edge[] = [
      {
        id: 'e1',
        source: 'r1',
        target: 'led1',
        data: { waypoints: [{ x: 50, y: 50 }], current_array: [0.01], time_points: [0] },
      },
      {
        id: 'e2',
        source: 'led1',
        target: 'rail1',
        data: { current_array: [0.01], time_points: [0] },
      },
    ];

    const cleanedNodes = stripNodesForSave(nodes);
    expect(cleanedNodes[0].selected).toBe(false);
    expect(cleanedNodes[0].data).toEqual({ label: '1k' });
    expect(cleanedNodes[1].data).toEqual({ label: 'DMM', mode: 'voltage' });
    expect(cleanedNodes[2].data).toEqual({ label: 'Scope' });
    expect(cleanedNodes[3].data).toEqual({ label: 'Speaker', impedance: 8 });
    expect(cleanedNodes[4].data).toEqual({ label: 'Red' });
    expect(cleanedNodes[5].data).toEqual({ label: '+3.3V', rail: 'VLOGIC', voltage: 3.3 });
    expect(cleanedNodes[6].data).toEqual({ label: 'Mic', pwlData: pwl });
    expect(cleanedNodes[7].data).toEqual({ label: 'TX', resistance: 50 });

    const cleanedEdges = stripEdgesForSave(edges);
    expect(cleanedEdges[0].data).toEqual({ waypoints: [{ x: 50, y: 50 }] });
    expect(cleanedEdges[1].data).toBeUndefined();
  });
});

describe('circuitBlobs', () => {
  const stored = new Map<string, Uint8Array>();
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    stored.clear();
    forgetUploadedBlobs();
    requestBlobUploads.mockReset();
    putCloudDocument.mockClear();

    requestBlobUploads.mockImplementation(async (blobs: { sha256: string; size: number }[]) => ({
      present: [],
      uploads: blobs.map((b) => ({
        sha256: b.sha256,
        url: `https://blobs.test/${b.sha256}`,
        method: 'PUT' as const,
        headers: { 'Content-Type': 'application/octet-stream' },
      })),
    }));

    globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const sha = url.split('/').pop()!;
      if (init?.method === 'PUT') {
        stored.set(sha, new Uint8Array(init.body as Uint8Array));
        return new Response(null, { status: 200 });
      }
      const bytes = stored.get(sha);
      if (!bytes) return new Response(null, { status: 404 });
      return new Response(bytes as unknown as BodyInit, { status: 200 });
    }) as typeof fetch;
  });

  afterEach(() => {
    globalThis.fetch = origFetch;
    vi.useRealTimers();
  });

  it('round-trips PWL points losslessly through little-endian float64 encoding', () => {
    const pts = [
      { t: 0, v: 0 },
      { t: 0.000125, v: -0.987654321012345 },
      { t: 1.5, v: 3.3 },
    ];
    const bytes = encodePwlPoints(pts);
    expect(bytes).not.toBeNull();
    expect(bytes!.byteLength).toBe(pts.length * 16);
    expect(decodePwlPoints(bytes!, pts.length)).toEqual(pts);
  });

  it('keeps small pwlData inline and externalizes large pwlData to the blob store', async () => {
    const small = makePwl(10);
    const big = makePwl(PWL_BLOB_MIN_POINTS);
    const doc = {
      name: 'User: Mic test',
      nodes: [
        { id: 'mic_small', type: 'microphone', data: { pwlData: small } },
        { id: 'mic_big', type: 'microphone', data: { pwlData: big } },
      ],
      edges: [],
    };

    expect(externalizableChars(doc)).toBeGreaterThan(100_000);

    const ext = await externalizePwlData(doc);
    expect(requestBlobUploads).toHaveBeenCalledTimes(1);
    expect(ext.nodes[0].data.pwlData).toEqual(small);

    const ref = ext.nodes[1].data.pwlData as unknown as PwlBlobRef;
    expect(ref.$pwl).toBe('f64');
    expect(ref.n).toBe(big.length);
    expect(ref.$blob).toMatch(/^[0-9a-f]{64}$/);
    expect(ref.size).toBe(big.length * 16);
    expect(hasBlobRefs(ext)).toBe(true);

    // Second externalize hits the session uploaded cache (no extra API call).
    await externalizePwlData(doc);
    expect(requestBlobUploads).toHaveBeenCalledTimes(1);

    // Resolving restores the exact PWL points.
    const restored = await resolvePwlBlobs(ext, { [ref.$blob]: `https://blobs.test/${ref.$blob}` });
    expect(hasBlobRefs(restored)).toBe(false);
    expect(restored.nodes[1].data.pwlData).toEqual(big);
  });

  it('lets cloudAutosave sync a circuit whose pwlData exceeds the 31 MB JSON limit', async () => {
    vi.useFakeTimers();
    vi.resetModules();

    const { cloudAutosave } = await import('../src/utils/cloudDocuments');
    cloudAutosave.connectDocument(() => true, () => {});

    // ~900k points -> > 35 MB of JSON inline, but externalizable to a single ~14.4 MB blob.
    const hugePwl = makePwl(900_000);
    const circuit = {
      name: 'User: Long audio',
      nodes: [{ id: 'mic1', type: 'microphone', position: { x: 0, y: 0 }, data: { label: 'Mic', pwlData: hugePwl } }],
      edges: [],
    };
    expect(JSON.stringify(circuit).length).toBeGreaterThan(31 * 1024 * 1024);

    cloudAutosave.schedule('Long audio', circuit);
    await vi.advanceTimersByTimeAsync(300_000);
    // crypto.subtle.digest runs on Node's threadpool outside fake-timer microtasks.
    vi.useRealTimers();
    await vi.waitFor(() => {
      expect(putCloudDocument).toHaveBeenCalledTimes(1);
    });

    expect(cloudAutosave.getStatus()).toMatchObject({ state: 'saved' });
    const sent = (putCloudDocument.mock.calls[0][0] as { data: { nodes: { data: { pwlData: PwlBlobRef } }[] } }).data;
    expect(sent.nodes[0].data.pwlData.$pwl).toBe('f64');
    expect(sent.nodes[0].data.pwlData.n).toBe(900_000);
    expect(cloudAutosave.getStatus().state).toBe('saved');
  });
});
