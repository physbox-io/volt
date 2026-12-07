/**
 * Central API Client for PhysBox Ecosystem (api.physbox.io)
 * Enables cloud authentication, parameter sync, preset sync, and remote telemetry monitoring.
 */

import { clearSession, getSessionToken, getSessionUser, setSession } from '@physbox-io/ui/suite';

export interface PhysBoxUser {
  id: string;
  email: string;
  name?: string;
  picture?: string;
  subscription_tier: 'active' | 'early_access';
}

export interface MachiningTelemetry {
  deviceId?: string;
  appId?: string;
  status: 'idle' | 'running' | 'paused' | 'error' | 'completed' | string;
  jobName?: string;
  progressPercent?: number;
  currentLine?: number;
  totalLines?: number;
  xyz?: { x: number; y: number; z: number };
  spindleSpeed?: number;
  feedRate?: number;
  lastError?: string | null;
  updatedAt?: string;
  /**
   * Which document is being cut, and what it is being cut at.
   *
   * Optional, and the server treats them that way: it cannot work either out for
   * itself, and three shipped clients post without them. When they are present
   * the archived run records what produced it, which is the difference between
   * "a job ran for 40 minutes" and "that tray was cut from walnut at 82%".
   */
  documentId?: string | null;
  documentRevision?: number | null;
  settings?: Record<string, unknown> | null;
  /** The archived program of this run (`circuit-run-program-*`), for `GET /api/runs/:id/gcode`. */
  programDocumentId?: string | null;
}

export function getApiBaseUrl(): string {
  // Set by the page that hosts the app, so it is a property of `window` that no
  // .d.ts here declares. The `typeof` guard has to stay outside the read: this
  // module is loaded in contexts with no `window` at all, where touching it is a
  // ReferenceError rather than an undefined.
  if (typeof window !== 'undefined') {
    const override = (window as { PHYSBOX_API_URL?: string }).PHYSBOX_API_URL;
    if (override) return override;
  }
  if (typeof window !== 'undefined' && (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
    return 'http://localhost:3000';
  }
  return 'https://api.physbox.io';
}

export function getStoredAuthToken(): string | null {
  return getSessionToken();
}

export function getStoredUser(): PhysBoxUser | null {
  return getSessionUser<PhysBoxUser>();
}

export function setStoredAuth(token: string, user: PhysBoxUser): void {
  setSession(token, user);
}

export function clearStoredAuth(): void {
  clearSession();
}

/**
 * An API refusal with its machine-readable half kept.
 *
 * Callers used to get a bare `Error` carrying only the server's prose, so the
 * only way to tell "you need Pro for this" from "the network is down" was to
 * match on a sentence — which breaks the next time somebody improves the
 * wording. `code` is the contract; the message is for a human reading a console.
 */
export class PhysBoxApiError extends Error {
  status: number;
  code?: string;
  upgradeUrl?: string;
  /**
   * The whole parsed body.
   *
   * Kept because several refusals carry a field the caller needs to act on — a
   * revision conflict says which revision the server actually holds, and there is
   * no way to recover from one without it.
   */
  body: Record<string, unknown>;

  constructor(message: string, status: number, body: Record<string, unknown> = {}) {
    super(message);
    this.name = 'PhysBoxApiError';
    this.status = status;
    this.body = body;
    this.code = typeof body.code === 'string' ? body.code : undefined;
    this.upgradeUrl = typeof body.upgradeUrl === 'string' ? body.upgradeUrl : undefined;
  }
}

/** The refusal a free account gets from a Pro-only route. */
export function isProRequired(err: unknown): boolean {
  return err instanceof PhysBoxApiError && err.code === 'pro_required';
}

/**
 * Whether the signed-in account has PhysBox Pro.
 *
 * Read from the stored profile, which makes it a hint rather than an authority:
 * the API decides, and a `pro_required` response is the real answer. It is here
 * so a free session never *makes* a request it is going to be refused — the
 * point of the cloud features is that nothing about the free app changes, and a
 * console full of handled 403s would be a change.
 */
export function isProAccount(): boolean {
  return getStoredUser()?.subscription_tier === 'active';
}

async function request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const baseUrl = getApiBaseUrl();
  const token = getStoredAuthToken();

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({ error: response.statusText }));
    throw new PhysBoxApiError(
      errorData.error || `HTTP error ${response.status}`,
      response.status,
      errorData
    );
  }

  return response.json();
}

/**
 * Exchanges a Google ID token for a PhysBox session.
 *
 * There is deliberately no offline fallback here. The previous version, when
 * the request failed for any reason, fabricated a token, defaulted the email to
 * the maintainer's own address and granted itself an active subscription — so a
 * dropped connection on someone else's browser signed them in as the owner, and
 * the UI then reported a working cloud sync backed by a token no server would
 * ever accept. A failed sign-in is now just a failed sign-in, and the caller
 * shows the error.
 */
export async function loginWithGoogle(credential: string): Promise<{ token: string; user: PhysBoxUser; is_admin: boolean; message: string }> {
  const data = await request<{ token: string; user: PhysBoxUser; is_admin: boolean; message: string }>('/api/auth/google', {
    method: 'POST',
    body: JSON.stringify({ credential }),
  });
  if (!data.token || !data.user) {
    throw new Error('Sign-in did not return a session.');
  }
  setStoredAuth(data.token, data.user);
  return data;
}

export async function fetchCurrentUser(): Promise<PhysBoxUser | null> {
  if (!getStoredAuthToken()) return null;
  try {
    const res = await request<{ user: PhysBoxUser; token?: string }>('/api/auth/me');
    if (res.user) {
      /*
       * The server rolls a session forward when it is more than halfway
       * through its year, and hands the new token back here. Storing it is
       * what actually keeps somebody signed in: without this, an account that
       * shared something and came back much later would find itself signed out
       * — which, for a free feature nobody asked to have an account for, reads
       * as having been deactivated.
       */
      setStoredAuth(res.token || getStoredAuthToken()!, res.user);
      return res.user;
    }
    return null;
  } catch (err) {
    // Only the API refusing the token ends the session; offline or a 5xx keeps it.
    if (err instanceof PhysBoxApiError && (err.status === 401 || err.status === 403)) clearStoredAuth();
    return null;
  }
}

export async function syncCloudParameters(appId: string, parameters: Record<string, unknown>): Promise<boolean> {
  if (!getStoredAuthToken()) return false;
  try {
    await request('/api/parameters', {
      method: 'PUT',
      body: JSON.stringify({ app_id: appId, parameters }),
    });
    return true;
  } catch (err) {
    console.warn('[PhysBox Cloud] Parameter sync deferred:', err);
    return false;
  }
}

export async function fetchCloudParameters(appId: string): Promise<Record<string, unknown>> {
  if (!getStoredAuthToken()) return {};
  try {
    const res = await request<{ parameters: Record<string, unknown> }>(`/api/parameters?app_id=${encodeURIComponent(appId)}`);
    return res.parameters || {};
  } catch (err) {
    console.warn('[PhysBox Cloud] Could not fetch parameters:', err);
    return {};
  }
}

/** What became of a save: taken, stale, refused for good, or null for could not ask. */
export type PresetSaveOutcome =
  | { id: string; revision: number }
  | { conflict: { id: string; revision: number } }
  | { refused: true }
  | null;

/**
 * Saves a preset onto the revision `baseRevision`, 0 for none. A row that has
 * moved past that comes back as a conflict, for the caller to keep both.
 */
export async function syncCloudPreset(
  appId: string,
  name: string,
  data: unknown,
  id?: string,
  baseRevision?: number,
): Promise<PresetSaveOutcome> {
  if (!getStoredAuthToken()) return null;
  try {
    const res = await request<{ id: string; revision: number }>('/api/presets', {
      method: 'POST',
      body: JSON.stringify({ id, app_id: appId, preset_name: name, preset_data: data, base_revision: baseRevision }),
    });
    return { id: res.id, revision: res.revision };
  } catch (err) {
    if (err instanceof PhysBoxApiError && err.code === 'preset_conflict') {
      return { conflict: { id: String(err.body.id), revision: Number(err.body.revision) } };
    }
    console.warn('[PhysBox Cloud] Preset sync failed:', err);
    if (err instanceof PhysBoxApiError && err.status === 413) return { refused: true };
    return null;
  }
}

/**
 * A preset row as the account holds it: the server's own id and name, with
 * whatever the app posted under `data`. `data` stays `unknown` because this
 * module is shared by apps that each save a different shape into it — the
 * caller is the only side that knows which one it asked for.
 */
export interface CloudPresetMeta {
  id: string;
  name: string;
  revision: number;
  savedAt: number | null;
  deleted?: boolean;
  updatedAt?: string;
}

export interface CloudPreset {
  data?: unknown;
  revision?: number;
  blobUrls?: Record<string, string>;
}

/**
 * The account's presets, without their data: each is fetched by id when needed.
 * Throws when the account cannot be reached: an unreachable account is not an
 * empty one, and must not read as up to date.
 */
export async function fetchCloudPresetList(appId: string): Promise<CloudPresetMeta[]> {
  if (!getStoredAuthToken()) return [];
  const res = await request<{ presets: CloudPresetMeta[] }>(
    `/api/presets?app_id=${encodeURIComponent(appId)}&fields=meta&include_deleted=1`,
  );
  return res.presets || [];
}

/** One preset with its data, by the id the server gave it; null when it cannot be had. */
export async function fetchCloudPreset(id: string): Promise<CloudPreset | null> {
  if (!getStoredAuthToken()) return null;
  try {
    return await request<CloudPreset>(`/api/presets/${encodeURIComponent(id)}`);
  } catch (err) {
    console.warn('[PhysBox Cloud] Failed to load cloud preset:', err);
    return null;
  }
}

export async function deleteCloudPreset(id: string): Promise<boolean> {
  if (!getStoredAuthToken()) return false;
  try {
    await request(`/api/presets/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  } catch (err) {
    console.warn('[PhysBox Cloud] Failed to delete cloud preset:', err);
    return false;
  }
}

/*
 * Remote monitoring is part of PhysBox Pro.
 *
 * Checked here rather than at each of the three WebSerial managers that call it,
 * and checked *before* the request rather than after a refusal: a free session
 * should make no call at all, not a steady stream of handled 403s. The API is
 * still the authority — this only keeps a machine from talking to a door it
 * already knows is shut.
 */
/**
 * Something asked for from a device that is not this browser — the history page
 * on a phone, typically, which can watch a job but holds no serial port.
 *
 * `step` is a GRBL nudge (+/-1, +/-10, or 0 for "back to what the program
 * asked for") on feed and spindle, one of the three fixed settings on rapids,
 * and unused on `pause` and `resume`.
 */
export interface RemoteCommand {
  kind: 'feed' | 'spindle' | 'rapid' | 'pause' | 'resume';
  step: number;
}

/**
 * What this build can actually act on, sent with every frame.
 *
 * The queue is delivered to whatever version of the app happens to be open, and
 * the server refuses to accept a command this list does not name — so an older
 * build is never handed something it would run down the wrong branch of its own
 * switch. Adding a command here is a promise that `applyRemoteCommands` below
 * handles it.
 */
export const REMOTE_COMMANDS_SUPPORTED = ['feed', 'spindle', 'rapid', 'pause', 'resume'] as const;

/**
 * Posts one telemetry frame and returns whatever was queued for this machine
 * while we were not looking.
 *
 * The reply carries the queue because this request already happens once a
 * second for the length of a job: a second channel would be a second thing to
 * authenticate, keep alive and reconnect, to deliver a message that can only
 * matter while this one is already flowing.
 */
export async function postMachineTelemetry(
  appId: string,
  telemetry: MachiningTelemetry
): Promise<RemoteCommand[]> {
  if (!getStoredAuthToken() || !isProAccount()) return [];
  try {
    const res = await request<{ commands?: RemoteCommand[] }>('/api/telemetry', {
      method: 'POST',
      body: JSON.stringify({
        app_id: appId,
        supports: REMOTE_COMMANDS_SUPPORTED,
        ...telemetry,
      }),
    });
    return res?.commands ?? [];
  } catch {
    return [];
  }
}

export async function fetchLatestTelemetry(appId?: string): Promise<MachiningTelemetry[]> {
  if (!getStoredAuthToken() || !isProAccount()) return [];
  try {
    const query = appId ? `?app_id=${encodeURIComponent(appId)}` : '';
    const res = await request<{ telemetry: MachiningTelemetry[] }>(`/api/telemetry/latest${query}`);
    return res.telemetry || [];
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Machines reached through the cloud
// ---------------------------------------------------------------------------
//
// A Tekno Box sits behind the customer's router with no address anyone can dial
// and no certificate a browser would accept. It connects out to this API and
// stays connected; the browser meets it here. That is what lets a machine be
// driven from the deployed https app at all — see `src/machine/relay.ts` in the
// API, and `lib/physbox_cloud.py` on the device.

export interface MachineDevice {
  deviceId: string;
  name: string;
  /** Whether the device is connected to the relay right now. */
  online: boolean;
  lastSeenAt: string | null;
}

export interface SubmittedJob {
  jobId: string;
  totalLines: number;
  /**
   * Whether the machine was connected to take it.
   *
   * Said plainly rather than implied, because queueing a job for a machine that
   * is switched off is a perfectly reasonable thing to have done — and a job
   * the operator believes is cutting when it is not is not.
   */
  delivered: boolean;
  message: string;
}

/** The machines on this account, and which are reachable. */
export async function fetchMachineDevices(): Promise<MachineDevice[]> {
  if (!getStoredAuthToken()) return [];
  try {
    return await request<MachineDevice[]>('/api/machine/devices');
  } catch {
    return [];
  }
}

/** Ties a machine to this account using the code on its screen. */
export async function claimMachineDevice(
  pairCode: string,
  name?: string
): Promise<{ deviceId: string }> {
  return request<{ deviceId: string }>('/api/machine/devices/claim', {
    method: 'POST',
    body: JSON.stringify({ pairCode, name }),
  });
}

export async function forgetMachineDevice(deviceId: string): Promise<boolean> {
  try {
    await request(`/api/machine/devices/${encodeURIComponent(deviceId)}`, { method: 'DELETE' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Hands a program to a machine to cut on its own.
 *
 * The G-code goes to the API and the machine fetches it from there. It is not
 * streamed from this browser: GRBL acknowledges one line at a time, so a round
 * trip per line would be unusable — and more to the point a browser tab is the
 * wrong thing to hang a four-hour carve on. Once this returns, the cut survives
 * the laptop being shut.
 */
export async function submitMachineJob(input: {
  deviceId: string;
  gcode: string;
  name?: string;
  estimatedSeconds?: number;
}): Promise<SubmittedJob> {
  return request<SubmittedJob>('/api/machine/jobs', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

/** The websocket the browser half of the relay connects to. */
export function machineSocketUrl(deviceId: string): string | null {
  const token = getStoredAuthToken();
  if (!token) return null;
  const base = getApiBaseUrl().replace(/^http/, 'ws');
  // Credentials ride in the query string because a browser's WebSocket
  // constructor cannot set headers — there is no way to send an Authorization
  // header on the upgrade. It is wss in production, so they are not in clear on
  // the wire.
  return `${base}/api/machine/ws?deviceId=${encodeURIComponent(deviceId)}&token=${encodeURIComponent(token)}`;
}

// ---------------------------------------------------------------------------
// Cloud documents and the run archive (PhysBox Pro)
// ---------------------------------------------------------------------------
//
// Everything above this line works for any signed-in account and is unchanged.
// These are the Pro layer: the open document auto-saved against the account with
// revisions to fall back to, and every job a machine has run kept instead of
// overwritten. A free account never calls them — see `isProAccount` — and if one
// somehow does, the API answers `pro_required` and the UI offers the upsell
// rather than an error.

export interface CloudDocumentMeta {
  id: string;
  appId: string;
  name: string;
  revision: number;
  sizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export interface CloudDocument extends CloudDocumentMeta {
  data: unknown;
  blobUrls?: Record<string, string>;
}

/** One signed PUT the API hands out for a binary part of a document. */
export interface BlobUpload {
  sha256: string;
  url: string;
  method: 'PUT';
  headers: Record<string, string>;
}

/**
 * Asks the account which of these blobs it already has and gets a signed PUT
 * for each of the rest. See `physbox_api/src/routes/blobs.ts`.
 */
export async function requestBlobUploads(
  blobs: { sha256: string; size: number }[]
): Promise<{ present: string[]; uploads: BlobUpload[] }> {
  return request('/api/blobs/uploads', { method: 'POST', body: JSON.stringify({ blobs }) });
}

export interface CloudRevisionMeta {
  revision: number;
  sizeBytes: number;
  /** Null for an automatic checkpoint; set when somebody saved on purpose. */
  label: string | null;
  createdAt: string;
}

export interface ArchivedRun {
  id: string;
  deviceId: string;
  appId: string;
  jobId: string | null;
  documentId: string | null;
  documentRevision: number | null;
  jobName: string;
  status: 'running' | 'completed' | 'cancelled' | 'error' | string;
  startedAt: string;
  endedAt: string | null;
  durationSeconds: number;
  totalLines: number;
  linesCompleted: number;
  progressPercent: number;
  lastError: string | null;
  /** Whatever the app recorded — material, power, speed, passes. No fixed shape. */
  settings: Record<string, unknown> | null;
}

export interface RunSample {
  tMs: number;
  progressPercent: number;
  currentLine: number;
  xyz: { x: number; y: number; z: number };
  spindleSpeed: number;
  feedRate: number;
  status: string | null;
}

export interface RunFilters {
  appId?: string;
  deviceId?: string;
  status?: string;
  since?: string;
  until?: string;
  q?: string;
  limit?: number;
  before?: string;
}

function toQuery(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

/**
 * Writes the open document to the account.
 *
 * `baseRevision` is the revision the caller started from. Send it and a write
 * built on a stale copy is refused with a 409 instead of quietly overwriting a
 * newer one made on another machine; omit it and the server accepts the write,
 * which is what a first sync from an offline document needs.
 */
export async function putCloudDocument(input: {
  id: string;
  appId: string;
  name: string;
  data: unknown;
  baseRevision?: number;
  label?: string;
}): Promise<{ id: string; revision: number; created?: boolean; checkpointed?: boolean }> {
  return request(`/api/documents/${encodeURIComponent(input.id)}`, {
    method: 'PUT',
    body: JSON.stringify({
      app_id: input.appId,
      name: input.name,
      data: input.data,
      base_revision: input.baseRevision,
      label: input.label,
    }),
  });
}

/**
 * A document left with the account so it can be handed over as a short link.
 *
 * Volt shares by putting the whole circuit in the URL fragment, which needs
 * nothing from the server and is right for almost every board. This is for the
 * ones it is not: an MCU node carrying firmware source, or a circuit saved with
 * its routed geometry, runs past what a browser will take in a URL.
 *
 * Not a Pro route. A link from somebody who already uses this is how the next
 * person finds it, and a share that required a subscription of the sender would
 * mostly stop the link being made.
 */
export interface ShareMeta {
  token: string;
  appId: string;
  name: string;
  sizeBytes: number;
  viewCount: number;
  createdAt: string;
}

export async function createShare(input: {
  appId: string;
  name: string;
  data: unknown;
}): Promise<{ token: string; sizeBytes: number }> {
  return request('/api/shares', {
    method: 'POST',
    body: JSON.stringify({ app_id: input.appId, name: input.name, data: input.data }),
  });
}

export async function revokeShare(token: string): Promise<boolean> {
  try {
    await request(`/api/shares/${encodeURIComponent(token)}`, { method: 'DELETE' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Opens a shared document. Deliberately usable with no account.
 *
 * The person following a link has usually never signed in here, and an account
 * wall is the point at which they close the tab. `request` sends the auth
 * header only when there is one, so this works signed in or out.
 */
export async function fetchSharedDocument(
  token: string
): Promise<ShareMeta & { data: unknown; blobUrls?: Record<string, string> }> {
  const res = await request<{ share: ShareMeta & { data: unknown; blobUrls?: Record<string, string> } }>(
    `/api/shared/${encodeURIComponent(token)}`
  );
  return res.share;
}

export async function fetchCloudDocuments(appId?: string): Promise<CloudDocumentMeta[]> {
  const res = await request<{ documents: CloudDocumentMeta[] }>(`/api/documents${toQuery({ app_id: appId })}`);
  return res.documents || [];
}

export async function fetchCloudDocument(id: string): Promise<CloudDocument> {
  const res = await request<{ document: CloudDocument }>(`/api/documents/${encodeURIComponent(id)}`);
  return res.document;
}

export async function fetchCloudDocumentRevisions(
  id: string
): Promise<{ current: number; revisions: CloudRevisionMeta[] }> {
  return request(`/api/documents/${encodeURIComponent(id)}/revisions`);
}

export async function fetchCloudDocumentRevision(
  id: string,
  revision: number
): Promise<{ data: unknown; blobUrls?: Record<string, string> }> {
  return request(`/api/documents/${encodeURIComponent(id)}/revisions/${revision}`);
}

export async function restoreCloudDocument(
  id: string,
  revision: number
): Promise<{ revision: number; restoredFrom: number }> {
  return request(`/api/documents/${encodeURIComponent(id)}/restore`, {
    method: 'POST',
    body: JSON.stringify({ revision }),
  });
}

export async function deleteCloudDocument(id: string): Promise<boolean> {
  try {
    await request(`/api/documents/${encodeURIComponent(id)}`, { method: 'DELETE' });
    return true;
  } catch {
    return false;
  }
}

/** Archived runs, newest first. */
export async function fetchRuns(
  filters: RunFilters = {}
): Promise<{ runs: ArchivedRun[]; nextBefore: string | null }> {
  const query = toQuery({
    app_id: filters.appId,
    device_id: filters.deviceId,
    status: filters.status,
    since: filters.since,
    until: filters.until,
    q: filters.q,
    limit: filters.limit,
    before: filters.before,
  });
  return request(`/api/runs${query}`);
}

/** One run with the trace of what the machine was doing throughout it. */
export async function fetchRun(runId: string): Promise<{ run: ArchivedRun; samples: RunSample[] }> {
  return request(`/api/runs/${encodeURIComponent(runId)}`);
}

export interface RunSummary {
  runs: number;
  completed: number;
  failed: number;
  cancelled: number;
  cutSeconds: number;
  failureRate: number;
  byDevice: Array<{ deviceId: string; appId: string; runs: number; cutSeconds: number }>;
  byMaterial: Array<{ material: string; runs: number }>;
}

export async function fetchRunSummary(filters: RunFilters = {}): Promise<RunSummary> {
  return request(`/api/runs/summary${toQuery({ app_id: filters.appId, since: filters.since, until: filters.until })}`);
}
