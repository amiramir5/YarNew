import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import {
  BACKUP_SCHEMA_VERSION,
  computeDataChecksum,
  computeLegacyDataChecksum,
  verifyBackupChecksum,
  countBackupRecords,
  isBackupEmpty,
} from '../src/lib/backupIntegrity';

const root = process.cwd();

describe('Cloud backup versioning integrity', () => {
  test('checksum is deterministic and detects payload tampering', () => {
    const payload = {
      version: 2,
      exported_at: '2026-12-14T00:00:00.000Z',
      data: { sessions: [{ id: 's1', seconds: 120 }] },
    };
    const first = computeDataChecksum(payload);
    const reordered = computeDataChecksum({
      data: { sessions: [{ seconds: 120, id: 's1' }] },
      exported_at: '2026-12-14T00:00:00.000Z',
      version: 2,
    });
    assert.equal(first, reordered);
    assert.notEqual(
      first,
      computeDataChecksum({ ...payload, data: { sessions: [{ id: 's1', seconds: 121 }] } })
    );
    assert.ok(BACKUP_SCHEMA_VERSION >= 2);
  });

  test('legacy raw-order checksums from older local snapshots remain verifiable', () => {
    const payload = {
      data: { sessions: [{ id: 's1', seconds: 120 }] },
      version: 2,
    };
    const raw = JSON.stringify(payload);
    const legacy = computeLegacyDataChecksum(raw);
    assert.equal(verifyBackupChecksum(payload, legacy), true);
    assert.equal(verifyBackupChecksum(payload, computeDataChecksum(raw)), true);
    assert.equal(
      verifyBackupChecksum({ ...payload, version: 3 }, legacy),
      false
    );
  });

  test('record counts cover all backed-up collections and detect empty snapshots', () => {
    const full = {
      data: {
        sessions: [{ id: 's' }],
        exams: [{ id: 'e' }],
        mistakes: [{ id: 'm' }],
        plans: [{ id: 'p' }],
        notes: [{ id: 'n' }],
        progress: [{ id: 'g' }],
        checklist: { a: true, b: false },
        resources: [{ id: 'r' }],
      },
    };
    const counts = countBackupRecords(full);
    assert.deepEqual(counts, {
      sessions: 1,
      exams: 1,
      mistakes: 1,
      plans: 1,
      notes: 1,
      progress: 1,
      checklist: 2,
      resources: 1,
    });
    assert.equal(isBackupEmpty(full), false);
    assert.equal(isBackupEmpty({ data: { sessions: [], checklist: {}, resources: [] } }), true);
    assert.equal(isBackupEmpty(null), true);
  });

  test('versioning migration is forward-only, owner-scoped and keeps legacy table', () => {
    const sql = fs.readFileSync(
      path.join(root, 'supabase', 'migrations', '20261214_app_backup_versions.sql'),
      'utf8'
    );
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.app_backup_versions/i);
    assert.match(sql, /checksum text NOT NULL/i);
    assert.match(sql, /record_counts jsonb/i);
    assert.match(sql, /ENABLE ROW LEVEL SECURITY/i);
    assert.match(sql, /user_id = auth\.uid\(\)/i);
    assert.match(sql, /CREATE OR REPLACE FUNCTION public\.prune_app_backup_versions/i);
    assert.match(sql, /SECURITY INVOKER/i);
    assert.ok(!/DROP TABLE/i.test(sql));
    assert.ok(!/ALTER TABLE public\.app_backups/i.test(sql));
  });
});
