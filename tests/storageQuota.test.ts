import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {loadSettings,localStorageBytes,STORAGE_KEYS} from '../src/lib/storage';
import { setStored, pruneAutoBackupStorage, olderNightlyCopies, removeOlderNightlyCopies, getUserScopedKey } from '../src/lib/storage';

const primaryKey = 'ky_sessions_v2';

let store: Record<string, string> = {};
let charLimit = Infinity;

function quotaError(): Error {
  const err = new Error('quota exceeded');
  err.name = 'QuotaExceededError';
  return err;
}

const fakeStorage = {
  get length() {
    return Object.keys(store).length;
  },
  key(index: number) {
    return Object.keys(store)[index] ?? null;
  },
  getItem(key: string) {
    return store[key] ?? null;
  },
  setItem(key: string, value: string) {
    const otherSize = Object.entries(store).reduce(
      (sum, [k, v]) => (k === key ? sum : sum + v.length),
      0
    );
    if (otherSize + value.length > charLimit) throw quotaError();
    store[key] = String(value);
  },
  removeItem(key: string) {
    delete store[key];
  },
  clear() {
    store = {};
  },
};

(globalThis as any).window = {};
(globalThis as any).localStorage = fakeStorage;

describe('Quota-safe persistence', () => {
  beforeEach(() => {
    store = {};
    charLimit = Infinity;
  });

  it('keeps guest ID across reads without creating settings or replacing an existing ID',()=>{
    const first=loadSettings().deviceId;
    assert.ok(first);
    assert.equal(loadSettings().deviceId,first);
    const key=getUserScopedKey(STORAGE_KEYS.SETTINGS);
    assert.equal(store[key],undefined);
    store[key]=JSON.stringify({deviceId:'previous-id'});
    assert.equal(loadSettings().deviceId,'previous-id');
  });

  it('counts keys and values including snapshots and queues in UTF-16 bytes',()=>{
    store={backup:'۱۲۳',queue:'ab'};
    assert.equal(localStorageBytes(),32);
  });

  it('evicts disposable backup slots before a primary write is lost', () => {
    // Two 20k snapshots put the origin at its limit. Saving a session must
    // remove at least one snapshot and succeed instead of silently losing data.
    store['ky_auto_backup_v1__0__imgstrip'] = 'a'.repeat(20_000);
    store['ky_auto_backup_v1__1__imgstrip'] = 'b'.repeat(20_000);
    charLimit = 40_050;

    const payload = [{ id: 's1', seconds: 3600, day: '2026-10-12', note: 'x'.repeat(500) }];
    const result = setStored(primaryKey, payload);

    assert.equal(result.ok, true);
    assert.ok(store[primaryKey]);
    const remainingBackups = Object.keys(store).filter((k) =>
      k.startsWith('ky_auto_backup_v1__')
    );
    assert.equal(remainingBackups.length, 1);
  });

  it('prunes the oldest snapshot until the total backup budget fits', () => {
    store['ky_auto_backup_v1__0__imgstrip'] = JSON.stringify({
      exported_at: '2026-10-01T00:00:00.000Z',
      data: 'a'.repeat(399_960),
    });
    store['ky_auto_backup_v1__1__imgstrip'] = JSON.stringify({
      exported_at: '2026-10-02T00:00:00.000Z',
      data: 'b'.repeat(399_960),
    });

    const removed = pruneAutoBackupStorage(450_000);

    assert.equal(removed, 1);
    assert.equal(store['ky_auto_backup_v1__0__imgstrip'], undefined);
    assert.ok(store['ky_auto_backup_v1__1__imgstrip']);
  });

  it('reports a real primary failure instead of claiming success', () => {
    charLimit = 10;
    const result = setStored(primaryKey, { data: 'x'.repeat(500) });

    assert.equal(result.ok, false);
    assert.equal(result.error?.isQuota, true);
    assert.equal(store[primaryKey], undefined);
  });

  it('manual cleanup is scoped, preserves the newest copy and ignores changes since preview',()=>{
    const owner='learner@example.org';
    store.ky_couple_my_email_v4=owner;
    const key=(n:number,account=owner)=>getUserScopedKey(`ky_auto_backup_v1__${n}__imgstrip`,account);
    const copy=(day:number)=>JSON.stringify({app:'konkoor-yar-2.0',version:2,exported_at:`2026-12-0${day}T12:00:00Z`,data:{sessions:[]}});
    const other=key(1,'other@example.org');
    store[other]=copy(1);
    store[primaryKey]='study';
    store.ky_sync_outbox_v2='queued';
    store[key(1)]=copy(1);store[key(2)]=copy(2);store[key(3)]=copy(3);
    const preview=olderNightlyCopies(owner);
    assert.equal(preview.length,2);
    store.ky_couple_my_email_v4='other@example.org';
    assert.equal(removeOlderNightlyCopies(owner,preview),0);
    store.ky_couple_my_email_v4=owner;
    store[key(2)]=copy(4);
    assert.equal(removeOlderNightlyCopies(owner,preview),1);
    assert.equal(store[key(1)],undefined);
    assert.equal(store[key(2)],copy(4));assert.equal(store[key(3)],copy(3));
    assert.equal(store[other],copy(1));assert.equal(store[primaryKey],'study');assert.equal(store.ky_sync_outbox_v2,'queued');
  });

  it('does not leave a partial snapshot when a backup write fails', () => {
    charLimit = 10;
    const key = 'ky_auto_backup_v1__2__imgstrip';
    const result = setStored(key, { data: 'x'.repeat(500) });

    assert.equal(result.ok, false);
    assert.equal(store[key], undefined);
  });
});
