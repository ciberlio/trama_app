import { newId } from '../utils/ids';

export const MEDIA_DB_NAME = 'trama_media_v1';
export const MEDIA_DB_VERSION = 1;
export const MEDIA_STORE_NAME = 'blobs';
export const MEDIA_URI_PREFIX = 'media://';
export const GC_MIN_AGE_MS = 24 * 60 * 60 * 1000;

export interface MediaRecord {
  id: string;
  blob: Blob;
  mimeType: string;
  size: number;
  createdAt: number;
}

export interface MediaMeta {
  id: string;
  uri: string;
  mimeType: string;
  size: number;
  createdAt: number;
}

export function isMediaUri(uri: string | null | undefined): uri is `media://${string}` {
  return typeof uri === 'string' && uri.startsWith(MEDIA_URI_PREFIX) && uri.length > MEDIA_URI_PREFIX.length;
}

export function makeMediaUri(id: string): string {
  return `${MEDIA_URI_PREFIX}${id}`;
}

export function extractMediaId(uri: string): string | null {
  if (!isMediaUri(uri)) return null;
  return uri.slice(MEDIA_URI_PREFIX.length);
}

export function isIndexedDbAvailable(): boolean {
  return typeof indexedDB !== 'undefined';
}

let dbPromise: Promise<IDBDatabase> | null = null;
let persistenceRequested = false;

function openMediaDb(): Promise<IDBDatabase> {
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new Error('IndexedDB is not available in this environment.'));
  }
  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(MEDIA_DB_NAME, MEDIA_DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
        db.createObjectStore(MEDIA_STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      dbPromise = null;
      reject(req.error ?? new Error('Failed to open media IndexedDB.'));
    };
  });

  return dbPromise;
}

async function requestPersistentStorageOnce(): Promise<void> {
  if (persistenceRequested) return;
  persistenceRequested = true;
  try {
    await navigator.storage?.persist?.();
  } catch {
    // Ignore unsupported or denied persistence requests
  }
}

export async function saveMediaBlob(
  blob: Blob,
  preferredId?: string
): Promise<{ id: string; uri: string; size: number; mimeType: string }> {
  await requestPersistentStorageOnce();
  const db = await openMediaDb();
  const id = preferredId ?? newId('med');
  const record: MediaRecord = {
    id,
    blob,
    mimeType: blob.type || 'application/octet-stream',
    size: blob.size,
    createdAt: Date.now(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to store media blob.'));
  });

  return {
    id,
    uri: makeMediaUri(id),
    size: record.size,
    mimeType: record.mimeType,
  };
}

export async function getMediaRecord(idOrUri: string): Promise<MediaRecord | null> {
  if (!isIndexedDbAvailable()) return null;
  const id = extractMediaId(idOrUri) ?? idOrUri;
  const db = await openMediaDb();

  return new Promise<MediaRecord | null>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
    const req = tx.objectStore(MEDIA_STORE_NAME).get(id);
    req.onsuccess = () => resolve((req.result as MediaRecord | undefined) ?? null);
    req.onerror = () => reject(req.error ?? new Error('Failed to read media blob.'));
  });
}

export async function resolveMediaUrl(uri: string): Promise<string | null> {
  const record = await getMediaRecord(uri);
  if (!record) return null;
  return URL.createObjectURL(record.blob);
}

export async function listMediaRecords(): Promise<MediaMeta[]> {
  if (!isIndexedDbAvailable()) return [];
  const db = await openMediaDb();

  return new Promise<MediaMeta[]>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
    const req = tx.objectStore(MEDIA_STORE_NAME).getAll();
    req.onsuccess = () => {
      const records = (req.result as MediaRecord[] | undefined) ?? [];
      resolve(
        records.map((rec) => ({
          id: rec.id,
          uri: makeMediaUri(rec.id),
          mimeType: rec.mimeType,
          size: rec.size,
          createdAt: rec.createdAt,
        }))
      );
    };
    req.onerror = () => reject(req.error ?? new Error('Failed to list media records.'));
  });
}

export async function deleteMediaBlob(idOrUri: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const id = extractMediaId(idOrUri) ?? idOrUri;
  const db = await openMediaDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to delete media blob.'));
  });
}

export async function clearAllMedia(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openMediaDb();

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    tx.objectStore(MEDIA_STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to clear media store.'));
  });
}

export interface MediaGcResult {
  deletedCount: number;
  freedBytes: number;
  skippedDueToLock?: boolean;
}

async function runSweep(
  referencedUris: Iterable<string>,
  minAgeMs: number,
  now: number
): Promise<MediaGcResult> {
  if (!isIndexedDbAvailable()) {
    return { deletedCount: 0, freedBytes: 0 };
  }

  const referencedIds = new Set<string>();
  for (const uri of referencedUris) {
    const id = extractMediaId(uri);
    if (id) referencedIds.add(id);
  }

  const records = await listMediaRecords();
  const toDelete = records.filter(
    (rec) => !referencedIds.has(rec.id) && now - rec.createdAt >= minAgeMs
  );

  if (toDelete.length === 0) {
    return { deletedCount: 0, freedBytes: 0 };
  }

  const db = await openMediaDb();
  let freedBytes = 0;

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
    const store = tx.objectStore(MEDIA_STORE_NAME);
    for (const rec of toDelete) {
      store.delete(rec.id);
      freedBytes += rec.size;
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Failed to sweep unused media.'));
  });

  return { deletedCount: toDelete.length, freedBytes };
}

export async function gcUnusedMedia(
  referencedUris: Iterable<string>,
  options?: { minAgeMs?: number; now?: number }
): Promise<MediaGcResult> {
  const minAgeMs = options?.minAgeMs ?? GC_MIN_AGE_MS;
  const now = options?.now ?? Date.now();

  if (typeof navigator !== 'undefined' && navigator.locks?.request) {
    return navigator.locks.request(
      'trama-gc',
      { ifAvailable: true },
      async (lock) => {
        if (!lock) {
          return { deletedCount: 0, freedBytes: 0, skippedDueToLock: true };
        }
        return runSweep(referencedUris, minAgeMs, now);
      }
    );
  }

  return runSweep(referencedUris, minAgeMs, now);
}
