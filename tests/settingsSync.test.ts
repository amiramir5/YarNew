import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import { writePreferences, unpackSettings } from '../src/lib/settingsSync';
import { getDefaultSettings } from '../src/lib/storage';
import { createStudyPath, mergeStudyPaths } from '../src/lib/studyPaths';
import { mergeMoodRecords, type MoodRecord } from '../src/lib/mood';

const id = { user_id: 'user', user_email: null, device_id: 'phone', pair_code: null };
const a = createStudyPath({ id: 'a', subject: 'bio', name: 'پایه', lastPosition: 'فصل ۲' }, 10);
const b = createStudyPath({ id: 'b', subject: 'bio', name: 'دوازدهم' }, 20);
const morning: MoodRecord = { day: '2026-12-28', slot: 'morning', mood: 'good', at: 1 };
const noon: MoodRecord = { ...morning, slot: 'noon', mood: 'okay', at: 2 };
const defaults = getDefaultSettings();

it('keeps real answers over skips; resolves edits per day and slot', () => {
  const stale = [null, { ...morning, mood: null, at: 90 }, { ...morning, slot: 'bad' }];
  const edit = { ...morning, mood: 'tired', at: 3 };
  assert.deepEqual(mergeMoodRecords([morning, noon], stale, [edit]), [noon, edit]);
  assert.deepEqual(mergeMoodRecords(stale, [morning]), [morning]);
});

it('keeps a position even if another device renamed or archived the same path later', () => {
  const newer = { ...a, lastPosition: 'تست ۸۰', lastUpdatedAt: 20, updatedAt: 20 };
  const archived = { ...a, updatedAt: 30, archivedAt: 30 };
  assert.deepEqual(mergeStudyPaths([newer], [archived]), mergeStudyPaths([archived], [newer]));
  assert.deepEqual(mergeStudyPaths([newer], [archived]), [{ ...newer, updatedAt: 30, archivedAt: 30 }]);
});

it('merges two devices on insert, stale offline replay and a concurrent update through the Supabase client', async () => {
  let row: any = null;
  let conflict = false;
  let writes = 0;
  const db = createClient('https://test.invalid', 'test', { auth: { persistSession: false }, global: {
    fetch: async (url, init) => {
      const params = new URL(String(url)).searchParams;
      if (init?.method === 'GET') return Response.json(row ? [row] : []);
      if (init?.method === 'PATCH') {
        if (conflict) {
          row.settings.moodRecords.push(noon);
          row.updated_at++;
          conflict = false;
        }
        if (params.get('user_id') !== 'eq.user' || params.get('updated_at') !== `eq.${row.updated_at}`) return Response.json([]);
      }
      writes++;
      row = JSON.parse(String(init?.body));
      return Response.json([{ user_id: 'user' }]);
    },
  }});
  const phone = { ...defaults, studyPaths: [a], moodRecords: [morning], ai: { ...defaults.ai, customKey: 'private' } };
  const desktop = { ...defaults, studyPaths: [b], theme: 'dark' as const };
  assert.equal(await writePreferences(db, () => true, id, phone, 10), true);
  assert.ok(!JSON.stringify(row).includes('private'));
  conflict = true;
  assert.equal(await writePreferences(db, () => true, id, desktop, 20), true);
  assert.equal(await writePreferences(db, () => true, id, phone, 10), true);
  assert.equal(writes, 2);
  const merged = unpackSettings(row);
  assert.deepEqual(merged.moods, [morning, noon]);
  assert.deepEqual(merged.settings.studyPaths, [b, a]);
  assert.equal(merged.settings.theme, 'dark');
  assert.equal(merged.updatedAt, 20);
  assert.equal(await writePreferences(db, () => false, id, phone, 30), false);
  assert.equal(writes, 2);
  const timer = {id:'part',at:31,state:{session_id:'part',status:'running' as const,subject:'bio',day:'2026-12-28',started_at:30,accumulated_ms:0}};
  await writePreferences(db, () => true, id, {...phone,timerChanges:[timer]}, 10);
  await writePreferences(db, () => true, id, desktop, 33);
  assert.equal(unpackSettings(row).timers[0].state?.started_at,30);
  assert.ok(!('timerChanges' in unpackSettings(row).settings));
  await writePreferences(db, () => true, id, {...desktop,timerChanges:[{...timer,at:34,state:null}]},33);
  await writePreferences(db, () => true, id, {...phone,timerChanges:[timer]}, 10);
  assert.equal(unpackSettings(row).timers[0].state,null);
  assert.equal(unpackSettings(row).updatedAt,33);
});

it('reads old settings rows without sync metadata', () => {
  const legacy = unpackSettings({settings: defaults, updated_at: 100});
  assert.deepEqual(legacy.moods, []);
  assert.equal(legacy.updatedAt, 100);
});
