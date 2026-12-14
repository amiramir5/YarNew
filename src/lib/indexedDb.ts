/**
 * YarNew Offline-First IndexedDB Engine
 * High-capacity, structured offline storage for sessions, mistakes, exams, plans,
 * notes, progress, and auto-backups. Immune to 5MB localStorage quota exhaustion.
 */

const DB_NAME = 'YarNew_OfflineDB_v1';
const DB_VERSION = 1;
const OPEN_TIMEOUT_MS = 8000;
const READ_TIMEOUT_MS = 8000;

export const IDB_STORES = {
  SESSIONS: 'sessions',
  EXAMS: 'exams',
  MISTAKES: 'mistakes',
  PLANS: 'plans',
  NOTES: 'notes',
  PROGRESS: 'progress',
  BACKUPS: 'backups',
  SYNC_OUTBOX: 'sync_outbox',
  KEYVAL: 'keyval',
} as const;

export type StoreName = typeof IDB_STORES[keyof typeof IDB_STORES];

export interface ScopedRestoreWrite {
  storeName: StoreName;
  /** Entity rows to replace for the active owner. */
  records?: Array<{ id: string; user_email?: string | null; [key: string]: any }>;
  /** Key-value row to replace when storeName is KEYVAL. */
  key?: string;
  value?: unknown;
  ownerEmail?: string;
}

export class PersistenceError extends Error {
  public readonly isQuota: boolean;
  public readonly storeName?: string;
  public readonly key?: string;

  constructor(message: string, options?: { isQuota?: boolean; storeName?: string; key?: string; cause?: unknown }) {
    super(message);
    this.name = 'PersistenceError';
    this.isQuota = Boolean(options?.isQuota);
    this.storeName = options?.storeName;
    this.key = options?.key;
    if (options?.cause) {
      (this as any).cause = options.cause;
    }
  }
}

export interface PersistenceResult<T = void> {
  ok: boolean;
  data?: T;
  error?: PersistenceError;
}

export function isQuotaError(err: any): boolean {
  if (!err) return false;
  return Boolean(
    err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014 ||
      err.number === -2147024882
  );
}

let dbPromise: Promise<IDBDatabase> | null = null;

export function _resetDbPromiseForTesting(): void {
  dbPromise = null;
}

export function isIndexedDbSupported(): boolean {
  return (
    (typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined') ||
    (typeof indexedDB !== 'undefined')
  );
}

export function openYarNewDb(): Promise<IDBDatabase> {
  if (!isIndexedDbSupported()) {
    return Promise.reject(new Error('IndexedDB is not supported in this environment'));
  }

  if (dbPromise) return dbPromise;

  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      dbPromise = null;
      reject(new Error('IndexedDB open timed out'));
    }, OPEN_TIMEOUT_MS);

    const fail = (error: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      dbPromise = null;
      reject(error);
    };

    try {
      const idb = typeof indexedDB !== 'undefined' ? indexedDB : window.indexedDB;
      const request = idb.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;

        // Structured entity stores with 'id' primary key
        const entityStores: StoreName[] = [
          IDB_STORES.SESSIONS,
          IDB_STORES.EXAMS,
          IDB_STORES.MISTAKES,
          IDB_STORES.PLANS,
          IDB_STORES.NOTES,
          IDB_STORES.PROGRESS,
          IDB_STORES.BACKUPS,
          IDB_STORES.SYNC_OUTBOX,
        ];

        for (const store of entityStores) {
          if (!db.objectStoreNames.contains(store)) {
            const os = db.createObjectStore(store, { keyPath: 'id' });
            os.createIndex('updated_at', 'updated_at', { unique: false });
            os.createIndex('deleted_at', 'deleted_at', { unique: false });
          }
        }

        // Generic Key-Value store for settings, tokens, metadata
        if (!db.objectStoreNames.contains(IDB_STORES.KEYVAL)) {
          db.createObjectStore(IDB_STORES.KEYVAL, { keyPath: 'key' });
        }
      };

      request.onsuccess = () => {
        if (settled) {
          try { request.result?.close?.(); } catch {}
          return;
        }
        settled = true;
        clearTimeout(timeoutId);
        resolve(request.result);
      };

      request.onerror = () => {
        fail(request.error || new Error('Failed to open IndexedDB'));
      };

      request.onblocked = () => {
        console.warn('[IndexedDB] Database open blocked by another tab.');
        fail(new Error('IndexedDB open blocked by another tab'));
      };
    } catch (err) {
      fail(err);
    }
  });

  return dbPromise;
}

export async function idbGet<T>(storeName: StoreName, id: string): Promise<T | null> {
  if (!isIndexedDbSupported()) return null;
  try {
    const db = await openYarNewDb();
    return new Promise<T | null>((resolve, reject) => {
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve(null);
      }, READ_TIMEOUT_MS);
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(id);
      req.onsuccess = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        resolve((req.result as T) || null);
      };
      req.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        reject(req.error);
      };
    });
  } catch (err) {
    console.warn(`[IDB] Error reading ${storeName}/${id}:`, err);
    return null;
  }
}

export async function idbGetAll<T>(storeName: StoreName): Promise<T[]> {
  if (!isIndexedDbSupported()) return [];
  try {
    const db = await openYarNewDb();
    return new Promise<T[]>((resolve, reject) => {
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        resolve([]);
      }, READ_TIMEOUT_MS);
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        resolve((req.result as T[]) || []);
      };
      req.onerror = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        reject(req.error);
      };
    });
  } catch (err) {
    console.warn(`[IDB] Error reading all from ${storeName}:`, err);
    return [];
  }
}

export async function idbPut<T extends { id: string }>(
  storeName: StoreName,
  item: T
): Promise<PersistenceResult> {
  if (!isIndexedDbSupported()) {
    return {
      ok: false,
      error: new PersistenceError('IndexedDB is not supported in this environment', { storeName, key: item?.id }),
    };
  }
  if (!item?.id) {
    return {
      ok: false,
      error: new PersistenceError('Invalid item: missing id property', { storeName }),
    };
  }
  try {
    const db = await openYarNewDb();
    return await new Promise<PersistenceResult>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(item);
      req.onerror = () => {
        const quota = isQuotaError(req.error);
        resolve({
          ok: false,
          error: new PersistenceError(req.error?.message || `Failed to put item in ${storeName}`, {
            isQuota: quota,
            storeName,
            key: item.id,
            cause: req.error,
          }),
        });
      };
      tx.onerror = () => {
        const quota = isQuotaError(tx.error);
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction error on ${storeName}`, {
            isQuota: quota,
            storeName,
            key: item.id,
            cause: tx.error,
          }),
        });
      };
      // A request can succeed and the transaction still abort afterwards, so
      // success is only reported once the transaction is fully committed.
      tx.onabort = () => {
        const quota = isQuotaError(tx.error);
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction aborted on ${storeName}`, {
            isQuota: quota,
            storeName,
            key: item.id,
            cause: tx.error,
          }),
        });
      };
      tx.oncomplete = () => resolve({ ok: true });
    });
  } catch (err: any) {
    const quota = isQuotaError(err);
    console.warn(`[IDB] Error writing to ${storeName}:`, err);
    return {
      ok: false,
      error: new PersistenceError(err?.message || `Error opening IndexedDB for put on ${storeName}`, {
        isQuota: quota,
        storeName,
        key: item?.id,
        cause: err,
      }),
    };
  }
}

export async function idbPutBulk<T extends { id: string }>(
  storeName: StoreName,
  items: T[]
): Promise<PersistenceResult> {
  if (!isIndexedDbSupported()) {
    return {
      ok: false,
      error: new PersistenceError('IndexedDB is not supported in this environment', { storeName }),
    };
  }
  if (!Array.isArray(items) || items.length === 0) {
    return { ok: true };
  }
  try {
    const db = await openYarNewDb();
    return await new Promise<PersistenceResult>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      for (const it of items) {
        if (it && it.id) {
          store.put(it);
        }
      }
      tx.oncomplete = () => resolve({ ok: true });
      tx.onerror = () => {
        const quota = isQuotaError(tx.error);
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Bulk write failed on ${storeName}`, {
            isQuota: quota,
            storeName,
            cause: tx.error,
          }),
        });
      };
    });
  } catch (err: any) {
    const quota = isQuotaError(err);
    console.warn(`[IDB] Bulk write error on ${storeName}:`, err);
    return {
      ok: false,
      error: new PersistenceError(err?.message || `Error opening IndexedDB for bulk put on ${storeName}`, {
        isQuota: quota,
        storeName,
        cause: err,
      }),
    };
  }
}

export async function idbDelete(storeName: StoreName, id: string): Promise<PersistenceResult> {
  if (!isIndexedDbSupported()) {
    return {
      ok: false,
      error: new PersistenceError('IndexedDB is not supported in this environment', { storeName, key: id }),
    };
  }
  if (!id) return { ok: true };
  try {
    const db = await openYarNewDb();
    return await new Promise<PersistenceResult>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.delete(id);
      req.onerror = () => {
        resolve({
          ok: false,
          error: new PersistenceError(req.error?.message || `Failed to delete from ${storeName}`, {
            storeName,
            key: id,
            cause: req.error,
          }),
        });
      };
      tx.onerror = () => {
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction error deleting from ${storeName}`, {
            storeName,
            key: id,
            cause: tx.error,
          }),
        });
      };
      tx.onabort = () => {
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction aborted deleting from ${storeName}`, {
            storeName,
            key: id,
            cause: tx.error,
          }),
        });
      };
      tx.oncomplete = () => resolve({ ok: true });
    });
  } catch (err: any) {
    console.warn(`[IDB] Delete error on ${storeName}/${id}:`, err);
    return {
      ok: false,
      error: new PersistenceError(err?.message || `Error opening IndexedDB for delete on ${storeName}`, {
        storeName,
        key: id,
        cause: err,
      }),
    };
  }
}

export async function idbClear(storeName: StoreName): Promise<PersistenceResult> {
  if (!isIndexedDbSupported()) {
    return {
      ok: false,
      error: new PersistenceError('IndexedDB is not supported in this environment', { storeName }),
    };
  }
  try {
    const db = await openYarNewDb();
    return await new Promise<PersistenceResult>((resolve) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.clear();
      req.onerror = () => {
        resolve({
          ok: false,
          error: new PersistenceError(req.error?.message || `Failed to clear ${storeName}`, {
            storeName,
            cause: req.error,
          }),
        });
      };
      tx.onerror = () => {
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction error clearing ${storeName}`, {
            storeName,
            cause: tx.error,
          }),
        });
      };
      tx.onabort = () => {
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction aborted clearing ${storeName}`, {
            storeName,
            cause: tx.error,
          }),
        });
      };
      tx.oncomplete = () => resolve({ ok: true });
    });
  } catch (err: any) {
    console.warn(`[IDB] Clear error on ${storeName}:`, err);
    return {
      ok: false,
      error: new PersistenceError(err?.message || `Error opening IndexedDB for clear on ${storeName}`, {
        storeName,
        cause: err,
      }),
    };
  }
}

/**
 * Atomically mirror a restore without clearing a shared object store.
 *
 * Entity stores can contain rows for several accounts. Only rows belonging to
 * the active owner are replaced; guest rows are the rows without user_email.
 * All requested stores participate in one read/write transaction, so a failed
 * restore cannot leave a half-applied IndexedDB mirror behind.
 */
export async function idbApplyScopedRestore(writes: ScopedRestoreWrite[]): Promise<PersistenceResult> {
  if (!isIndexedDbSupported()) {
    return {
      ok: false,
      error: new PersistenceError('IndexedDB is not supported in this environment'),
    };
  }
  if (!writes.length) return { ok: true };

  try {
    const db = await openYarNewDb();
    const storeNames = Array.from(new Set(writes.map((write) => write.storeName)));
    return await new Promise<PersistenceResult>((resolve) => {
      let settled = false;
      const timeoutId = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { tx.abort(); } catch {}
        resolve({
          ok: false,
          error: new PersistenceError('IndexedDB restore transaction timed out'),
        });
      }, READ_TIMEOUT_MS);
      const finish = (result: PersistenceResult) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        resolve(result);
      };
      const tx = db.transaction(storeNames, 'readwrite');
      const failure = (message: string, cause?: unknown) =>
        finish({
          ok: false,
          error: new PersistenceError(message, { cause }),
        });

      tx.onerror = () => failure(tx.error?.message || 'IndexedDB restore transaction failed', tx.error);
      tx.onabort = () => failure(tx.error?.message || 'IndexedDB restore transaction aborted', tx.error);
      tx.oncomplete = () => finish({ ok: true });

      for (const write of writes) {
        const store = tx.objectStore(write.storeName);
        if (write.storeName === IDB_STORES.KEYVAL) {
          if (write.key) store.put({ key: write.key, value: write.value, updated_at: Date.now() });
          continue;
        }

        const records = Array.isArray(write.records) ? write.records : [];
        const ownerEmail = String(write.ownerEmail || '').trim().toLowerCase();
        const getAll = store.getAll();
        getAll.onerror = () => {
          try { tx.abort(); } catch {}
          failure(`IndexedDB restore could not read ${write.storeName}`, getAll.error);
        };
        getAll.onsuccess = () => {
          const existing = Array.isArray(getAll.result) ? getAll.result : [];
          for (const current of existing) {
            const currentEmail = String(current?.user_email || '').trim().toLowerCase();
            const belongsToOwner = ownerEmail ? currentEmail === ownerEmail : !currentEmail;
            if (belongsToOwner && current?.id) store.delete(current.id);
          }
          for (const record of records) {
            if (record?.id) store.put(record);
          }
        };
      }
    });
  } catch (err: any) {
    return {
      ok: false,
      error: new PersistenceError(err?.message || 'Error opening IndexedDB for restore', { cause: err }),
    };
  }
}

// Key-Value helper for arbitrary non-entity objects
export async function idbSetVal<T>(key: string, value: T): Promise<PersistenceResult> {
  if (!isIndexedDbSupported()) {
    return {
      ok: false,
      error: new PersistenceError('IndexedDB is not supported in this environment', { key }),
    };
  }
  if (!key) {
    return {
      ok: false,
      error: new PersistenceError('Invalid key: key is required'),
    };
  }
  try {
    const db = await openYarNewDb();
    return await new Promise<PersistenceResult>((resolve) => {
      const tx = db.transaction(IDB_STORES.KEYVAL, 'readwrite');
      const store = tx.objectStore(IDB_STORES.KEYVAL);
      const req = store.put({ key, value, updated_at: Date.now() });
      req.onerror = () => {
        const quota = isQuotaError(req.error);
        resolve({
          ok: false,
          error: new PersistenceError(req.error?.message || `Failed to put key ${key} in KEYVAL`, {
            isQuota: quota,
            storeName: IDB_STORES.KEYVAL,
            key,
            cause: req.error,
          }),
        });
      };
      tx.onerror = () => {
        const quota = isQuotaError(tx.error);
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction error on KEYVAL for key ${key}`, {
            isQuota: quota,
            storeName: IDB_STORES.KEYVAL,
            key,
            cause: tx.error,
          }),
        });
      };
      tx.onabort = () => {
        const quota = isQuotaError(tx.error);
        resolve({
          ok: false,
          error: new PersistenceError(tx.error?.message || `Transaction aborted on KEYVAL for key ${key}`, {
            isQuota: quota,
            storeName: IDB_STORES.KEYVAL,
            key,
            cause: tx.error,
          }),
        });
      };
      tx.oncomplete = () => resolve({ ok: true });
    });
  } catch (err: any) {
    const quota = isQuotaError(err);
    console.warn(`[IDB] SetVal error on ${key}:`, err);
    return {
      ok: false,
      error: new PersistenceError(err?.message || `Error opening IndexedDB for setVal on ${key}`, {
        isQuota: quota,
        storeName: IDB_STORES.KEYVAL,
        key,
        cause: err,
      }),
    };
  }
}

export async function idbGetVal<T>(key: string, defaultValue: T): Promise<T> {
  if (!isIndexedDbSupported() || !key) return defaultValue;
  try {
    const db = await openYarNewDb();
    return new Promise<T>((resolve) => {
      const tx = db.transaction(IDB_STORES.KEYVAL, 'readonly');
      const store = tx.objectStore(IDB_STORES.KEYVAL);
      const req = store.get(key);
      req.onsuccess = () => {
        if (req.result && req.result.value !== undefined) {
          resolve(req.result.value as T);
        } else {
          resolve(defaultValue);
        }
      };
      req.onerror = () => resolve(defaultValue);
    });
  } catch {
    return defaultValue;
  }
}
