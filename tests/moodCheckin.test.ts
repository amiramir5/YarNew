import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import {
  dismissMoodSlot,
  formatMoodSummaryForPrompt,
  getDueMoodSlot,
  getMoodSlotForDate,
  loadMoodRecords,
  saveMoodAnswer,
  summarizeMoodRecords,
  type MoodRecord,
} from '../src/lib/mood';
import { studyDayKey } from '../src/lib/jalali';
import { buildStudySnapshot, formatSnapshotForPrompt } from '../src/lib/studySnapshot';
import { getDefaultSettings } from '../src/lib/storage';

function makeLocalStorageMock() {
  const store = new Map<string, string>();
  return {
    get length() { return store.size; },
    clear: () => store.clear(),
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => { store.set(key, String(value)); },
    removeItem: (key: string) => { store.delete(key); },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
  };
}

const localDate = (y: number, m: number, d: number, h: number, min = 0) =>
  new Date(y, m - 1, d, h, min, 0, 0);

describe('Mood check-ins (3x per day with 3D emoji)', () => {
  beforeEach(() => {
    const mock = makeLocalStorageMock();
    (globalThis as any).localStorage = mock;
  });

  it('maps times of day to morning, noon and night windows', () => {
    assert.equal(getMoodSlotForDate(localDate(2026, 6, 15, 6, 0)), 'morning');
    assert.equal(getMoodSlotForDate(localDate(2026, 6, 15, 11, 59)), 'morning');
    assert.equal(getMoodSlotForDate(localDate(2026, 6, 15, 12, 0)), 'noon');
    assert.equal(getMoodSlotForDate(localDate(2026, 6, 15, 17, 59)), 'noon');
    assert.equal(getMoodSlotForDate(localDate(2026, 6, 15, 18, 0)), 'night');
    assert.equal(getMoodSlotForDate(localDate(2026, 6, 15, 2, 0)), 'night');
  });

  it('waits for the wake time before asking the morning mood', () => {
    const sixAm = localDate(2026, 6, 15, 6, 0);
    assert.equal(getDueMoodSlot(sixAm, '07:30', []), null);
    assert.deepEqual(getDueMoodSlot(localDate(2026, 6, 15, 7, 30), '07:30', []), {
      day: studyDayKey(localDate(2026, 6, 15, 7, 30)),
      slot: 'morning',
    });
    assert.deepEqual(getDueMoodSlot(sixAm, undefined, []), {
      day: studyDayKey(sixAm),
      slot: 'morning',
    });
  });

  it('asks the current slot once and never nags again after answer or skip', () => {
    const morning = localDate(2026, 6, 15, 8, 0);
    const due = getDueMoodSlot(morning, '07:00', []);
    assert.deepEqual(due, { day: studyDayKey(morning), slot: 'morning' });
    const answered: MoodRecord[] = [{ ...due!, mood: 'energized', at: morning.getTime() }];
    assert.equal(getDueMoodSlot(morning, '07:00', answered), null);

    const dismissed: MoodRecord[] = [{ ...due!, mood: null, at: morning.getTime() }];
    assert.equal(getDueMoodSlot(morning, '07:00', dismissed), null);

    // A missed morning slot is not backfilled at noon; only current slot is due.
    assert.equal(getDueMoodSlot(localDate(2026, 6, 15, 13, 0), '07:00', [])?.slot, 'noon');
  });

  it('treats 2am night as the previous study day and respects skipped night', () => {
    const lateNight = localDate(2026, 6, 15, 23, 0);
    const due = getDueMoodSlot(lateNight, '07:00', []);
    assert.deepEqual(due, { day: studyDayKey(lateNight), slot: 'night' });
    const afterMidnight = localDate(2026, 6, 16, 2, 0);
    assert.equal(studyDayKey(afterMidnight), due!.day);
    assert.equal(
      getDueMoodSlot(afterMidnight, '07:00', [{ ...due!, mood: null, at: lateNight.getTime() }]),
      null
    );
  });

  it('stores, replaces and dismisses user-scoped mood answers', () => {
    const day = studyDayKey(localDate(2026, 6, 15, 8, 0));
    const at = localDate(2026, 6, 15, 8, 0).getTime();
    saveMoodAnswer(day, 'morning', 'good', at);
    assert.equal(loadMoodRecords().length, 1);
    assert.equal(loadMoodRecords()[0].mood, 'good');
    saveMoodAnswer(day, 'morning', 'tired', at + 1000);
    assert.equal(loadMoodRecords().length, 1);
    assert.equal(loadMoodRecords()[0].mood, 'tired');
    dismissMoodSlot(day, 'noon', at + 2000);
    const records = loadMoodRecords();
    assert.equal(records.length, 2);
    assert.equal(records.find((r) => r.slot === 'noon')?.mood, null);
  });

  it('summarizes today and recent days for the AI prompt', () => {
    const today = studyDayKey(localDate(2026, 6, 15, 21, 0));
    const yesterday = '2026-06-14';
    const records: MoodRecord[] = [
      { day: today, slot: 'morning', mood: 'energized', at: 1 },
      { day: today, slot: 'noon', mood: 'stressed', at: 2 },
      { day: today, slot: 'night', mood: null, at: 3 },
      { day: yesterday, slot: 'night', mood: 'tired', at: 4 },
    ];
    const snapshot = summarizeMoodRecords(records, today);
    assert.equal(snapshot.today.length, 2);
    assert.equal(snapshot.today[0].label, 'پرانرژی');
    assert.equal(snapshot.today[1].label, 'پراسترس');
    assert.equal(snapshot.recent.length, 1);
    assert.equal(snapshot.hasAny, true);
    const text = formatMoodSummaryForPrompt(snapshot);
    assert.match(text, /حال امروز/);
    assert.match(text, /پرانرژی/);
    assert.match(text, /پراسترس/);
    assert.match(text, /تشخیص پزشکی نده/);
    const empty = formatMoodSummaryForPrompt(summarizeMoodRecords([], today));
    assert.match(empty, /هنوز ثبت نشده/);
  });

  it('exposes recorded mood to the study snapshot and prompt', () => {
    const now = Date.now();
    const today = studyDayKey();
    const records: MoodRecord[] = [{ day: today, slot: 'morning', mood: 'tired', at: now }];
    const settings = getDefaultSettings();
    const snapshot = buildStudySnapshot({ settings, moodRecords: records });
    assert.equal(snapshot.mood.today[0].label, 'خسته');
    const prompt = formatSnapshotForPrompt(snapshot);
    assert.match(prompt, /حال امروز/);
    assert.match(prompt, /خسته/);

    // Older callers without moodRecords still work and report no mood recorded.
    const noMood = buildStudySnapshot({ settings });
    assert.equal(noMood.mood.hasAny, false);
    assert.match(formatSnapshotForPrompt(noMood), /هنوز ثبت نشده/);
  });
});
