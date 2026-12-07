// Big PWL arrays (recorded/uploaded audio on a microphone, light streams on an
// LDR/LED) kept in the account's blob store instead of inline in the document.
//
// Each `{ t, v }` point is ~35–50 bytes of JSON, so a long high-sample-rate
// waveform can push a circuit past the 31 MB cloud document cap and would
// otherwise be re-sent on every autosave. Before a document goes to the
// account, each PWL array with at least PWL_BLOB_MIN_POINTS entries is encoded
// as little-endian interleaved float64 pairs, hashed with SHA-256, and replaced
// by `{ $pwl: 'f64', n, $blob, size }`. Its bytes go straight to the bucket via
// a URL signed by `physbox_api` (`routes/blobs.ts`). A blob already there is
// not sent again. Coming back, the API hands out read URLs with the document
// and `resolvePwlBlobs` restores the `{ t, v }[]` array, reading from this
// browser's IndexedDB copy when it has one.
//
// Only the account's copies go through here. localStorage presets and Export
// JSON stay self-contained.

import { requestBlobUploads } from './apiClient';
import type { PwlPoint } from '../types/nodes';

/** A PWL array with at least this many `{ t, v }` points (~160 kB JSON, 64 kB binary) goes to the blob store. */
export const PWL_BLOB_MIN_POINTS = 4096;

/** A PWL array whose bytes live in the account's blob store. */
export interface PwlBlobRef {
  $pwl: 'f64';
  n: number;
  $blob: string;
  /** Byte length (`n * 16`). */
  size: number;
}

const BYTES_PER_POINT = 16;
const REF_OVERHEAD_CHARS = 120;

function isPwlPoint(v: unknown): v is PwlPoint {
  if (typeof v !== 'object' || v === null) return false;
  const p = v as Record<string, unknown>;
  return typeof p.t === 'number' && Number.isFinite(p.t) && typeof p.v === 'number' && Number.isFinite(p.v);
}

function isBigPwlArray(v: unknown): v is PwlPoint[] {
  if (!Array.isArray(v) || v.length < PWL_BLOB_MIN_POINTS) return false;
  return isPwlPoint(v[0]) && isPwlPoint(v[v.length - 1]);
}

function isRef(v: unknown): v is PwlBlobRef {
  return (
    typeof v === 'object' &&
    v !== null &&
    (v as PwlBlobRef).$pwl === 'f64' &&
    typeof (v as PwlBlobRef).$blob === 'string' &&
    typeof (v as PwlBlobRef).n === 'number'
  );
}

/** Encodes `{ t, v }[]` into little-endian interleaved float64 bytes. Returns null if any entry is invalid. */
export function encodePwlPoints(points: PwlPoint[]): Uint8Array | null {
  const buf = new ArrayBuffer(points.length * BYTES_PER_POINT);
  const view = new DataView(buf);
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    if (!isPwlPoint(p)) return null;
    const off = i * BYTES_PER_POINT;
    view.setFloat64(off, p.t, true);
    view.setFloat64(off + 8, p.v, true);
  }
  return new Uint8Array(buf);
}

/** Decodes little-endian interleaved float64 bytes back into `{ t, v }[]`. */
export function decodePwlPoints(bytes: Uint8Array, expectedCount: number): PwlPoint[] | null {
  if (!Number.isInteger(expectedCount) || expectedCount < 0) return null;
  if (bytes.byteLength !== expectedCount * BYTES_PER_POINT) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = new Array<PwlPoint>(expectedCount);
  for (let i = 0; i < expectedCount; i++) {
    const off = i * BYTES_PER_POINT;
    out[i] = {
      t: view.getFloat64(off, true),
      v: view.getFloat64(off + 8, true),
    };
  }
  return out;
}

/** Copy-on-write walk replacing what `test` picks with what `swap` returns for it. */
function replaceAll(value: unknown, test: (v: unknown) => boolean, swap: (v: unknown) => unknown): unknown {
  if (test(value)) return swap(value);
  if (Array.isArray(value)) {
    if (value.length === 0 || typeof value[0] === 'number') return value;
    let out: unknown[] | null = null;
    value.forEach((x, i) => {
      const next = replaceAll(x, test, swap);
      if (next !== x) (out ??= value.slice())[i] = next;
    });
    return out ?? value;
  }
  if (typeof value !== 'object' || value === null) return value;
  let out: Record<string, unknown> | null = null;
  for (const [k, x] of Object.entries(value)) {
    const next = replaceAll(x, test, swap);
    if (next !== x) (out ??= { ...(value as Record<string, unknown>) })[k] = next;
  }
  return out ?? value;
}

function collect<T>(value: unknown, test: (v: unknown) => v is T): T[] {
  const found: T[] = [];
  replaceAll(value, test, (v) => {
    found.push(v as T);
    return v;
  });
  return found;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * How many characters of the serialised document go to the blob store rather
 * than in the JSON body, so the cloud autosave size gate measures what is
 * actually sent.
 */
export function externalizableChars(doc: unknown): number {
  const big = collect(doc, isBigPwlArray);
  let saved = 0;
  for (const arr of big) {
    const chars = JSON.stringify(arr).length;
    if (chars > REF_OVERHEAD_CHARS) saved += chars - REF_OVERHEAD_CHARS;
  }
  return saved;
}

/** Blobs this session has uploaded; asking about them again would be a wasted round trip. */
const uploaded = new Set<string>();

/** After the server said a blob is missing: ask about everything again next time. */
export function forgetUploadedBlobs(): void {
  uploaded.clear();
}

/** Concurrent uploads, so one large waveform does not hold up the rest. */
const PARALLEL_UPLOADS = 3;

/**
 * Returns the document with its big PWL arrays moved to the blob store,
 * uploading any the account does not already hold. Throws if the store cannot
 * be reached; callers may fall back to sending the document whole.
 */
export async function externalizePwlData<T>(doc: T): Promise<T> {
  const big = collect(doc, isBigPwlArray);
  if (big.length === 0) return doc;

  const parts = new Map<PwlPoint[], { sha: string; bytes: Uint8Array }>();
  for (const arr of big) {
    const bytes = encodePwlPoints(arr);
    if (!bytes) continue;
    parts.set(arr, { sha: await sha256Hex(bytes), bytes });
  }
  if (parts.size === 0) return doc;

  const unsent = new Map<string, Uint8Array>();
  for (const { sha, bytes } of parts.values()) if (!uploaded.has(sha)) unsent.set(sha, bytes);
  if (unsent.size > 0) {
    const { uploads } = await requestBlobUploads([...unsent].map(([sha256, b]) => ({ sha256, size: b.length })));
    const queue = [...uploads];
    const worker = async () => {
      for (let u = queue.shift(); u; u = queue.shift()) {
        const bytes = unsent.get(u.sha256)!;
        const res = await fetch(u.url, { method: 'PUT', headers: u.headers, body: bytes as unknown as BodyInit });
        if (!res.ok) throw new Error(`Uploading a waveform blob failed (${res.status}).`);
        void cachePut(u.sha256, bytes);
      }
    };
    await Promise.all(Array.from({ length: Math.min(PARALLEL_UPLOADS, queue.length) }, worker));
    for (const sha of unsent.keys()) uploaded.add(sha);
  }

  return replaceAll(doc, (v) => isBigPwlArray(v) && parts.has(v as PwlPoint[]), (v) => {
    const arr = v as PwlPoint[];
    const { sha, bytes } = parts.get(arr)!;
    const ref: PwlBlobRef = { $pwl: 'f64', n: arr.length, $blob: sha, size: bytes.length };
    return ref;
  }) as T;
}

/**
 * Returns the document with every PWL blob reference restored to its inline
 * `{ t, v }[]` array. Reads from this browser's IndexedDB copy when present,
 * otherwise fetches through the signed read URLs returned by the API.
 */
export async function resolvePwlBlobs<T>(doc: T, urls: Record<string, string> | undefined): Promise<T> {
  const refs = collect(doc, isRef);
  if (refs.length === 0) return doc;
  const bytesFor = new Map<string, Uint8Array>();
  await Promise.all(
    [...new Set(refs.map((r) => r.$blob))].map(async (sha) => {
      let bytes = await cacheGet(sha);
      if (!bytes) {
        const url = urls?.[sha];
        if (!url) return;
        let got: Uint8Array;
        try {
          const res = await fetch(url);
          if (!res.ok) return;
          got = new Uint8Array(await res.arrayBuffer());
        } catch {
          return;
        }
        if ((await sha256Hex(got)) !== sha) return;
        bytes = got;
        void cachePut(sha, bytes);
      }
      bytesFor.set(sha, bytes);
    })
  );
  return replaceAll(doc, (v) => isRef(v) && bytesFor.has((v as PwlBlobRef).$blob), (v) => {
    const r = v as PwlBlobRef;
    const decoded = decodePwlPoints(bytesFor.get(r.$blob)!, r.n);
    return decoded ?? r;
  }) as T;
}

/** Whether any PWL arrays in the document are still unresolved blob references. */
export function hasBlobRefs(doc: unknown): boolean {
  return collect(doc, isRef).length > 0;
}

// This browser's copy of each blob, by hash. Content-addressed, so an entry is
// never stale; it saves re-downloading a circuit's audio waveforms on open.
// Everything is best-effort: no IndexedDB just means fetching.

const DB_NAME = 'physbox-volt-blobs';
const STORE = 'blobs';
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

async function cacheGet(sha: string): Promise<Uint8Array | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(sha);
      req.onsuccess = () => resolve(req.result instanceof Uint8Array ? req.result : null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function cachePut(sha: string, bytes: Uint8Array): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    db.transaction(STORE, 'readwrite').objectStore(STORE).put(bytes, sha);
  } catch {
    // Full or unavailable: the next open fetches it instead.
  }
}
