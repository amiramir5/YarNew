import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeDataChecksum,
  validateBackupPayload,
  executeSafeRestore,
  createLocalSnapshot,
} from '../src/lib/autoBackup';
import { runNightlyAutoBackup, saveSessions } from '../src/lib/storage';
import { installLocalStorage, installMockIdb } from './idbMockHarness';

describe('Multi-Layer Auto-Backup & Safe Restore Engine (Section 5)', () => {
  it('computes deterministic validation checksums for payloads', () => {
    const payload = JSON.stringify({ data: { sessions: [{ id: '1', seconds: 3600 }] } });
    const chk1 = computeDataChecksum(payload);
    const chk2 = computeDataChecksum(payload);
    assert.equal(chk1, chk2);
    assert.ok(chk1.startsWith('chk-'));
  });

  it('validates good backup payloads accurately', () => {
    const validJson = {
      app: 'konkoor-yar-2.0',
      version: 2,
      data: {
        sessions: [{ id: 's1', seconds: 1200 }],
        mistakes: [{ id: 'm1', question: 'test' }],
        exams: [],
        plans: [],
      },
    };
    const res = validateBackupPayload(validJson);
    assert.equal(res.valid, true);
    assert.equal(res.recordCount.sessions, 1);
    assert.equal(res.recordCount.mistakes, 1);
  });

  it('rejects corrupt or empty backup payloads safely', () => {
    const badJson = '{ invalid: json ';
    const res = validateBackupPayload(badJson);
    assert.equal(res.valid, false);
    assert.ok(res.errors.length > 0);

    const emptyData = { app: 'konkoor-yar-2.0', data: {} };
    const resEmpty = validateBackupPayload(emptyData);
    assert.equal(resEmpty.valid, false);
  });

  it('safe restore aborts on corrupt data without touching state', async () => {
    const corruptPayload = { random: 'garbage' };
    const res = await executeSafeRestore(corruptPayload, { createSafetySnapshot: false });
    assert.equal(res.ok, false);
    assert.match(res.message, /اعتبارسنجی/);
  });

  it('generates pre-restore safety snapshot metadata before executing restore', async () => {
    // The safety snapshot is now a hard precondition, so the test needs a
    // working IndexedDB (the previous version only needed localStorage).
    installLocalStorage();
    installMockIdb();

    const validJson = {
      app: 'konkoor-yar-2.0',
      version: 2,
      data: {
        sessions: [{ id: 's-restore-test', seconds: 1800, subject: 'bio' }],
        mistakes: [],
        exams: [],
        plans: [],
      },
    };

    const res = await executeSafeRestore(validJson, { createSafetySnapshot: true, pushToCloud: false });
    assert.equal(res.ok, true, res.message);
    assert.ok(res.safetySnapshotId, 'a persisted safety snapshot id must be returned');
    assert.match(res.message, /بازیابی با موفقیت انجام شد/);
  });

  it('enforces at most one nightly backup per calendar day and prevents duplicate runs', () => {
    // Mock localStorage for test environment
    const storageMap = new Map<string, string>();
    (global as any).window = {};
    (global as any).localStorage = {
      getItem: (k: string) => storageMap.get(k) ?? null,
      setItem: (k: string, v: string) => storageMap.set(k, String(v)),
      removeItem: (k: string) => storageMap.delete(k),
    };

    saveSessions([
      {
        id: 'sess-test-1',
        seconds: 1200,
        subject: 'bio',
        created_at: 100,
        updated_at: 100,
        deleted_at: null,
        device_id: 'dev',
        correct: 10,
        wrong: 2,
        blank: 0,
        note: '',
        day: '1403-08-20',
        type: 'آموزش',
      },
    ]);

    // Run 1: First backup of the day
    const run1 = runNightlyAutoBackup('test.user@example.com');
    assert.ok(run1);
    assert.ok(run1.day);

    // Run 2: Immediately re-running or reopening the app on the same day must return null
    const run2 = runNightlyAutoBackup('test.user@example.com');
    assert.equal(run2, null, 'Subsequent run on same day must be prevented and return null');
  });
});
