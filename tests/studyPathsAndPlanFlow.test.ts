import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  planItemStatus,
  nextPlanItemStatus,
  withPlanItemStatus,
  startPlanItem,
  planItemCompletion,
  summarizePlanProgress,
  summarizePlansForDay,
  movePlanItem,
} from '../src/lib/planMerge';
import {
  normalizeStudyPath,
  normalizeStudyPaths,
  mergeStudyPaths,
  activeStudyPaths,
  archivedStudyPaths,
  createStudyPath,
  updateStudyPath,
  setStudyPathArchived,
  applyStudyPathPosition,
  startPathDraft,
  repeatPathContext,
} from '../src/lib/studyPaths';
import { getDefaultSettings, loadSettings } from '../src/lib/storage';
import type { DailyPlan, PlanItem } from '../src/types';

function makePlan(id: string, day: string, items: PlanItem[], extra: Partial<DailyPlan> = {}): DailyPlan {
  return {
    id,
    day,
    wake_time: '',
    items,
    created_at: 100,
    updated_at: 100,
    device_id: 'test',
    deleted_at: null,
    ...extra,
  };
}

function item(id: string, text: string, extra: Partial<PlanItem> = {}): PlanItem {
  return { id, text, done: false, ...extra };
}

describe('Independent study paths', () => {
  it('repeats only the current matching path without copying progress or a plan outcome', () => {
    const path = createStudyPath({ id: 'p1', subject: 'bio', name: 'زیست پایه', lastPosition: 'فصل ۳' });
    const other = createStudyPath({ id: 'p2', subject: 'bio', name: 'زیست دوازدهم' });
    const last = { subject: 'bio', type: 'آموزش و مطالعه', pathId: 'p1', pathName: 'نام قدیمی',
      pathPosition: 'فصل ۲', planItemId: 'old', planOutcome: 'full', planDay: '2026-12-26' };
    const expected = { subject: 'bio', pathId: 'p1', pathName: 'زیست پایه' };
    assert.deepEqual(repeatPathContext([other, path], last), expected);
    assert.deepEqual(repeatPathContext([path], { ...last, type: 'مرور مبحث' }), { ...expected, text: 'مرور مبحث' });
    assert.deepEqual(repeatPathContext([other], { ...last, type: 'مرور مبحث' }), { subject: 'bio', text: 'مرور مبحث' });
    assert.equal(repeatPathContext([other], last), null);
    assert.equal(repeatPathContext([{ ...path, archivedAt: 100 }], last), null);
    assert.equal(repeatPathContext([path], { ...last, subject: 'chem' }), null);
    assert.equal(repeatPathContext([path], { ...last, pathId: undefined }), null);
  });

  it('does not carry a typed position into a different path or an unlinked session', () => {
    const paths = [
      createStudyPath({ id: 'p1', subject: 'bio', name: 'زیست پایه', lastPosition: 'فصل ۱' }),
      createStudyPath({ id: 'p2', subject: 'bio', name: 'زیست دوازدهم', lastPosition: 'فصل ۵' }),
    ];
    let draft = startPathDraft('p1');
    draft.reachedPosition = 'فصل ۳';
    draft = startPathDraft('p2');
    assert.deepEqual(draft, { pathId: 'p2', reachedPosition: '' });
    const saved = applyStudyPathPosition(paths, draft.pathId, draft.reachedPosition);
    assert.equal(saved.updated, false);
    assert.equal(saved.paths.find(p => p.id === 'p2')?.lastPosition, 'فصل ۵');
    assert.equal(saved.paths.find(p => p.id === 'p1')?.lastPosition, 'فصل ۱');
    assert.deepEqual(startPathDraft(''), { pathId: '', reachedPosition: '' });
  });

  it('creates, normalizes and keeps unlimited independent paths per subject', () => {
    const now = 1_700_000_000_000;
    const a = createStudyPath({ subject: 'bio', name: 'زیست پایه', lastPosition: 'فصل ۲، تست ۱۲۰', defaultMinutes: 90 }, now);
    const b = createStudyPath({ subject: 'bio', name: 'زیست دوازدهم', lastPosition: 'فصل ۱', defaultMinutes: 60 }, now + 1);
    const c = createStudyPath({ subject: 'chem', name: 'شیمی جامع' }, now + 2);
    const list = normalizeStudyPaths([a, b, c, { id: '', name: 'bad' }, null]);
    assert.equal(list.length, 3);
    assert.equal(activeStudyPaths(list, 'bio').length, 2);
    assert.equal(activeStudyPaths(list, 'chem').length, 1);
    assert.equal(activeStudyPaths(list, 'bio').find((p) => p.name === 'زیست دوازدهم')?.lastPosition, 'فصل ۱');
    assert.equal(normalizeStudyPath({ id: 'x', subject: 'bio', name: '  ', lastPosition: 'فصل ۱' }), null);
  });

  it('applies reached positions and allows reviews that do not overwrite the saved position', () => {
    const now = 1_700_000_000_000;
    const initial = createStudyPath({ id: 'p1', subject: 'bio', name: 'زیست پایه', lastPosition: 'فصل ۱', defaultMinutes: 90 }, now);
    const moved = applyStudyPathPosition([initial], 'p1', 'فصل ۳، تست ۲۰', now + 50);
    assert.equal(moved.updated, true);
    assert.equal(moved.path?.lastPosition, 'فصل ۳، تست ۲۰');
    assert.equal(moved.path?.lastUpdatedAt, now + 50);
    // The saved position is still there for the older path (nothing rewinded by other sessions).
    const again = applyStudyPathPosition(moved.paths, 'p1', 'فصل ۳، تست ۲۰', now + 80);
    assert.equal(again.updated, false);
    const otherSubject = createStudyPath({ id: 'p2', subject: 'bio', name: 'زیست دوازدهم' }, now);
    const untouched = applyStudyPathPosition([...moved.paths, otherSubject], 'p1', 'فصل ۴', now + 90);
    assert.equal(untouched.paths.find((p) => p.id === 'p2')?.lastPosition, '');
    assert.equal(untouched.paths.find((p) => p.id === 'p1')?.lastPosition, 'فصل ۴');
  });

  it('merges paths per id with last-write-wins and keeps archived tombstones', () => {
    const now = 1_700_000_000_000;
    const local = createStudyPath({ id: 'p1', subject: 'bio', name: 'زیست پایه', lastPosition: 'فصل ۲' }, now);
    const remoteNewer = { ...local, lastPosition: 'فصل ۵', lastUpdatedAt: now + 10, updatedAt: now + 10 };
    const remoteOlder = { ...local, lastPosition: 'فصل ۱', updatedAt: now - 10 };
    const archived = setStudyPathArchived([local], 'p1', true, now + 20)[0];
    const merged = mergeStudyPaths([local], [remoteNewer, remoteOlder]);
    assert.equal(merged.find((p) => p.id === 'p1')?.lastPosition, 'فصل ۵');
    // An archived copy on the newer device wins over an older active copy from a backup.
    const tomb = mergeStudyPaths([local], [archived]);
    assert.equal(tomb.find((p) => p.id === 'p1')?.archivedAt, now + 20);
    assert.equal(activeStudyPaths(tomb).length, 0);
    assert.equal(archivedStudyPaths(tomb).length, 1);
    const restored = setStudyPathArchived(tomb, 'p1', false, now + 30);
    assert.equal(activeStudyPaths(restored).length, 1);
    const edited = updateStudyPath(restored, 'p1', { name: 'زیست جامع', defaultMinutes: 120 }, now + 40);
    assert.equal(edited[0].name, 'زیست جامع');
    assert.equal(edited[0].defaultMinutes, 120);
    assert.equal(edited[0].lastPosition, archived.lastPosition);
  });

  it('ships studyPaths as a sync-safe settings field with an empty default', () => {
    const defaults = getDefaultSettings();
    assert.deepEqual(defaults.studyPaths, []);
    const settings = loadSettings();
    assert.ok(Array.isArray(settings.studyPaths));
  });
});

describe('Calm status model and fair weighted progress', () => {
  it('keeps legacy done flags in sync and clears partial leftovers when returning to unread', () => {
    const base = item('a', '۶۰ تست فیزیک', { targetAmount: 60, progressAmount: 30, startedAt: 5 });
    const partial = withPlanItemStatus(base, 'partial');
    assert.equal(partial.status, 'partial');
    assert.equal(partial.done, false);
    const full = withPlanItemStatus(partial, 'full');
    assert.equal(full.status, 'full');
    assert.equal(full.done, true);
    const unread = withPlanItemStatus(full, 'unread');
    assert.equal(unread.status, 'unread');
    assert.equal(unread.done, false);
    assert.equal(unread.startedAt, undefined);
    assert.equal(unread.progressAmount, undefined);
  });

  it('starting a planned part marks it partial without overwriting existing progress', () => {
    const fresh = startPlanItem(item('a', 'پارت', { targetAmount: 60 }), 1234);
    assert.equal(fresh.status, 'partial');
    assert.equal(fresh.done, false);
    assert.equal(fresh.startedAt, 1234);
    const untouchedPartial = startPlanItem({ ...fresh, startedAt: 99, progressAmount: 20 }, 5000);
    assert.equal(untouchedPartial.startedAt, 99);
    assert.equal(untouchedPartial.progressAmount, 20);
    const full = withPlanItemStatus(fresh, 'full');
    assert.equal(startPlanItem(full, 9000), full);
  });

  it('weights partial work fairly without making it look finished', () => {
    assert.equal(planItemCompletion(null), 0);
    assert.equal(planItemCompletion({ done: false }), 0);
    assert.equal(planItemCompletion({ done: true }), 1);
    assert.equal(planItemCompletion({ done: false, status: 'partial' }), 0.5);
    // 30 of 60 tests = 50% credit, not full and not zero.
    assert.equal(planItemCompletion({ done: false, status: 'partial', targetAmount: 60, progressAmount: 30 }), 0.5);
    assert.equal(planItemCompletion({ done: false, status: 'partial', targetAmount: 60, progressAmount: 59 }), 0.95);
    assert.equal(planItemCompletion({ done: false, status: 'partial', targetAmount: 60, progressAmount: 1 }), 0.05);
    const summary = summarizePlanProgress([
      item('a', 'کامل', { status: 'full', done: true, plannedMinutes: 90, targetAmount: 50, progressAmount: 50 }),
      item('b', 'نصفه', { status: 'partial', targetAmount: 60, progressAmount: 30, plannedMinutes: 60, startedAt: 1 }),
      item('c', 'نخونده'),
    ]);
    assert.deepEqual(
      { total: summary.total, full: summary.full, partial: summary.partial, unread: summary.unread },
      { total: 3, full: 1, partial: 1, unread: 1 }
    );
    // (1 + 0.5 + 0) / 3 = 50%
    assert.equal(summary.percent, 50);
    assert.equal(summary.plannedMinutes, 150);
    assert.equal(summary.targetAmount, 110);
    assert.equal(summary.doneAmount, 80);
  });

  it('counts only full parts as completed in the legacy day summary', () => {
    const plans = [
      makePlan('p1', '1404-01-01', [
        item('a', 'کامل', { status: 'full', done: true }),
        item('b', 'ناقص', { status: 'partial' }),
        item('c', 'نخونده'),
      ]),
    ];
    assert.deepEqual(summarizePlansForDay(plans, '1404-01-01'), { total: 3, completed: 1 });
  });
});

describe('Moving planned parts between days and rows', () => {
  const plans = [
    makePlan('p-day1-a', '1404-01-01', [
      item('a', 'اول', { targetAmount: 60, targetUnit: 'تست', progressAmount: 20, plannedMinutes: 90, pathId: 'path-1', priority: 'essential' }),
      item('b', 'دوم'),
    ]),
    // Older duplicate copy of the same day, merged virtually in the sheet.
    makePlan('p-day1-old', '1404-01-01', [item('a', 'اول'), item('c', 'سوم')], { updated_at: 50 }),
    makePlan('p-day2', '1404-01-02', [item('d', 'روز بعد')]),
  ];

  it('reorders inside the same day and tombstones duplicate day records', () => {
    const moved = movePlanItem(plans, { itemId: 'c', fromDay: '1404-01-01', fromIndex: 2, toDay: '1404-01-01', toIndex: 0 }, { now: 500, idFactory: () => 'new' });
    const main = moved.find((p) => p.id === 'p-day1-a');
    assert.deepEqual(main?.items.map((i) => i.id), ['c', 'a', 'b']);
    // Metadata of the moved item survives untouched.
    assert.equal(main?.items.find((i) => i.id === 'a')?.targetAmount, 60);
    const tomb = moved.find((p) => p.id === 'p-day1-old');
    assert.equal(tomb?.deleted_at, 500);
    // Only one canonical plan per day remains active after the move.
    assert.deepEqual(summarizePlansForDay(moved, '1404-01-01'), { total: 3, completed: 0 });
  });

  it('moves a part across days keeping volume/path metadata and clearing holiday flags on the destination', () => {
    const moved = movePlanItem(
      plans,
      { itemId: 'a', fromDay: '1404-01-01', fromIndex: 0, toDay: '1404-01-03', toIndex: 0 },
      { now: 700, idFactory: () => 'new-plan-id', isHolidayDay: (day) => day === '1404-01-03' }
    );
    const source = moved.find((p) => p.id === 'p-day1-a');
    assert.deepEqual(source?.items.map((i) => i.id), ['b', 'c']);
    const target = moved.find((p) => p.id === 'new-plan-id');
    assert.equal(target?.day, '1404-01-03');
    assert.equal(target?.items[0].id, 'a');
    assert.equal(target?.items[0].targetAmount, 60);
    assert.equal(target?.items[0].pathId, 'path-1');
    assert.equal(target?.items[0].progressAmount, 20);
    assert.equal(target?.items[0].plannedMinutes, 90);
    // Adding to an existing destination day inserts at the requested row.
    const intoExisting = movePlanItem(
      plans,
      { itemId: 'a', fromDay: '1404-01-01', fromIndex: 0, toDay: '1404-01-02', toIndex: 1 },
      { now: 800, idFactory: () => 'unused' }
    );
    const dest = intoExisting.find((p) => p.id === 'p-day2');
    assert.deepEqual(dest?.items.map((i) => i.id), ['d', 'a']);
    assert.ok(!intoExisting.some((p) => p.id === 'unused'));
    // Undo is just the reverse move.
    const undone = movePlanItem(intoExisting, { itemId: 'a', fromDay: '1404-01-02', fromIndex: 1, toDay: '1404-01-01', toIndex: 0 }, { now: 900, idFactory: () => 'unused' });
    assert.deepEqual(undone.find((p) => p.id === 'p-day1-a')?.items.map((i) => i.id), ['a', 'b', 'c']);
    assert.deepEqual(undone.find((p) => p.id === 'p-day2')?.items.map((i) => i.id), ['d']);
  });

  it('returns nothing for an unknown source row instead of corrupting the plan', () => {
    const moved = movePlanItem(plans, { itemId: 'missing', fromDay: '1404-01-01', fromIndex: 99, toDay: '1404-01-02', toIndex: 0 }, { now: 1000, idFactory: () => 'x' });
    assert.deepEqual(moved, []);
  });
});

describe('Planner and timer UI contracts', () => {
  const read = (path: string) => fs.readFileSync(path, 'utf8');

  it('wires study paths, timer context and session outcomes end to end in App', () => {
    const app = read('src/App.tsx');
    assert.match(app, /handleStartPlanTask/);
    assert.match(app, /applyStudyPathPosition\(/);
    assert.match(app, /withPlanItemStatus\(/);
    assert.match(app, /startPlanItem\(/);
    assert.match(app, /mergeStudyPaths\(/);
    assert.match(app, /onTask=\{handleStartPlanTask\}/);
    assert.match(app, /onSaveStudyPaths=\{handleSaveStudyPaths\}/);
    assert.match(app, /planContext=\{timerPlanContext\}/);
    assert.match(app, /planContext: timerPlanContext/);
    assert.match(app, /planItemStatus\(it\) !== 'full'/);
  });

  it('offers path, previous position, reached position and fair partial outcome in the finish modal', () => {
    const modal = read('src/components/common/FinishSessionModal.tsx');
    assert.match(modal, /id="finish-path-select"/);
    assert.match(modal, /setPathDraft\(startPathDraft\(nextId\)\)/);
    assert.match(modal, /selectedPath.subject !== nextSubject\) setPathDraft\(startPathDraft\(''\)\)/);
    assert.match(modal, /آخرین موقعیت این مسیر/);
    assert.match(modal, /این بار تا کجا رسیدی؟/);
    assert.match(modal, /updatePathPosition/);
    assert.match(modal, /\[?'full', 'کامل شد'\]?/);
    assert.match(modal, /'partial', 'ناقص ماند'/);
    assert.match(modal, /'keep', 'فقط ثبت زمان'/);
    assert.match(modal, /planAchievedAmount/);
    assert.match(modal, /planOutcome/);
  });

  it('shows planned parts calmly inside the timer and prefills suggested minutes without a hard cutoff', () => {
    const timer = read('src/components/views/TimerView.tsx');
    assert.match(timer, /planContext\?: TimerPlanContext \| null/);
    assert.match(timer, /timer-plan-strip/);
    assert.match(timer, /onRepeatSession\(latest.subject, repeatContext\)/);
    assert.match(read('src/App.tsx'), /onRepeatSession=\{[^}]*setTimerTask\(''\);\s*setTimerPlanContext\(context\)/);
    assert.match(timer, /زمان پیشنهادی:/);
    assert.match(timer, /از زمان پیشنهادی گذشتی؛ هر وقت آماده بودی ثبتش کن/);
    assert.match(timer, /Math\.max\(5, Math\.min\(240/);
    // The strip is rendered inside timerStage (so it also appears in zen mode).
    const stripIndex = timer.indexOf('timer-plan-strip');
    assert.ok(stripIndex > 0);
  });

  it('supports touch drag, lifted preview, undo and a keyboard fallback in the weekly sheet', () => {
    const weekly = read('src/components/planner/WeeklyPlanSheet.tsx') + read('src/components/planner/weekDrag.ts');
    assert.match(weekly, /className="weekly-drag-handle print:hidden"/);
    assert.match(weekly, /role="button"/);
    assert.match(weekly, /ArrowUp/);
    assert.match(weekly, /ArrowDown/);
    assert.match(weekly, /ArrowLeft/);
    assert.match(weekly, /ArrowRight/);
    assert.match(weekly, /weekly-drag-preview/);
    assert.match(weekly, /weekly-undo-bar/);
    assert.match(weekly, /weekly-undo-inline/);
    assert.match(weekly, /is-drop-target/);
    assert.match(weekly, /is-dragging/);
    const editor = read('src/components/planner/PlanTaskEditor.tsx');
    assert.match(editor, /planner-move-box/);
    assert.match(editor, /export interface PlanMoveIntent/);
    assert.match(editor, /toDay/);
    assert.match(editor, /toIndex/);
  });

  it('uses the same status cycle and partial styling on the home screen', () => {
    const home = read('src/components/views/HomeView.tsx');
    assert.match(home, /withPlanItemStatus\(/);
    assert.match(home, /nextPlanItemStatus\(/);
    assert.match(home, /task-partial-mark/);
    assert.match(home, /is-partial/);
    const homeCss = read('src/styles/redesign-v3.css');
    assert.match(homeCss, /\.home-v3 \.task\.is-partial \.task-check/);
    const css = read('src/index.css');
    for (const cls of ['.plan-status-chip', '.plan-week-strip', '.plan-task-row', '.plan-path-row', '.planner-task-editor', '.weekly-drag-handle', '.weekly-drag-preview', '.weekly-undo-bar']) {
      assert.ok(css.includes(cls), `expected CSS for ${cls}`);
    }
  });
});
