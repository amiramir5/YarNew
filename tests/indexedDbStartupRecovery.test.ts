import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  reconcileCollection,
  reconcileStartupData,
  IdentifiableEntity,
} from '../src/lib/startupRecovery';
import {
  IDB_STORES,
  _resetDbPromiseForTesting,
  idbPut,
  idbGet,
  idbSetVal,
  PersistenceError,
  isQuotaError,
} from '../src/lib/indexedDb';
import { STORAGE_KEYS, getUserScopedKey } from '../src/lib/storage';
import { Session, Exam, MistakeCard } from '../src/types';

// Mock Web Storage & IndexedDB environment for Node
class LocalStorageMock {
  private store: Map<string, string> = new Map();

  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  clear(): void {
    this.store.clear();
  }
  get length(): number {
    return this.store.size;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
}

// In-memory IndexedDB mock
class MockObjectStore {
  private data: Map<string, any> = new Map();

  get(id: string) {
    const res = this.data.get(id);
    const req: any = { result: res ? JSON.parse(JSON.stringify(res)) : undefined };
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    }, 0);
    return req;
  }

  getAll() {
    const res = Array.from(this.data.values()).map((v) => JSON.parse(JSON.stringify(v)));
    const req: any = { result: res };
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    }, 0);
    return req;
  }

  put(item: any) {
    const key = item.id || item.key;
    this.data.set(key, JSON.parse(JSON.stringify(item)));
    const req: any = {};
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    }, 0);
    return req;
  }

  delete(id: string) {
    this.data.delete(id);
    const req: any = {};
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    }, 0);
    return req;
  }

  clear() {
    this.data.clear();
    const req: any = {};
    setTimeout(() => {
      if (req.onsuccess) req.onsuccess({ target: req });
    }, 0);
    return req;
  }

  createIndex() {}
}

class MockIDBDatabase {
  private stores: Map<string, MockObjectStore> = new Map();

  constructor() {
    for (const s of Object.values(IDB_STORES)) {
      this.stores.set(s, new MockObjectStore());
    }
  }

  get objectStoreNames() {
    const list = Array.from(this.stores.keys());
    return {
      contains: (name: string) => list.includes(name),
    };
  }

  createObjectStore(name: string) {
    const store = new MockObjectStore();
    this.stores.set(name, store);
    return store;
  }

  transaction(storeNames: string | string[], mode: string) {
    const db = this;
    const tx: any = {
      objectStore: (name: string) => {
        let st = db.stores.get(name);
        if (!st) {
          st = new MockObjectStore();
          db.stores.set(name, st);
        }
        return st;
      },
    };
    setTimeout(() => {
      if (tx.oncomplete) tx.oncomplete();
    }, 0);
    return tx;
  }
}

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'sess-' + Math.random().toString(36).slice(2, 8),
    created_at: 1000,
    updated_at: 1000,
    deleted_at: null,
    device_id: 'test',
    subject: 'bio',
    seconds: 3600,
    correct: 10,
    wrong: 2,
    blank: 0,
    note: '',
    day: '1403-08-20',
    type: 'آموزش',
    ...overrides,
  };
}

function makeExam(overrides: Partial<Exam> = {}): Exam {
  return {
    id: 'exam-' + Math.random().toString(36).slice(2, 8),
    created_at: 1000,
    updated_at: 1000,
    deleted_at: null,
    device_id: 'test',
    subject: 'chem',
    day: '1403-08-20',
    correct: 20,
    wrong: 5,
    blank: 5,
    duration: 30,
    percent: 60,
    note: '',
    ...overrides,
  };
}

describe('IndexedDB Startup Hydration & Reconciliation Engine (Task 1)', () => {
  let mockDb: MockIDBDatabase;

  beforeEach(() => {
    _resetDbPromiseForTesting();
    mockDb = new MockIDBDatabase();
    const idbMock = {
      open: () => {
        const req: any = { result: mockDb };
        setTimeout(() => {
          if (req.onupgradeneeded) req.onupgradeneeded({ target: req });
          if (req.onsuccess) req.onsuccess({ target: req });
        }, 0);
        return req;
      },
    };
    (global as any).localStorage = new LocalStorageMock();
    (global as any).indexedDB = idbMock;
    (global as any).window = {
      localStorage: (global as any).localStorage,
      indexedDB: idbMock,
    };
  });

  it('reconciles empty LocalStorage with populated IndexedDB without data loss', async () => {
    const key = 'ky_sessions_test';
    const localSessions: Session[] = [];

    // Pre-populate mock IDB data via entity store
    const sampleSession = makeSession({
      id: 'sess-101',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'test',
      subject: 'bio',
      seconds: 3600,
    });

    // Simulate item already in IDB
    const idbStore = (mockDb ? mockDb : new MockIDBDatabase()).transaction(IDB_STORES.SESSIONS, 'readwrite').objectStore(IDB_STORES.SESSIONS);
    idbStore.put(sampleSession);

    // Call reconcileCollection
    const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<Session>(
      key,
      IDB_STORES.SESSIONS,
      localSessions
    );

    assert.equal(merged.length, 1);
    assert.equal(merged[0].id, 'sess-101');
    assert.equal(recoveredCount, 1);
    assert.equal(hasNewerIdbData, true);
  });

  it('resolves timestamp conflicts non-destructively (newer record wins)', async () => {
    const key = 'ky_sessions_conflict';
    const olderLocal = makeSession({
      id: 'sess-conflict',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'test',
      subject: 'math',
      seconds: 1800,
    });

    const newerIdb = makeSession({
      id: 'sess-conflict',
      created_at: 1000,
      updated_at: 2000,
      deleted_at: null,
      device_id: 'test',
      subject: 'math',
      seconds: 3600, // Updated study seconds
    });

    const idbStore = (mockDb ? mockDb : new MockIDBDatabase()).transaction(IDB_STORES.SESSIONS, 'readwrite').objectStore(IDB_STORES.SESSIONS);
    idbStore.put(newerIdb);

    const { merged, hasNewerIdbData } = await reconcileCollection<Session>(
      key,
      IDB_STORES.SESSIONS,
      [olderLocal]
    );

    assert.equal(merged.length, 1);
    assert.equal(merged[0].updated_at, 2000);
    assert.equal(merged[0].seconds, 3600);
    assert.equal(hasNewerIdbData, true);
  });

  it('preserves newer LocalStorage record if IndexedDB holds an older snapshot', async () => {
    const key = 'ky_sessions_newer_local';
    const newerLocal = makeSession({
      id: 'sess-local-newer',
      created_at: 1000,
      updated_at: 5000,
      deleted_at: null,
      device_id: 'test',
      subject: 'physics',
      seconds: 5400,
    });

    const olderIdb = makeSession({
      id: 'sess-local-newer',
      created_at: 1000,
      updated_at: 3000,
      deleted_at: null,
      device_id: 'test',
      subject: 'physics',
      seconds: 3600,
    });

    const idbStore = (mockDb ? mockDb : new MockIDBDatabase()).transaction(IDB_STORES.SESSIONS, 'readwrite').objectStore(IDB_STORES.SESSIONS);
    idbStore.put(olderIdb);

    const { merged, hasNewerIdbData } = await reconcileCollection<Session>(
      key,
      IDB_STORES.SESSIONS,
      [newerLocal]
    );

    assert.equal(merged.length, 1);
    assert.equal(merged[0].updated_at, 5000);
    assert.equal(merged[0].seconds, 5400);
    assert.equal(hasNewerIdbData, false);
  });

  it('strictly prevents duplicate records by matching on id', async () => {
    const key = 'ky_exams_dedup';
    const localExam = makeExam({
      id: 'exam-dup',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'test',
      subject: 'chem',
      day: '1403-08-20',
      correct: 20,
      wrong: 5,
      blank: 5,
    });

    const idbStore = (mockDb ? mockDb : new MockIDBDatabase()).transaction(IDB_STORES.EXAMS, 'readwrite').objectStore(IDB_STORES.EXAMS);
    idbStore.put(localExam);

    const { merged } = await reconcileCollection<Exam>(
      key,
      IDB_STORES.EXAMS,
      [localExam]
    );

    assert.equal(merged.length, 1);
  });

  it('enforces account isolation and does not inject foreign user records', async () => {
    const key = 'ky_mistakes_isolated';
    const myEmail = 'user.a@example.com';
    const foreignEmail = 'user.b@example.com';

    const foreignCard: MistakeCard = {
      id: 'card-foreign',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'foreign_device',
      subject: 'bio',
      cause: 'مفهوم',
      question: 'Foreign Question for User B',
      importance: 3,
      box: 1,
      next_review: '1403-08-21',
      history: [],
      user_email: foreignEmail,
    };

    const idbStore = (mockDb ? mockDb : new MockIDBDatabase()).transaction(IDB_STORES.MISTAKES, 'readwrite').objectStore(IDB_STORES.MISTAKES);
    idbStore.put(foreignCard);

    const { merged, recoveredCount } = await reconcileCollection<MistakeCard>(
      key,
      IDB_STORES.MISTAKES,
      [],
      myEmail
    );

    // Foreign card must NOT be injected into User A
    assert.equal(merged.length, 0);
    assert.equal(recoveredCount, 0);
  });

  it('missing or invalid timestamps do not cause newer local data to be overwritten', async () => {
    const key = 'ky_sessions_invalid_ts';
    const validLocal = makeSession({
      id: 'sess-valid-ts',
      created_at: 5000,
      updated_at: 5000,
      deleted_at: null,
      device_id: 'test',
      subject: 'chem',
      seconds: 2400,
    });

    // Candidate has invalid / NaN / undefined timestamps
    const corruptIdbCandidate: any = {
      id: 'sess-valid-ts',
      created_at: null,
      updated_at: NaN,
      deleted_at: null,
      device_id: 'test',
      subject: 'chem',
      seconds: 100, // Should NOT overwrite local valid 2400s
    };

    const idbStore = (mockDb ? mockDb : new MockIDBDatabase()).transaction(IDB_STORES.SESSIONS, 'readwrite').objectStore(IDB_STORES.SESSIONS);
    idbStore.put(corruptIdbCandidate);

    const { merged } = await reconcileCollection<Session>(
      key,
      IDB_STORES.SESSIONS,
      [validLocal]
    );

    assert.equal(merged.length, 1);
    assert.equal(merged[0].seconds, 2400); // Intact!
  });

  it('repeated startup recovery is idempotent (calling twice leaves state unchanged)', async () => {
    const key = 'ky_sessions_idempotent';
    const sample = makeSession({
      id: 'sess-idem',
      created_at: 2000,
      updated_at: 2000,
      deleted_at: null,
      device_id: 'test',
      subject: 'bio',
      seconds: 1200,
    });

    const idbStore = (mockDb ? mockDb : new MockIDBDatabase()).transaction(IDB_STORES.SESSIONS, 'readwrite').objectStore(IDB_STORES.SESSIONS);
    idbStore.put(sample);

    // Run 1: Local is empty, recovers from IDB
    const run1 = await reconcileCollection<Session>(key, IDB_STORES.SESSIONS, []);
    assert.equal(run1.merged.length, 1);
    assert.equal(run1.recoveredCount, 1);

    // Run 2: Feed back run1's result
    const run2 = await reconcileCollection<Session>(key, IDB_STORES.SESSIONS, run1.merged);
    assert.equal(run2.merged.length, 1);
    assert.equal(run2.recoveredCount, 0); // No new additions
    assert.equal(run2.hasNewerIdbData, false); // No mutations
    assert.deepEqual(run1.merged, run2.merged);
  });

  it('handles quota failures explicitly with typed PersistenceResult without crashing', async () => {
    // Simulate quota exceeded on put
    const quotaExceededMockStore: any = {
      put: () => {
        const req: any = {};
        setTimeout(() => {
          req.error = { name: 'QuotaExceededError', code: 22, message: 'The quota has been exceeded.' };
          if (req.onerror) req.onerror({ target: req });
        }, 0);
        return req;
      },
      createIndex: () => {},
    };

    const quotaDb: any = {
      objectStoreNames: { contains: () => true },
      transaction: () => ({
        objectStore: () => quotaExceededMockStore,
      }),
    };

    (global as any).indexedDB = {
      open: () => {
        const req: any = { result: quotaDb };
        setTimeout(() => {
          if (req.onsuccess) req.onsuccess({ target: req });
        }, 0);
        return req;
      },
    };
    _resetDbPromiseForTesting();

    const sample = makeSession({
      id: 'sess-quota-fail',
      created_at: 1000,
      updated_at: 1000,
      deleted_at: null,
      device_id: 'test',
      subject: 'math',
      seconds: 1000,
    });

    const res = await idbPut(IDB_STORES.SESSIONS, sample);
    assert.equal(res.ok, false);
    assert.ok(res.error instanceof PersistenceError);
    assert.equal(res.error?.isQuota, true);
    assert.match(res.error?.message || '', /quota/i);
  });

  it('performs write, close, reopen, and read cycle in isolated environment', async () => {
    _resetDbPromiseForTesting();
    const persistedData = new Map<string, any>();

    // Simulated persistent disk storage backing IDB across close/reopen
    const createPersistentStore = (onComplete?: () => void) => ({
      get: (id: string) => {
        const item = persistedData.get(id);
        const req: any = { result: item };
        setTimeout(() => req.onsuccess && req.onsuccess({ target: req }), 0);
        return req;
      },
      put: (item: any) => {
        persistedData.set(item.id || item.key, item);
        const req: any = {};
        setTimeout(() => {
          req.onsuccess && req.onsuccess({ target: req });
          onComplete?.();
        }, 0);
        return req;
      },
      delete: () => {},
      clear: () => {},
      createIndex: () => {},
    });

    const mockPersistentDb = {
      objectStoreNames: { contains: () => true },
      transaction: () => {
        let tx: any;
        const store = createPersistentStore(() => {
          setTimeout(() => tx?.oncomplete && tx.oncomplete(), 0);
        });
        tx = { objectStore: () => store };
        return tx;
      },
    };

    (global as any).indexedDB = {
      open: () => {
        const req: any = { result: mockPersistentDb };
        setTimeout(() => req.onsuccess && req.onsuccess({ target: req }), 0);
        return req;
      },
    };

    // Phase 1: Write item to isolated DB
    const sessionToSave = makeSession({
      id: 'sess-persistent-cycle',
      created_at: 12345,
      updated_at: 12345,
      deleted_at: null,
      device_id: 'd-test',
      subject: 'physics',
      seconds: 4000,
    });
    const putRes = await idbPut(IDB_STORES.SESSIONS, sessionToSave);
    assert.equal(putRes.ok, true);

    // Phase 2: Close DB connection completely
    _resetDbPromiseForTesting();

    // Phase 3: Reopen fresh connection and read
    const readItem = await idbGet<Session>(IDB_STORES.SESSIONS, 'sess-persistent-cycle');
    assert.ok(readItem);
    assert.equal(readItem.id, 'sess-persistent-cycle');
    assert.equal(readItem.seconds, 4000);
    assert.equal(readItem.subject, 'physics');
  });
});
