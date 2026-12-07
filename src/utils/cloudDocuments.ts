/**
 * Volt's cloud autosave: the shared engine (`@physbox-io/ui/cloud`), given
 * Volt's API client and the storage keys this browser has always used for it.
 *
 * The engine — debouncing, conflicts, the unsaved-work offer, never writing a
 * document nobody touched — lives in the ui package, because Etch, Volt and
 * Mesh each had a copy and fixes had to be made three times.
 */

import { createCloudAutosave } from '@physbox-io/ui/cloud';
import {
  isProAccount,
  isProRequired,
  getStoredAuthToken,
  putCloudDocument,
  fetchCloudDocument,
  deleteCloudDocument,
} from './apiClient';
import { externalizableChars, externalizePwlData, forgetUploadedBlobs, resolvePwlBlobs } from './circuitBlobs';

export type { AutosaveState, AutosaveStatus, CloudDraft } from '@physbox-io/ui/cloud';

export const cloudAutosave = createCloudAutosave({
  appId: 'circuit',
  storagePrefix: 'circuit',
  api: { isProAccount, isProRequired, getStoredAuthToken, putCloudDocument, fetchCloudDocument, deleteCloudDocument },
  // Big PWL arrays (recorded/uploaded audio) go to the blob store and are named
  // by hash (circuitBlobs.ts), so the size gate measures the document without them.
  externalizableChars,
  toCloud: externalizePwlData,
  fromCloud: (doc) => resolvePwlBlobs(doc.data, doc.blobUrls),
  recoverable: (err) => {
    if (err.code !== 'blobs_missing') return false;
    forgetUploadedBlobs();
    return true;
  },
});
