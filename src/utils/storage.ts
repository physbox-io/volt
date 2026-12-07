import type { PcbLayoutSnapshot, PcbOptions } from './pcbExporter';
import type { CamSetup } from './pcbTooling';
import { type Node, type Edge } from '@xyflow/react';
import { presetSync, presetForAccount, saveCloudPreset, removeCloudPreset, PRESETS_UPDATED_EVENT, type PresetsPulledDetail } from './cloudSync';
import { hasBlobRefs, resolvePwlBlobs } from './circuitBlobs';
import { getStoredAuthToken } from './apiClient';
import { copyName } from './circuitCatalog';
import { forgetRecent, renameRecent } from './recentCircuits';

export interface CircuitPreset {
  name: string;
  nodes: Node[];
  edges: Edge[];
  recommendedSimLength?: number;
  noteCard?: string;
  /**
   * When this preset was last saved, as epoch ms, stamped by `addUserPreset`.
   *
   * The merge needs some way to tell two copies of the same preset apart. It
   * travels inside the preset rather than beside it so the value the server
   * hands back is the one the saving machine wrote, not a row timestamp that
   * changes whenever anything touches the record.
   */
  savedAt?: number;
  /**
   * A small JPEG of the schematic at the last save, as a data URL, for the
   * circuit browser. Kept with the preset so it travels to the account with
   * it; loading reads only the circuit's own fields, so it never reaches the
   * canvas, a JSON export or a share link.
   */
  thumbnail?: string;
  /**
   * The CAM settings the board was set up with — trace width, clearances,
   * feeds, depths, tabs.
   *
   * They belong with the circuit rather than with the app: a board is milled
   * with the trace width and clearance it was routed for, and reopening a saved
   * design to find the CAM tab back on the defaults means re-deriving numbers
   * that were arrived at once, carefully, and then thrown away on close.
   * Partial because a preset saved before this existed has none, and because
   * anything absent should fall back to the current default rather than to
   * whatever this preset happened to freeze.
   */
  pcbOptions?: Partial<PcbOptions>;
  /**
   * The board as it was actually placed and routed, if it has been.
   *
   * The CAM settings above say how to cut a board; this says what the board
   * *is*. They are separate because laying one out is a search against a
   * wall-clock budget — the placement hunt, the maze router, the jumper
   * search all stop when time runs out — so the same circuit genuinely does
   * come out differently on a fast desktop and a slow laptop, and worse on
   * the laptop. Carrying the decided board means a design is laid out once,
   * where there is machine to do it well, and milled anywhere.
   *
   * Optional, and self-invalidating: it carries a fingerprint of the circuit
   * and the board settings it was routed from, and is ignored the moment
   * either has moved. A preset saved before this existed simply has none.
   */
  pcbLayout?: PcbLayoutSnapshot;
  /**
   * How the CAM tab was set up: which bit, which laminate, and whether the
   * isolation depth is derived.
   *
   * {@link pcbOptions} carries the numbers those choices produced, which is
   * not the same thing. Opening the circuit on another machine restored the
   * numbers and then re-derived the auto isolation depth from that machine's
   * own bit and laminate — so a board milled at one depth came back set to
   * another, with nothing on screen to say why. See `CamSetup`.
   */
  camSetup?: CamSetup;
}

export interface AppSettings {
  showAura: boolean;
  simLength: number;
  simResolution: 'normal' | 'high';
}

const SETTINGS_KEY = 'circuitexpt_settings';
const MACHINING_KEY = 'circuitexpt_machining_options';
const USER_PRESETS_KEY = 'circuitexpt_user_presets';
const PCB_LAYOUT_KEY = 'circuitexpt_pcb_layout';

// ─── Settings ────────────────────────────────────────────────────────────────

export function loadSettings(): Partial<AppSettings> {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<AppSettings>;
  } catch {
    return {};
  }
}

export function saveSettings(s: Partial<AppSettings>): void {
  try {
    const existing = loadSettings();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...existing, ...s }));
  } catch {
    // Silently ignore quota errors etc.
  }
}

// ─── User Presets ─────────────────────────────────────────────────────────────

/**
 * Circuits the account holds that this browser had no room for, for the session.
 * Listed and loadable with the rest; every read and write below goes round them.
 */
const accountOnly: Record<string, CircuitPreset> = {};

export function loadUserPresets(): Record<string, CircuitPreset> {
  try {
    const raw = localStorage.getItem(USER_PRESETS_KEY);
    return { ...accountOnly, ...(raw ? (JSON.parse(raw) as Record<string, CircuitPreset>) : {}) };
  } catch {
    return { ...accountOnly };
  }
}

let lastWriteFailed = false;

/** Whether the last write of the presets was refused, which the browser does when full. */
export function takeLastWriteFailed(): boolean {
  const failed = lastWriteFailed;
  lastWriteFailed = false;
  return failed;
}

export function saveUserPresets(presets: Record<string, CircuitPreset>): void {
  const stored = { ...presets };
  for (const key of Object.keys(accountOnly)) {
    if (!Object.hasOwn(presets, key)) {
      delete accountOnly[key];
    } else {
      accountOnly[key] = presets[key];
      delete stored[key];
    }
  }
  try {
    localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(stored));
  } catch {
    lastWriteFailed = true;
  }
}

/** What to say when a circuit will not fit. */
export function noRoomMessage(name: string): string {
  return `There is no room left in this browser to save “${name}”. Delete a saved circuit, or export this one to a file.`;
}

/*
 * Saving and deleting also push to the account, fire-and-forget.
 *
 * These two functions are the only places a user preset is written in this app,
 * which is what makes them the seam to hang cloud sync on — the same reason Mesh
 * consolidated its four hand-rolled localStorage calls into one module before it
 * could sync anything. The local write is what the user is waiting on, so a failed
 * upload must never be able to lose it, and `cloudSync` no-ops when signed out.
 */

export function addUserPreset(
  key: string,
  preset: CircuitPreset,
  { keepDate = false }: { keepDate?: boolean } = {},
): Record<string, CircuitPreset> {
  const existing = loadUserPresets();
  // Stamped here rather than at each call site so every save is dated, whether
  // it came from the dialog, the toolbar button or the MCP bridge. A rename
  // keeps the date it had.
  const stamped: CircuitPreset = keepDate && typeof preset.savedAt === 'number' ? preset : { ...preset, savedAt: Date.now() };
  const updated = { ...existing, [key]: stamped };
  saveUserPresets(updated);
  if (lastWriteFailed) {
    void saveCloudPreset(key, stamped);
    if (!getStoredAuthToken()) return existing;
    lastWriteFailed = false;
    accountOnly[key] = stamped;
  }
  // Callers that hold the preset list in React state get it back from the
  // return value, but a writer outside React — the MCP bridge — has nowhere to
  // put it, so the copy on screen would go on serving the version it was
  // seeded with. Loading the preset back then returned the *old* circuit and
  // the old note card, with the new one sitting correctly in localStorage.
  window.dispatchEvent(new Event(PRESETS_UPDATED_EVENT));
  void saveCloudPreset(key, stamped);
  return updated;
}

export function removeUserPreset(key: string): Record<string, CircuitPreset> {
  const existing = loadUserPresets();
  const updated = { ...existing };
  delete updated[key];
  saveUserPresets(updated);
  window.dispatchEvent(new Event(PRESETS_UPDATED_EVENT));
  void removeCloudPreset(key);
  forgetRecent(key);
  return updated;
}

/** A saved circuit's name as the person typed it, without the `User:` it is stored under. */
export function userPresetName(preset: CircuitPreset): string {
  return preset.name.replace(/^User:\s*/, '');
}

export type PresetFileResult = { ok: true; key: string; name: string } | { ok: false; message: string };

/**
 * Renames a saved circuit: a save under the new name, then the old one
 * deleted. The key follows the name, so it is a new preset as far as storage
 * and the account are concerned, carrying the old one's date and picture.
 */
export function renameUserPreset(fromKey: string, to: string): PresetFileResult {
  const name = to.trim();
  const presets = loadUserPresets();
  const from = presets[fromKey];
  if (!from) return { ok: false, message: 'That circuit is no longer saved.' };
  if (!name) return { ok: false, message: 'A circuit needs a name.' };
  const key = nameToKey(name);
  if (key === fromKey) {
    if (name !== userPresetName(from)) addUserPreset(key, { ...from, name: `User: ${name}` }, { keepDate: true });
    return { ok: true, key, name };
  }
  if (presets[key]) return { ok: false, message: `There is already a circuit called “${userPresetName(presets[key])}”.` };
  addUserPreset(key, { ...from, name: `User: ${name}` }, { keepDate: true });
  if (takeLastWriteFailed()) return { ok: false, message: noRoomMessage(name) };
  // Moved before the delete, which would otherwise forget it.
  renameRecent(fromKey, key);
  removeUserPreset(fromKey);
  return { ok: true, key, name };
}

/** Saves a copy of a circuit as "<name> copy", dated now. */
export function duplicateUserPreset(fromKey: string): PresetFileResult {
  const presets = loadUserPresets();
  const from = presets[fromKey];
  if (!from) return { ok: false, message: 'That circuit is no longer saved.' };
  const taken = Object.values(presets).map(userPresetName);
  let name = copyName(userPresetName(from), taken);
  // Names that differ only in punctuation share a key; step past those too.
  while (presets[nameToKey(name)]) {
    taken.push(name);
    name = copyName(name, taken);
  }
  const key = nameToKey(name);
  addUserPreset(key, { ...from, name: `User: ${name}` });
  if (takeLastWriteFailed()) return { ok: false, message: noRoomMessage(name) };
  return { ok: true, key, name };
}

presetSync.connect({
  held: loadUserPresets,
  read: async (key) => {
    const preset = loadUserPresets()[key];
    return preset ? presetForAccount(preset) : null;
  },
  write: (key, data) => {
    const presets = loadUserPresets();
    presets[key] = data as CircuitPreset;
    saveUserPresets(presets);
    if (lastWriteFailed) {
      lastWriteFailed = false;
      accountOnly[key] = data as CircuitPreset;
    }
    return true;
  },
  remove: (key) => {
    const presets = loadUserPresets();
    if (!Object.hasOwn(presets, key)) return;
    delete presets[key];
    delete accountOnly[key];
    saveUserPresets(presets);
    forgetRecent(key);
  },
  renamed: (data, key) => ({ ...(data as CircuitPreset), name: `User: ${key.replace(/^user_/, '')}` }),
  fromCloud: async (data, blobUrls) => {
    const resolved = await resolvePwlBlobs(data, blobUrls);
    return hasBlobRefs(resolved) ? null : resolved;
  },
  changed: (refreshed) => {
    window.dispatchEvent(new CustomEvent<PresetsPulledDetail>(PRESETS_UPDATED_EVENT, { detail: { refreshed } }));
  },
});

/** Derive a safe localStorage key from a user-supplied name */
/**
 * Storage key for a user preset, from its display name.
 *
 * Idempotent on purpose. Presets are *listed* by key, so the obvious thing to
 * do with a name read off that list is pass it straight back to save over it -
 * and prefixing unconditionally turned `user_teknobox_fixed` into
 * `user_user_teknobox_fixed`, quietly forking a second preset instead of
 * overwriting the first. The original then looked as though something had
 * reverted it, which is a genuinely hard thing to diagnose from the outside.
 *
 * The cost is that a preset a person deliberately names "user something"
 * cannot have its own `user_user_` key. That is a far smaller problem than a
 * save that silently goes somewhere else.
 */
export function nameToKey(name: string): string {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  return slug.startsWith('user_') ? slug : 'user_' + slug;
}

// ─── Machining settings ──────────────────────────────────────────────────────
//
// Held apart from the circuit so the CAM tab survives being closed, and so a
// preset can carry a copy without the modal having to know about presets.

export function loadMachiningSettings(): Partial<PcbOptions> {
  try {
    const raw = localStorage.getItem(MACHINING_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveMachiningSettings(options: Partial<PcbOptions>): void {
  try {
    localStorage.setItem(MACHINING_KEY, JSON.stringify(options));
  } catch {
    // Non-fatal: the settings just will not survive a reload.
  }
}

// ─── The routed board ────────────────────────────────────────────────────────
//
// Kept beside the machining settings and for the same reason: the export
// dialog is mounted on demand, so there is nowhere to hand this through props
// when a preset is loaded. One slot, holding the last board that was routed —
// which is the board on the canvas, since a snapshot that does not match what
// is on the canvas is refused by the exporter rather than used.

let memoryLayoutSnapshot: PcbLayoutSnapshot | undefined;

export function loadLayoutSnapshot(): PcbLayoutSnapshot | undefined {
  if (memoryLayoutSnapshot) return memoryLayoutSnapshot;
  try {
    const raw = localStorage.getItem(PCB_LAYOUT_KEY);
    if (!raw) return undefined;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      memoryLayoutSnapshot = parsed as PcbLayoutSnapshot;
      return memoryLayoutSnapshot;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

/**
 * Stores a routed board, or clears the slot when handed nothing.
 *
 * Clearing matters on load: opening a preset that has no saved layout has to
 * take the previous circuit's board away, or the slot goes on describing a
 * circuit that is no longer open. Nothing unsafe would come of leaving it —
 * the fingerprint would reject it — but a stale entry is a megabyte of
 * somebody else's board sitting in a quota this app shares with its presets.
 */
export function saveLayoutSnapshot(snapshot: PcbLayoutSnapshot | undefined | null): void {
  if (!snapshot) {
    memoryLayoutSnapshot = undefined;
    try {
      localStorage.removeItem(PCB_LAYOUT_KEY);
    } catch {
      // Ignore storage errors when clearing.
    }
    return;
  }
  memoryLayoutSnapshot = snapshot;
  try {
    localStorage.setItem(PCB_LAYOUT_KEY, JSON.stringify(snapshot));
  } catch {
    // Out of quota: the in-memory copy still serves repeated layout/preview
    // calls in this session, and after a reload the board is rebuilt by routing.
  }
}
