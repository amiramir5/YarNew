import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  mergeWithLastWriteWins,
  selectLocalRecordsToPush,
  upsertRowWithSchemaFallback,
  resetOptionalColumnCache,
  pushChecklistToCloud,
  pushSettingsToCloud,
  loadOutbox,
  hasPendingCloudWork,
  getSyncStatus,
  reconcileSyncStatus,
  queueForSync,
  saveOutbox,
} from '../src/lib/cloudSync';
import { TABLE_COLUMNS, sanitizePayload } from '../src/lib/payload';
import { installLocalStorage } from './idbMockHarness';
import type { Exam, AppSettings } from '../src/types';

function fakeSupabase(responses: Array<{ error: any; data?: any }>) {
  const attempts: any[] = [];
  const supabase = {
    from(table: string) {
      return {
        upsert(payload: any, opts?: any) {
          attempts.push({ table, payload: { ...payload }, opts });
          const next = responses.shift() || { error: null, data: [{ id: payload.id || payload.user_id }] };
          const result = { error: next.error, data: next.data ?? [{ id: payload.id || payload.user_id }] };
          const thenable: any = Promise.resolve(result);
          thenable.select = () => Promise.resolve(result);
          return thenable;
        },
      };
    },
  };
  return { supabase, attempts };
}

describe('Root-cause sync regressions', () => {
  it('ships sessions.book in the payload whitelist', () => {
    assert.ok(TABLE_COLUMNS.sessions.includes('book'));
    assert.equal(sanitizePayload('sessions', { id: 's1', book: 'دهم' }).book, 'دهم');
  });

  it('retries a row without an optional column missing on the live server and remembers it', async () => {
    resetOptionalColumnCache();
    const { supabase, attempts } = fakeSupabase([
      { error: { code: '42703', message: 'column sessions.book does not exist' } },
      { error: null, data: [{ id: 's1' }] },
    ]);
    const result = await upsertRowWithSchemaFallback(
      supabase,
      'sessions',
      'id',
      { id: 's1', user_id: 'u1', subject: 'bio', book: 'دهم', updated_at: 10 },
      ['book']
    );
    assert.equal(result.error, null);
    assert.deepEqual(result.omitted, ['book']);
    assert.equal(attempts.length, 2);
    assert.equal(attempts[0].payload.book, 'دهم');
    assert.equal('book' in attempts[1].payload, false);
    assert.equal(attempts[1].payload.subject, 'bio');
    assert.equal(attempts[1].opts.onConflict, 'id');
  });

  it('retries an exam without sheet when production lacks exams.sheet', async () => {
    resetOptionalColumnCache();
    const { supabase, attempts } = fakeSupabase([
      { error: { code: '42703', message: 'column exams.sheet does not exist' } },
      { error: null, data: [{ id: 'e1' }] },
    ]);
    const result = await upsertRowWithSchemaFallback(
      supabase,
      'exams',
      'id',
      { id: 'e1', user_id: 'u1', subject: 'math', sheet: { answers: ['1'] }, updated_at: 10 },
      ['sheet']
    );
    assert.equal(result.error, null);
    assert.deepEqual(result.omitted, ['sheet']);
    assert.equal(attempts.length, 2);
    assert.equal('sheet' in attempts[1].payload, false);
    assert.equal(attempts[1].payload.subject, 'math');
  });

  it('keeps local sheet/book when cloud has an equal-timestamp row missing those fields', () => {
    const local: any[] = [{
      id: 'e1', created_at: 100, updated_at: 200, deleted_at: null, device_id: 'a',
      day: '2026-12-17', subject: 'bio', correct: 1, wrong: 0, blank: 0, duration: 10,
      percent: 100, note: '', sheet: { answers: ['1'], key: 'k', milliseconds: [10] },
    }];
    const remote: any[] = [{
      id: 'e1', created_at: 100, updated_at: 200, deleted_at: null, device_id: 'b',
      day: '2026-12-17', subject: 'bio', correct: 1, wrong: 0, blank: 0, duration: 10,
      percent: 100, note: '',
    }];
    const merged = mergeWithLastWriteWins(local, remote) as Exam[];
    assert.deepEqual(merged[0].sheet, local[0].sheet);
    assert.equal(selectLocalRecordsToPush(local, remote).length, 1);
  });

  it('selects local-only, locally newer, and tombstoned rows for push-back but not remote winners', () => {
    const row = (id: string, updated_at: number, extra: any = {}) => ({
      id, created_at: 100, updated_at, deleted_at: null, ...extra,
    });
    const local = [row('local-only', 500), row('local-newer', 400), row('remote-newer', 100), row('deleted-local', 300, { deleted_at: 300 })];
    const remote = [row('local-newer', 200), row('remote-newer', 900), row('remote-only', 600)];
    const ids = selectLocalRecordsToPush(local, remote).map((item) => item.id).sort();
    assert.deepEqual(ids, ['deleted-local', 'local-newer', 'local-only']);
  });

  it('preserves checklist timestamp and separates settings payload (without API keys) when queued offline', async () => {
    installLocalStorage();
    localStorage.setItem('ky_couple_my_email_v4', 'a@example.com');
    await pushChecklistToCloud('2026-12-17', { 'x|study': true }, { updatedAt: 123456 });
    const settings = {
      theme: 'dark', ai: { provider: 'gemini', geminiKey: 'secret', openrouterKey: 'secret2', groqKey: '', customKey: '' },
    } as unknown as AppSettings;
    await pushSettingsToCloud(settings, { updatedAt: 222222 });

    const outbox = loadOutbox('a@example.com');
    const chk = outbox.find((item) => item.type === 'checklist');
    const cfg = outbox.find((item) => item.type === 'settings');
    assert.equal(chk?.payload.updatedAt, 123456);
    assert.equal(cfg?.payload.updatedAt, 222222);
    assert.ok(cfg?.payload.settings);
    assert.equal(JSON.stringify(cfg?.payload).includes('secret'), false);
    assert.equal(hasPendingCloudWork('a@example.com'), true);
    assert.equal(hasPendingCloudWork('b@example.com'), false);
    assert.equal(getSyncStatus(), 'pending');
  });

  it('wires automatic visible polling, visible/focus force pulls, login ordering, and visible sync status', () => {
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    const header = fs.readFileSync('src/components/Header.tsx', 'utf8');
    const cloud = fs.readFileSync('src/lib/cloudSync.ts', 'utf8');

    assert.match(app, /CLOUD_PULL_INTERVAL_MS/);
    assert.match(app, /window\.setInterval\(/);
    assert.match(app, /document\.visibilityState === 'visible'\) maybePull\(true\)/);
    assert.match(app, /addEventListener\('focus', handleFocus\)/);
    assert.match(app, /await syncAllLocalDataToCloud\(uid\);[\s\S]{0,400}await flushOutboxQueue\(\);/);
    assert.ok(app.indexOf('await flushOutboxQueue()') < app.indexOf('window.location.reload();', app.indexOf('onLoginSuccess')));
    assert.match(header, /subscribeToSyncStatus/);
    assert.match(header, /role="status"/);
    assert.match(cloud, /\.from\('app_backups'\)\.upsert\(payload, \{ onConflict: 'user_id' \}\)/);
    assert.match(cloud, /upsertRowWithSchemaFallback\(supabase, 'exams', 'id', payload, \['sheet'\]\)/);
    assert.match(cloud, /upsertRowWithSchemaFallback\(supabase, 'sessions', 'id', payload, \['book'\]\)/);
  });

  it('clears a transient sync error after a successful pull and retries queued work while online', () => {
    installLocalStorage();
    localStorage.setItem('ky_couple_my_email_v4', 'reconcile@example.com');
    queueForSync('note', { id: 'n1', updated_at: 1 }, 'reconcile@example.com');
    reconcileSyncStatus('reconcile@example.com');
    assert.equal(getSyncStatus(), 'pending');
    saveOutbox([], 'reconcile@example.com');
    reconcileSyncStatus('reconcile@example.com');
    assert.equal(getSyncStatus(), 'synced');

    const cloud = fs.readFileSync('src/lib/cloudSync.ts', 'utf8');
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    const fetchData = cloud.slice(cloud.indexOf('export async function fetchCloudData'));
    assert.match(fetchData, /if \(hadFetchError\) \{\s*setSyncStatus\('error'\);\s*\} else \{\s*reconcileSyncStatus\(targetEmail\);/);
    const fetchSettings = cloud.slice(cloud.indexOf('export async function fetchCloudSettingsWithMeta'));
    assert.match(fetchSettings, /if \(!data\?\.settings\) return null;/);
    assert.ok(fetchSettings.indexOf('reconcileSyncStatus();') < fetchSettings.indexOf('if (!data?.settings) return null;'));
    assert.match(app, /loadOutbox\(email\)\.length > 0[\s\S]{0,120}flushOutboxQueue\(\)/);
  });

  it('adds a forward-only migration repairing production schema drift', () => {
    const sql = fs.readFileSync('supabase/migrations/20261217_sync_schema_repair.sql', 'utf8');
    assert.match(sql, /ALTER TABLE public\.sessions ADD COLUMN IF NOT EXISTS book text/);
    assert.match(sql, /ALTER TABLE public\.exams ADD COLUMN IF NOT EXISTS sheet jsonb/);
    assert.match(sql, /CREATE TABLE IF NOT EXISTS public\.app_backup_versions/);
    assert.match(sql, /ENABLE ROW LEVEL SECURITY/);
    assert.doesNotMatch(sql, /DROP TABLE|TRUNCATE|DELETE FROM public\.(sessions|exams)/i);
  });
});
