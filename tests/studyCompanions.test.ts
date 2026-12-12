import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Session } from '../src/types';
import { DENTAL_STAGES, DENTAL_SPRITE_IDS, companionProgress, companionStageAt, companionAchievement } from '../src/lib/studyCompanions';
import { addDays, studyDayKey } from '../src/lib/jalali';
import { timerDisplaySeconds } from '../src/lib/timerDisplay';
import { PixelClock } from '../src/components/companions/PixelClock';
import { buildBackupPayload, importAllDataJson, loadSettings, saveSettings } from '../src/lib/storage';
import { sanitizePayload } from '../src/lib/payload';
import { installLocalStorage, installMockIdb } from './idbMockHarness';

const day = '2026-12-13';
function session(seconds: number, overrides: Partial<Session> = {}): Session {
  return { id: 'saved-session', created_at: 1, updated_at: 1, deleted_at: null,
    device_id: 'test', subject: 'bio', day, seconds, correct: 0, wrong: 0,
    blank: 0, note: '', type: 'آموزش', ...overrides };
}

test('live daily appearances stay independent of the permanent seven-day achievement', () => {
  assert.equal(companionProgress([], day).current.id, 'start');
  for (const stage of DENTAL_STAGES) {
    const before = companionProgress([session(stage.seconds - 1)], day);
    if (stage.seconds > 0) assert.ok(before.current.seconds < stage.seconds, stage.id);
    const at = companionProgress([session(stage.seconds)], day);
    assert.equal(at.current?.seconds, stage.seconds, stage.id);
    assert.ok(at.remaining >= 0 && at.percent >= 0 && at.percent <= 100);
  }
  const total = companionProgress([
    session(60), session(1800, { updated_at: 2 }), // same id, newer row only
    session(1200, { id: 'deleted' }), session(1200, { id: 'deleted', updated_at: 2, deleted_at: 2 }),
    session(1000, { id: 'yesterday', day: '2026-12-12' }),
    session(1000, { id: 'future', day: '2026-12-14' }),
    session(1000, { id: 'bad-day', day: 'invalid' }),
    session(-60, { id: 'negative' }), session(NaN, { id: 'nan' }),
    session(Infinity, { id: 'infinite' }),
    session(1740, { id: 'localized-day', day: '۲۰۲۶/۱۲/۱۳' }),
  ], day);
  assert.equal(total.seconds, 3540);
  assert.equal(total.current?.id, 'start');
  assert.equal(total.next?.id, 'light');
  assert.equal(total.remaining, 60);
  assert.equal(companionStageAt(total.seconds + 12 * 3600).id, 'surgery');
  assert.equal(companionAchievement([session(12 * 3600)], day).earnedOn, null);
  assert.equal(companionStageAt(7 * 3600).id, 'focused');
  assert.equal(DENTAL_STAGES.length, 10, 'portrait is not a time milestone');
  assert.equal(timerDisplaySeconds(65, 'stopwatch', 25), 65);
  assert.equal(timerDisplaySeconds(65, 'pomodoro', 25), 1435);
  assert.equal(timerDisplaySeconds(1600, 'custom', 25), 0);
  const clock = renderToStaticMarkup(createElement(PixelClock, { seconds: 3661 }));
  assert.match(clock, /aria-label="تایمر مطالعه ۰۱:۰۱:۰۱"/u);
  assert.match(clock, /<rect /, 'Persian clock digits render as visible pixel glyphs');
  const week = Array.from({ length: 7 }, (_, i) => session(4 * 3600, {
    id: `day-${i}`, day: addDays(day, i - 6),
  }));
  assert.equal(companionAchievement(week.slice(0, 6), day).earnedOn, null);
  assert.equal(companionAchievement([...week.slice(0, 6), { ...week[6], seconds: 4 * 3600 - 1 }], day).earnedOn, null);
  assert.equal(companionAchievement(week, day).earnedOn, day);
  assert.equal(companionAchievement(week, day).streak, 7);
  assert.equal(companionAchievement(week.filter((_, i) => i !== 3), day).earnedOn, null);
  assert.equal(companionAchievement([...week, { ...week[3], updated_at: 3, deleted_at: 3 }], day).earnedOn, null);
  assert.equal(companionAchievement(week, addDays(day, 10)).earnedOn, day, 'historical earned week survives a break');
  assert.equal(companionAchievement([], addDays(day, 10), day).earnedOn, day, 'persisted award survives edits and resets');
  assert.equal(studyDayKey(new Date(2026, 11, 14, 4, 59)), day);
  assert.equal(studyDayKey(new Date(2026, 11, 14, 5)), '2026-12-14');
});

test('collection and earned achievement survive settings, backup restore and the cloud JSON payload', async () => {
  installLocalStorage();
  installMockIdb();
  saveSettings({ ...loadSettings(), studyCompanionCollection: 'girl', studyCompanionAchievements: { steadyWeekEarnedOn: day } });
  assert.equal(loadSettings().studyCompanionCollection, 'girl');
  const backup = buildBackupPayload()!;
  assert.equal(backup.data.settings.studyCompanionCollection, 'girl');
  const cloudRow = sanitizePayload('user_settings', { user_id: 'test-user', settings: backup.data.settings });
  assert.equal(JSON.parse(JSON.stringify(cloudRow)).settings.studyCompanionCollection, 'girl');
  assert.equal(JSON.parse(JSON.stringify(cloudRow)).settings.studyCompanionAchievements.steadyWeekEarnedOn, day);
  saveSettings({ ...loadSettings(), studyCompanionCollection: 'boy', studyCompanionAchievements: {} });
  const restored = await importAllDataJson(JSON.stringify(backup));
  assert.equal(restored.ok, true, restored.errors.join('; '));
  assert.equal(loadSettings().studyCompanionCollection, 'girl');
  assert.equal(loadSettings().studyCompanionAchievements?.steadyWeekEarnedOn, day);
});

test('all 22 original PNG crops precache under /YarNew/ and load with the network offline', async () => {
  const metadata = JSON.parse(readFileSync('src/data/dentalSprites.json', 'utf8'));
  const manifest: string[] = JSON.parse(readFileSync('public/companions/dental/precache.json', 'utf8'));
  assert.equal(new Set(manifest).size, 22);
  for (const collection of Object.values(metadata) as any[]) {
    const source = readFileSync(`src/assets/companions/source/${collection.source}`);
    assert.equal(createHash('sha256').update(source).digest('hex'), collection.sourceSha256);
    assert.equal(collection.sprites.length, 11);
    for (const [index, sprite] of collection.sprites.entries()) {
      const png = readFileSync(`public/companions/dental/${sprite.file}`);
      assert.equal(sprite.id, DENTAL_SPRITE_IDS[index]);
      assert.equal(createHash('sha256').update(png).digest('hex'), sprite.sha256);
      assert.equal(png.readUInt32BE(16), sprite.width);
      assert.equal(png.readUInt32BE(20), sprite.height);
      assert.equal(png[25], 6, 'PNG must include alpha');
      assert.ok(sprite.crop[3] <= sprite.timerRegion[1], 'timer must be outside crop');
    }
  }

  const scope = 'https://example.github.io/YarNew/';
  const storage = new Map<string, Map<string, Response>>();
  const listeners: Record<string, (event: any) => void> = {};
  let offline = false;
  let missingSprite = false;
  let activated = false;
  const keyOf = (key: any) => typeof key === 'string' ? key : key.url;
  const cacheApi = {
    open: async (name: string) => {
      if (!storage.has(name)) storage.set(name, new Map());
      const entries = storage.get(name)!;
      return { put: async (key: any, response: Response) => { entries.set(keyOf(key), response.clone()); },
        match: async (key: any) => entries.get(keyOf(key))?.clone() };
    },
    keys: async () => [...storage.keys()],
    delete: async (name: string) => storage.delete(name),
    match: async (key: any) => {
      for (const cache of storage.values()) {
        const response = cache.get(keyOf(key));
        if (response) return response.clone();
      }
    },
  };
  runInNewContext(readFileSync('public/sw.js', 'utf8'), {
    URL, Response, caches: cacheApi,
    self: { registration: { scope }, location: { origin: new URL(scope).origin },
      clients: { claim: async () => { activated = true; } }, skipWaiting: async () => {},
      addEventListener: (type: string, callback: (event: any) => void) => { listeners[type] = callback; } },
    fetch: async (request: any) => {
      if (offline) throw new Error('Offline');
      const url = keyOf(request);
      if (url.endsWith('/precache.json')) return Response.json(manifest);
      if (url.endsWith('.png')) {
        if (missingSprite) return new Response('', { status: 404 });
        return new Response(readFileSync(`public/${url.slice(scope.length)}`), { headers: { 'content-type': 'image/png' } });
      }
      return new Response('<script src="/YarNew/assets/app.js"></script><link href="/YarNew/assets/app.css" rel="stylesheet">');
    },
  });
  async function lifecycle(type: string) {
    let promise: Promise<unknown> | undefined;
    listeners[type]({ waitUntil: (work: Promise<unknown>) => { promise = work; } });
    await promise;
  }
  await lifecycle('install');
  await lifecycle('activate');
  assert.equal(activated, true);
  offline = true;
  for (const path of manifest) {
    let promise: Promise<Response> | undefined;
    listeners.fetch({ request: { url: new URL(path, scope).href, method: 'GET', mode: 'cors', headers: new Headers() },
      respondWith: (work: Promise<Response>) => { promise = work; } });
    assert.ok(promise);
    const response = await promise;
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.ok((await response.arrayBuffer()).byteLength > 1000);
  }
  offline = false;
  missingSprite = true;
  await assert.rejects(lifecycle('install'), /Companion precache incomplete/);
});
