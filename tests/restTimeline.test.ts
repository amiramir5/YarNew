import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildStudyTimeline,
  classifyRestDuration,
  formatRestClock,
  formatRestDuration,
  getTimelineSubjectColor,
  REST_LONG_MS,
  REST_SHORT_MS,
  shouldAskRestReason,
  TIMELINE_SUBJECT_COLORS,
} from '../src/lib/studyTimeline';
import {
  DEFAULT_REST_REASONS,
  getDefaultSettings,
  loadRestState,
  loadSettings,
  sanitizeRestReasons,
  saveRestState,
  saveSettings,
} from '../src/lib/storage';
import { loadOutbox, pushSettingsToCloud } from '../src/lib/cloudSync';
import { installLocalStorage } from './idbMockHarness';
import type { Session } from '../src/types';

const T0 = 1_760_000_000_000;
const MIN = 60_000;

function session(id: string, subject: string, start: number, minutes: number, extra: Partial<Session> = {}): Session {
  const seconds = minutes * 60;
  return {
    id,
    created_at: start + seconds * 1000,
    updated_at: start + seconds * 1000,
    deleted_at: null,
    device_id: 'test',
    day: '2026-12-18',
    subject,
    seconds,
    correct: 0,
    wrong: 0,
    blank: 0,
    note: '',
    type: 'آموزش',
    ...extra,
  };
}

describe('Study timeline and rest experience regressions', () => {
  it('uses the requested dedicated timeline palette without changing global subject colors', () => {
    assert.equal(TIMELINE_SUBJECT_COLORS.bio, '#10b981');
    assert.equal(TIMELINE_SUBJECT_COLORS.chem, '#3b82f6');
    assert.equal(TIMELINE_SUBJECT_COLORS.phy, '#f59e0b');
    assert.equal(TIMELINE_SUBJECT_COLORS.math, '#ef4444');
    assert.equal(getTimelineSubjectColor('bio'), '#10b981');
    assert.ok(getTimelineSubjectColor('unknown-subject'));
  });

  it('builds one continuous ordered timeline with short, medium and long rest gaps', () => {
    const s1 = session('s1', 'bio', T0, 30);
    const s2 = session('s2', 'chem', s1.created_at + 3 * MIN, 25);
    const s3 = session('s3', 'math', s2.created_at + 7 * MIN, 20);
    const s4 = session('s4', 'phy', s3.created_at + 20 * MIN, 15);
    const items = buildStudyTimeline([s4, s2, s1, s3]);
    assert.deepEqual(items.map((i) => i.kind), ['study', 'rest', 'study', 'rest', 'study', 'rest', 'study']);
    const short = items[1];
    const medium = items[3];
    const long = items[5];
    assert.equal(short.kind, 'rest');
    if (short.kind === 'rest') {
      assert.equal(short.restKind, 'short');
      assert.equal(short.durationMs, 3 * MIN);
      assert.equal(short.beforeSubject, 'bio');
      assert.equal(short.afterSubject, 'chem');
      assert.equal(short.beforeColor, '#10b981');
      assert.equal(short.afterColor, '#3b82f6');
    }
    if (medium.kind === 'rest') {
      assert.equal(medium.restKind, 'medium');
      assert.equal(medium.beforeSubject, 'chem');
      assert.equal(medium.afterSubject, 'math');
    }
    if (long.kind === 'rest') {
      assert.equal(long.restKind, 'long');
      assert.equal(long.durationMs, 20 * MIN);
    }
  });

  it('classifies boundary rest durations exactly (<5m short, 5m-15m medium, >=15m long)', () => {
    assert.equal(classifyRestDuration(REST_SHORT_MS - 1), 'short');
    assert.equal(classifyRestDuration(REST_SHORT_MS), 'medium');
    assert.equal(classifyRestDuration(REST_LONG_MS - 1), 'medium');
    assert.equal(classifyRestDuration(REST_LONG_MS), 'long');
    assert.equal(classifyRestDuration(3 * 60 * MIN), 'long');
  });

  it('skips the rest reason prompt for breaks under five minutes and asks from five minutes on', () => {
    assert.equal(shouldAskRestReason(null, T0), false);
    assert.equal(shouldAskRestReason(0, T0), false);
    assert.equal(shouldAskRestReason(T0, T0 + 500), false);
    assert.equal(shouldAskRestReason(T0, T0 + 4 * MIN + 59_999), false);
    assert.equal(shouldAskRestReason(T0, T0 + 4 * MIN + 59_000), false);
    assert.equal(shouldAskRestReason(T0, T0 + REST_SHORT_MS), true);
    assert.equal(shouldAskRestReason(T0, T0 + 9 * MIN), true);
  });

  it('skips deleted/zero sessions, merges overlaps into one block, and adds optional live trailing rest', () => {
    const first = session('a', 'bio', T0, 20);
    const overlap = session('b', 'chem', T0 + 10 * MIN, 20);
    const deleted = session('dead', 'math', overlap.created_at + 5 * MIN, 10, { deleted_at: overlap.created_at + 6 * MIN });
    const zero = session('zero', 'phy', overlap.created_at + 40 * MIN, 0);
    const ongoing = buildStudyTimeline([first, overlap, deleted, zero], { ongoing: true, now: overlap.created_at + 8 * MIN });
    assert.equal(ongoing.filter((item) => item.kind === 'study').length, 2);
    assert.equal(ongoing.some((item) => item.kind === 'rest' && item.start === first.created_at && item.end < overlap.created_at), false);
    const trailing = ongoing[ongoing.length - 1];
    assert.equal(trailing.kind, 'rest');
    if (trailing.kind === 'rest') {
      assert.equal(trailing.ongoing, true);
      assert.equal(trailing.start, overlap.created_at);
      assert.equal(trailing.end, overlap.created_at + 8 * MIN);
      assert.equal(trailing.afterSubject, undefined);
      assert.equal(trailing.restKind, 'medium');
    }
    const withoutOngoing = buildStudyTimeline([first], { ongoing: false, now: first.created_at + 8 * MIN });
    assert.equal(withoutOngoing.length, 1);
  });

  it('formats the home rest clock and rest labels with Persian digits', () => {
    assert.equal(formatRestClock(0), '۰:۰۰:۰۰');
    assert.equal(formatRestClock((90 * 60 + 45) * 1000), '۱:۳۰:۴۵');
    assert.equal(formatRestClock((4 * 60 + 12) * 1000), '۰:۰۴:۱۲');
    assert.equal(formatRestClock(999), '۰:۰۰:۰۰');
    assert.equal(formatRestDuration(45 * 1000), '۴۵ ثانیه');
    assert.equal(formatRestDuration(5 * MIN), '۵ دقیقه');
    assert.equal(formatRestDuration(90 * MIN), '۱ ساعت و ۳۰ دقیقه');
    assert.equal(formatRestDuration(120 * MIN), '۲ ساعت');
  });

  it('normalizes configurable rest reasons and always falls back to the defaults', () => {
    assert.deepEqual(sanitizeRestReasons(undefined), [...DEFAULT_REST_REASONS]);
    assert.deepEqual(sanitizeRestReasons([]), [...DEFAULT_REST_REASONS]);
    assert.deepEqual(sanitizeRestReasons(['  ', 42, null]), [...DEFAULT_REST_REASONS]);
    assert.deepEqual(
      sanitizeRestReasons(['  استراحت  ', 'استراحت', 'Study', 'study', 'a'.repeat(40)]),
      ['استراحت', 'Study', 'a'.repeat(30)]
    );
    const many = Array.from({ length: 20 }, (_, i) => `دلیل ${i}`);
    assert.equal(sanitizeRestReasons(many).length, 12);
  });

  it('loads sanitized rest reasons from settings and keeps rest state account-scoped', () => {
    installLocalStorage();
    localStorage.setItem('ky_couple_my_email_v4', 'a@example.com');
    const settings = getDefaultSettings();
    saveSettings({ ...settings, restReasons: ['  تمرین  ', 'تمرین', '', 'استراحت'] }, 'a@example.com', 1000);
    assert.deepEqual(loadSettings('a@example.com').restReasons, ['تمرین', 'استراحت']);

    saveRestState({ startedAt: T0, day: '2026-12-18', subject: 'bio' }, 'a@example.com');
    assert.deepEqual(loadRestState('a@example.com'), { startedAt: T0, day: '2026-12-18', subject: 'bio' });
    assert.equal(loadRestState('b@example.com'), null);
    saveRestState(null, 'a@example.com');
    assert.equal(loadRestState('a@example.com'), null);
  });

  it('sanitizes rest reasons before they enter the cloud outbox/settings payload', async () => {
    installLocalStorage();
    localStorage.setItem('ky_couple_my_email_v4', 'a@example.com');
    const settings = getDefaultSettings();
    await pushSettingsToCloud({ ...settings, restReasons: ['  تکرار  ', 'تکرار', ''] }, { updatedAt: 5555 });
    const queued = loadOutbox('a@example.com').find((item) => item.type === 'settings');
    assert.ok(queued);
    assert.deepEqual((queued!.payload as any).settings.restReasons, ['تکرار']);
    assert.equal((queued!.payload as any).updatedAt, 5555);
  });

  it('wires the rest timer, reason prompt, timeline and settings controls into the UI', () => {
    const companion = fs.readFileSync('src/components/companions/CompanionHomeCard.tsx', 'utf8');
    const css = fs.readFileSync('src/components/companions/companions.css', 'utf8');
    const home = fs.readFileSync('src/components/views/HomeView.tsx', 'utf8');
    const app = fs.readFileSync('src/App.tsx', 'utf8');
    const modal = fs.readFileSync('src/components/common/RestReasonModal.tsx', 'utf8');
    const timer = fs.readFileSync('src/components/views/TimerView.tsx', 'utf8');
    const timeline = fs.readFileSync('src/components/timer/StudyTimeline.tsx', 'utf8');
    const settingsView = fs.readFileSync('src/components/views/SettingsView.tsx', 'utf8');

    assert.match(companion, /هنوز شروع نکردی/);
    assert.match(companion, /در حال استراحت/);
    assert.match(companion, /formatRestClock/);
    assert.match(companion, /setInterval/);
    assert.match(css, /\.companion-home-rest-time/);
    assert.match(home, /restStartedAt/);
    assert.match(app, /RestReasonModal/);
    assert.match(app, /handleRestReasonSelected/);
    assert.match(app, /handleRestSkip/);
    assert.match(app, /restStartedAt=\{restStartedAt\}/);
    assert.match(app, /shouldAskRestReason/);
    assert.match(app, /handleRefreshData[\s\S]*sanitizeRestReasons\(cloudSettings\.restReasons/);
    assert.match(modal, /دلیل توقف مطالعه چی بود/);
    assert.match(modal, /بدون پاسخ و ادامه/);
    assert.match(timer, /<StudyTimeline/);
    assert.match(timeline, /data-rest-kind/);
    assert.match(timeline, /subjectColor/);
    assert.match(timeline, /data-rest-kind/);
    assert.match(settingsView, /دلیل‌های توقف مطالعه/);
    assert.match(settingsView, /addRestReason/);
    assert.match(settingsView, /removeRestReason/);
    assert.match(settingsView, /DEFAULT_REST_REASONS/);
  });
});
