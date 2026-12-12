/**
 * Minimal in-memory IndexedDB used by the Node test runner.
 *
 * `idbPut` only reports success after `tx.oncomplete`, so every transaction in
 * this mock completes on the next macrotask — exactly like a real browser.
 */
import { IDB_STORES, _resetDbPromiseForTesting } from '../src/lib/indexedDb';

class MockObjectStore {
  readonly data = new Map<string, any>();

  get(id: string) {
    const req: any = {
      result: this.data.has(id) ? JSON.parse(JSON.stringify(this.data.get(id))) : undefined,
    };
    setTimeout(() => req.onsuccess?.({ target: req }), 0);
    return req;
  }

  getAll() {
    const req: any = {
      result: Array.from(this.data.values()).map((v) => JSON.parse(JSON.stringify(v))),
    };
    setTimeout(() => req.onsuccess?.({ target: req }), 0);
    return req;
  }

  put(item: any) {
    this.data.set(item.id ?? item.key, JSON.parse(JSON.stringify(item)));
    const req: any = {};
    setTimeout(() => req.onsuccess?.({ target: req }), 0);
    return req;
  }

  delete(id: string) {
    this.data.delete(id);
    const req: any = {};
    setTimeout(() => req.onsuccess?.({ target: req }), 0);
    return req;
  }

  clear() {
    this.data.clear();
    const req: any = {};
    setTimeout(() => req.onsuccess?.({ target: req }), 0);
    return req;
  }

  createIndex() {}
}

class MockIdbDatabase {
  readonly stores = new Map<string, MockObjectStore>();

  constructor() {
    for (const name of Object.values(IDB_STORES)) {
      this.stores.set(name, new MockObjectStore());
    }
  }

  get objectStoreNames() {
    const list = Array.from(this.stores.keys());
    return { contains: (name: string) => list.includes(name) };
  }

  createObjectStore(name: string) {
    const store = new MockObjectStore();
    this.stores.set(name, store);
    return store;
  }

  transaction(name: string | string[]) {
    const target = Array.isArray(name) ? name[0] : name;
    const tx: any = {
      objectStore: () => {
        let store = this.stores.get(target);
        if (!store) {
          store = new MockObjectStore();
          this.stores.set(target, store);
        }
        return store;
      },
    };
    setTimeout(() => tx.oncomplete?.(), 0);
    return tx;
  }
}

let activeDatabase: MockIdbDatabase | null = null;

export function installMockIdb(): void {
  _resetDbPromiseForTesting();
  activeDatabase = new MockIdbDatabase();
  const database = activeDatabase;
  const idbMock = {
    open: () => {
      const req: any = { result: database };
      setTimeout(() => {
        req.onupgradeneeded?.({ target: req });
        req.onsuccess?.({ target: req });
      }, 0);
      return req;
    },
  };

  (globalThis as any).indexedDB = idbMock;
  const win = (globalThis as any).window ?? {};
  win.indexedDB = idbMock;
  (globalThis as any).window = win;
}

export function uninstallMockIdb(): void {
  delete (globalThis as any).indexedDB;
  const win = (globalThis as any).window;
  if (win) delete win.indexedDB;
  activeDatabase = null;
  _resetDbPromiseForTesting();
}

export function readMockStore<T = any>(storeName: string): T[] {
  const store = activeDatabase?.stores.get(storeName);
  return store ? (Array.from(store.data.values()) as T[]) : [];
}

export function installLocalStorage(): Map<string, string> {
  const memory = new Map<string, string>();
  const stub = {
    getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
    setItem: (key: string, value: string) => void memory.set(key, String(value)),
    removeItem: (key: string) => void memory.delete(key),
    clear: () => memory.clear(),
    key: (index: number) => Array.from(memory.keys())[index] ?? null,
    get length() {
      return memory.size;
    },
  };
  (globalThis as any).localStorage = stub;
  const win = (globalThis as any).window ?? {};
  win.localStorage = stub;
  (globalThis as any).window = win;
  return memory;
}
