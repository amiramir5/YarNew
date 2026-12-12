import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  paginateCloudRows,
  compareCloudRowsAsc,
  compareCloudRowsDesc,
  CloudPageRequest,
} from '../src/lib/cloudSync';
import {
  adoptGuestBackup,
  createLocalSnapshot,
  executeSafeRestore,
  listGuestSnapshots,
  listLocalSnapshots,
  restoreFromLocalSnapshot,
} from '../src/lib/autoBackup';
import { loadSessions, saveSessions } from '../src/lib/storage';
import { setCachedAuthUserId } from '../src/lib/supabase';
import { installLocalStorage, installMockIdb, uninstallMockIdb } from './idbMockHarness';
import { Session } from '../src/types';

/**
 * Fake PostgREST page reader. It applies the same (created_at, id) keyset
 * predicates and ordering as the production query builder.
 */
function makePageReader(dataset: any[], onPage?: (page: number) => void) {
  let served = 0;
  return async ({ direction, cursor, limit }: CloudPageRequest) => {
    served++;
    onPage?.(served);

    let rows = dataset.slice();
    if (direction === 'older' && cursor) {
      rows = rows.filter(
        (r) =>
          r.created_at < cursor.createdAt ||
          (r.created_at === cursor.createdAt && r.id < cursor.id)
      );
      rows.sort(compareCloudRowsDesc);
    } else if (direction === 'initial') {
      rows.sort(compareCloudRowsDesc);
    } else if (direction === 'newer-inclusive' && cursor) {
      rows = rows.filter((r) => r.created_at >= cursor.createdAt).sort(compareCloudRowsAsc);
    } else if (direction === 'newer' && cursor) {
      rows = rows
        .filter(
          (r) =>
            r.created_at > cursor.createdAt ||
            (r.created_at === cursor.createdAt && r.id > cursor.id)
        )
        .sort(compareCloudRowsAsc);
    }

    return { rows: rows.slice(0, limit), error: null };
  };
}

function makeSession(overrides: Partial<Session> = {}): Session {
  return {
    id: 'session-existing',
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

describe('Final data-reliability fixes', () => {
  it('keyset pagination keeps every row when a record is inserted during the scan', async () => {
    const total = 1500;
    const dataset = Array.from({ length: total }, (_, i) => ({
      id: `row-${String(i).padStart(5, '0')}`,
      created_at: 1_000_000 - i,
    }));

    let inserted = false;
    const reader = makePageReader(dataset, (page) => {
      // Simulate another client writing a newer row right after page 1.
      if (!inserted && page === 2) {
        dataset.push({ id: 'row-new-during-sync', created_at: 2_000_000 });
        inserted = true;
      }
    });

    const first = await paginateCloudRows(reader, { pageSize: 200 });
    assert.equal(first.error, null);
    const firstIds = new Set(first.rows.map((r) => r.id));
    assert.equal(firstIds.size, first.rows.length, 'no duplicate ids may be returned');
    assert.equal(firstIds.size, total + 1, 'every row must be fetched in the same cycle');
    assert.ok(firstIds.has('row-new-during-sync'));

    // A following sync still sees the complete dataset.
    const second = await paginateCloudRows(reader, { pageSize: 200 });
    assert.equal(second.error, null);
    const secondIds = new Set(second.rows.map((r) => r.id));
    assert.equal(secondIds.size, total + 1);
    for (const row of dataset) assert.ok(secondIds.has(row.id), `missing ${row.id}`);
  });

  it('adopts only the selected guest backup and other accounts stay isolated', async () => {
    installLocalStorage();
    installMockIdb();

    setCachedAuthUserId(null);
    const guestSnap = await createLocalSnapshot('manual');
    assert.ok(guestSnap, 'guest snapshot must be created');
    const guestId = guestSnap!.id;
    const guestChecksum = guestSnap!.checksum;

    // Sign untouched account in: it sees no snapshots, guest backup listed separately.
    setCachedAuthUserId('auth-user-a');
    assert.equal((await listLocalSnapshots()).length, 0);
    const guestList = await listGuestSnapshots();
    assert.equal(guestList.length, 1);
    assert.equal(guestList[0].id, guestId);

    const adopted = await adoptGuestBackup(guestId);
    assert.equal(adopted.ok, true, adopted.message);
    assert.equal(adopted.snapshot?.ownerId, 'auth-user-a');
    assert.equal(adopted.snapshot?.checksum, guestChecksum, 'backup content must not change');

    assert.equal((await listLocalSnapshots('auth-user-a')).length, 1);
    assert.equal((await listGuestSnapshots()).length, 0);

    // A second account can neither list nor restore the adopted backup.
    setCachedAuthUserId('auth-user-b');
    assert.equal((await listLocalSnapshots()).length, 0);
    assert.equal((await listGuestSnapshots()).length, 0);
    const denied = await restoreFromLocalSnapshot(guestId);
    assert.equal(denied.ok, false);
    assert.match(denied.message, /حساب دیگری/);

    // Signed-out (guest) mode is not allowed to adopt either.
    setCachedAuthUserId(null);
    const rejected = await adoptGuestBackup(guestId);
    assert.equal(rejected.ok, false);
  });

  it('aborts restore when the safety snapshot cannot be persisted', async () => {
    installLocalStorage();
    // No IndexedDB at all: createLocalSnapshot() must fail and block the restore.
    uninstallMockIdb();

    const existing = makeSession({ id: 'session-keep-me' });
    saveSessions([existing]);
    assert.equal(loadSessions().length, 1);

    const restorePayload = {
      app: 'konkoor-yar-2.0',
      version: 2,
      data: {
        sessions: [
          {
            id: 'session-from-backup',
            seconds: 1800,
            subject: 'math',
            day: '1403-08-21',
            created_at: 2000,
            updated_at: 2000,
            deleted_at: null,
            device_id: 'test',
            correct: 1,
            wrong: 0,
            blank: 0,
            note: '',
            type: 'آموزش',
          },
        ],
      },
    };

    const result = await executeSafeRestore(restorePayload, {
      createSafetySnapshot: true,
      pushToCloud: false,
    });

    assert.equal(result.ok, false);
    assert.equal(result.safetySnapshotId, undefined);
    assert.match(result.message, /نسخه پشتیبان ایمنی|بازیابی انجام نشد/);

    const after = loadSessions();
    assert.equal(after.length, 1);
    assert.equal(after[0].id, 'session-keep-me', 'existing data must not be touched');
    assert.ok(!after.some((s) => s.id === 'session-from-backup'));
  });
});
