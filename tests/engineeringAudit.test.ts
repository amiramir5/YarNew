import { test } from 'node:test';
import assert from 'node:assert/strict';
import { queueItemKey, sameQueueRevision, restoreParkedItems, remainingParkedItems } from '../src/lib/syncQueue';
import { loadOutbox, saveOutbox, saveDeadLetter, loadDeadLetter, retryDeadLetterQueue, type OutboxItem } from '../src/lib/cloudSync';
import { installLocalStorage, installMockIdb } from './idbMockHarness';
import { saveTimerState, loadTimerState, getUserScopedKey, STORAGE_KEYS } from '../src/lib/storage';
import { parseIso, toFloat, g2j, j2g } from '../src/lib/jalali';
import { importLeitnerCardsJson } from '../src/lib/leitnerProtection';
import { timerElapsedMs } from '../src/lib/timerElapsed';
import { createLocalSnapshot } from '../src/lib/autoBackup';
import { gradeCard } from '../src/lib/recall';

const item = (type: OutboxItem['type'], value = 1): OutboxItem => ({ id: 'shared', type, payload: { value, updated_at: 100 }, addedAt: 100, retryCount: 6 });

test('queue revisions distinguish collections and edits made in the same millisecond', () => {
  assert.notEqual(queueItemKey(item('session')), queueItemKey(item('exam')));
  assert.equal(sameQueueRevision(item('session'), item('session', 2)), false);
  assert.equal(sameQueueRevision(item('session'), structuredClone(item('session'))), true);
  assert.equal(restoreParkedItems([item('session', 2)], [item('session')])[0].payload.value, 2);
});

test('retry retires sent parked work, preserving failures and concurrent edits without copying to localStorage',()=>{
  const first=item('session'), other=item('exam'), changed=item('session',2);
  const sent=new Map([[queueItemKey(first),first]]);
  assert.deepEqual(remainingParkedItems([first,other],[first,other],sent,[]),[other]);
  assert.deepEqual(remainingParkedItems([changed,other],[first,other],sent,[]),[changed,other]);
  assert.deepEqual(remainingParkedItems([first],[first],new Map(),[changed]),[]);
});

test('a signed-in account cannot adopt the unscoped guest outbox implicitly', () => {
  installLocalStorage();
  saveOutbox([item('session')], '');
  assert.deepEqual(loadOutbox('student@example.com'), []);
  assert.equal(loadOutbox('').length, 1);
});

test('retrying parked work keeps newer pending edits and preserves dead letters if storage fails', () => {
  installLocalStorage();
  saveOutbox([item('session', 2)]);
  saveDeadLetter([item('session'), item('exam')]);
  const original = localStorage.setItem;
  localStorage.setItem = () => { throw new Error('quota'); };
  try { retryDeadLetterQueue(); } finally { localStorage.setItem = original; }
  assert.equal(loadDeadLetter().length, 2);
  retryDeadLetterQueue();
  assert.equal(loadDeadLetter().length, 0);
  assert.equal(loadOutbox().length, 2);
  assert.equal(loadOutbox()[0].payload.value, 2);
});

test('timer identity survives pause/reload and a new timer receives a different identity', () => {
  installLocalStorage();
  const state = { subject: 'bio', status: 'running' as const, started_at: 1000, accumulated_ms: 1234, day: '2026-12-16' };
  assert.equal(saveTimerState(state).ok, true);
  const first = loadTimerState()!.session_id;
  assert.ok(first);
  saveTimerState({ ...state, status: 'paused', started_at: null });
  assert.equal(loadTimerState()!.session_id, first);
  saveTimerState(null);
  saveTimerState(state);
  assert.notEqual(loadTimerState()!.session_id, first);
  localStorage.setItem(getUserScopedKey(STORAGE_KEYS.TIMER_STATE), JSON.stringify({ ...state, accumulated_ms: -5 }));
  assert.equal(loadTimerState(), null);
});

test('elapsed time includes sleep, preserves milliseconds and bounds countdowns and backward clocks', () => {
  assert.equal(timerElapsedMs(1234, 10000, 9999), 1234);
  assert.equal(timerElapsedMs(1234, 10000, 10001), 1235);
  assert.equal(timerElapsedMs(1234, 10000, 10000 + 17 * 3600000), 61201234);
  assert.equal(timerElapsedMs(1234, 10000, 500000, 60000), 60000);
  assert.equal(timerElapsedMs(90000, 10000, 500000, 60000), 90000);
});

test('Gregorian dates reject impossible days and Jalali conversions round trip across leap boundaries', () => {
  for (const date of ['2026-02-29', '2026-02-31', '2026-00-12', '2026-13-01']) assert.equal(parseIso(date), null);
  assert.deepEqual(parseIso('2028-02-29'), [2028, 2, 29]);
  for (let year = 2024; year <= 2032; year++) {
    for (let month = 1; month <= 12; month++) {
      for (const day of [1, 20, 28]) assert.deepEqual(j2g(...g2j(year, month, day)), [year, month, day]);
    }
  }
  assert.equal(toFloat('۱۲٫۵'), 12.5);
});

test('card imports keep tombstones and deduplicate history even with repeated revisions in one file', () => {
  const event = { ts: 100, right: true, box: 2, interval: 3 };
  const card = { id: 'card', question: 'سؤال', subject: 'bio', updated_at: 200, deleted_at: 150, history: [event] };
  const imported = importLeitnerCardsJson(JSON.stringify([card, { ...card, updated_at: 300, history: [event] }, { ...card, updated_at: 250, question: 'older' }]), []);
  assert.equal(imported.cards.length, 1);
  assert.equal(imported.cards[0].deleted_at, 150);
  assert.equal(imported.cards[0].updated_at, 300);
  assert.equal(imported.cards[0].history?.length, 1);
  assert.equal(imported.cards[0].question, 'سؤال');
});

test('concurrent manual snapshots remain distinct when the system clock is frozen', async () => {
  installLocalStorage();
  installMockIdb();
  const original = Date.now;
  Date.now = () => 1797420000000;
  try {
    const [a, b] = await Promise.all([createLocalSnapshot(), createLocalSnapshot()]);
    assert.ok(a); assert.ok(b);
    assert.notEqual(a.id, b.id);
  } finally { Date.now = original; }
});

test('review grading repairs malformed imported box numbers without losing the next review date', () => {
  for (const box of [NaN, Infinity, -4, 1.5, 20]) {
    for (const grade of [true, false, 'hard'] as const) {
      const result = gradeCard(box, grade, '2026-12-16');
      assert.ok(Number.isInteger(result.box) && result.box >= 1 && result.box <= 5);
      assert.ok(Number.isFinite(result.interval));
      assert.ok(parseIso(result.day));
    }
  }
});
