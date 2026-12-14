import assert from 'node:assert/strict';
import { test, describe } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { validateBackupPayload } from '../src/lib/autoBackup';

const root = process.cwd();

function read(rel: string): string {
  return fs.readFileSync(path.join(root, rel), 'utf8');
}

describe('Disaster-recovery hardening', () => {
  test('lockdown migration has no dangling table and no recursive pair RLS', () => {
    const sql = read('supabase/migrations/20261022_lockdown.sql');

    // The table was never created by any migration and is unused by the web app.
    assert.ok(!/ALTER\s+TABLE\s+(?:public\.)?pair_join_attempts/i.test(sql));
    assert.ok(!/CREATE\s+POLICY[^;]*ON\s+(?:public\.)?pair_join_attempts/i.test(sql));

    // The helper must be hardened and not recurse into pair_members RLS.
    assert.match(sql, /target_pair\s+IS\s+NULL/i);
    assert.match(sql, /SECURITY\s+DEFINER/i);
    assert.match(sql, /search_path\s*=\s*public,\s*pg_temp/i);

    const memberPolicy = sql.match(
      /CREATE\s+POLICY\s+"Pair member select"[\s\S]*?;/i
    )?.[0];
    assert.ok(memberPolicy, 'Pair member select policy is missing');
    assert.match(memberPolicy!, /is_pair_member/i);
    assert.ok(!/FROM\s+public\.pair_members/i.test(memberPolicy!));

    const pairPolicy = sql.match(/CREATE\s+POLICY\s+"Pair select"[\s\S]*?;/i)?.[0];
    assert.ok(pairPolicy, 'Pair select policy is missing');
    assert.match(pairPolicy!, /is_pair_member/i);
    assert.ok(!/FROM\s+public\.pair_members/i.test(pairPolicy!));
  });

  test('backup validation accepts notes-only and progress-only payloads', () => {
    const notesOnly = JSON.stringify({
      data: { notes: [{ id: 'n1', text: 'یادداشت' }] },
    });
    assert.equal(validateBackupPayload(notesOnly).valid, true);

    const progressOnly = JSON.stringify({
      data: { progress: [{ id: 'p1', percent: 80 }] },
    });
    assert.equal(validateBackupPayload(progressOnly).valid, true);

    // A shape that is not a supported backup still has to be rejected.
    const broken = JSON.stringify({ data: { notes: 'not-an-array' } });
    assert.equal(validateBackupPayload(broken).valid, false);

    const empty = JSON.stringify({ data: {} });
    assert.equal(validateBackupPayload(empty).valid, false);
  });

  test('backup owner is the auth UID and guests have their own namespace', async () => {
    const memory = new Map<string, string>();
    const localStorageStub = {
      getItem: (key: string) => (memory.has(key) ? memory.get(key)! : null),
      setItem: (key: string, value: string) => void memory.set(key, value),
      removeItem: (key: string) => void memory.delete(key),
      clear: () => memory.clear(),
      key: (index: number) => Array.from(memory.keys())[index] ?? null,
      get length() {
        return memory.size;
      },
    };
    (globalThis as any).localStorage = localStorageStub;
    (globalThis as any).window = { localStorage: localStorageStub };

    const { getBackupOwnerId, GUEST_BACKUP_OWNER } = await import(
      '../src/lib/autoBackup'
    );
    const { setCachedAuthUserId } = await import('../src/lib/supabase');

    setCachedAuthUserId(null);
    assert.equal(getBackupOwnerId(), GUEST_BACKUP_OWNER);

    setCachedAuthUserId('user-a');
    assert.equal(getBackupOwnerId(), 'user-a');

    setCachedAuthUserId('user-b');
    assert.equal(getBackupOwnerId(), 'user-b');
    assert.notEqual(getBackupOwnerId(), 'user-a');
  });

  test('service worker discovers Vite bundles from index.html instead of hardcoding', () => {
    const source = read('public/sw.js');
    const match = source.match(/function collectAssetUrls\([\s\S]*?\n}/);
    assert.ok(match, 'collectAssetUrls is missing from sw.js');

    // eslint-disable-next-line no-new-func
    const collect = new Function(
      `${match![0]}; return collectAssetUrls;`
    )() as (html: string, base: string) => string[];

    const html = `<!doctype html><html><head>
      <link rel="stylesheet" href="/YarNew/assets/index-abc123.css">
      <link rel="modulepreload" href="/YarNew/assets/vendor-xyz.js">
      </head><body><script type="module" src="/YarNew/assets/index-def456.js"></script></body></html>`;
    const urls = collect(html, 'https://example.github.io/YarNew/');

    assert.equal(urls.length, 3);
    assert.ok(urls.some((u) => u.endsWith('/assets/index-def456.js')));
    assert.ok(urls.some((u) => u.endsWith('/assets/index-abc123.css')));

    // No generated hash may be baked into the worker.
    assert.ok(!/assets\/index-[A-Za-z0-9_-]{6,}\.(?:js|css)/.test(source));
  });

  test('schema validator covers every migration and never claims full SQL review', () => {
    const output = execFileSync('node', ['scripts/validate-payload-columns.mjs'], {
      cwd: root,
      encoding: 'utf8',
    });
    const migrationCount = fs
      .readdirSync(path.join(root, 'supabase', 'migrations'))
      .filter((file) => file.endsWith('.sql')).length;
    assert.ok(migrationCount >= 6);
    assert.match(output, new RegExp(`migrations:\\s*${migrationCount}`));
    assert.match(output, /Scope note:/);
    assert.ok(!output.includes('100% Match'));
  });
});
