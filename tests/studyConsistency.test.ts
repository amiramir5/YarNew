import {it} from 'node:test';
import assert from 'node:assert/strict';
import type {AppSettings, MistakeCard, Session} from '../src/types';
import {studyDayKey, addDays} from '../src/lib/jalali';
import {archiveTimestamp} from '../src/lib/recall';
import {studyTotals} from '../src/lib/studyReport';
import {generateDailyReport, generateWeeklyReport} from '../src/lib/studyReports';
import {buildStudySnapshot} from '../src/lib/studySnapshot';
import {computePartnerLive, type CoupleSettings} from '../src/lib/coupleSync';

const day = studyDayKey();
const yesterday = addDays(day, -1);
const sessions = [1, 2, 3].map(id => ({id: String(id), day, subject:'bio', seconds:20,
  correct: 1, wrong: 2, blank: 1, created_at: Date.now()} as Session));
const input = {sessions, plans: [], exams: [], mistakes: [], settings: {dailyGoalMinutes:120} as AppSettings};

it('rounds short parts once per subject and total across reports and AI', () => {
  for (const report of [generateDailyReport({...input, day}), generateWeeklyReport({...input, currentDay:day})]) {
    const [bio] = report.subjectDistribution;
    assert.equal(bio.sharePercentage, 100);
    assert.equal(bio.minutes, 1);
    assert.equal(bio.tests, 12);
  }
  const snapshot = buildStudySnapshot({...input, timerDay:yesterday, liveTimerSeconds:600, isTimerRunning:true});
  assert.equal(snapshot.today.minutes, 1);
  assert.equal(snapshot.today.subjects[0].minutes, 1);
  assert.equal(snapshot.last7Days.minutes, 1);
  assert.equal(snapshot.overall.minutes, 1);
});

it('counts only live rows and timer seconds belonging to the requested study day', () => {
  const rows = [...sessions, {...sessions[0], deleted_at: 123}, {...sessions[0], day:yesterday}];
  assert.deepEqual(studyTotals(rows, day, yesterday, 30), {totalSecs:60, totalTests:12});
  assert.deepEqual(studyTotals(rows, day, day, 30), {totalSecs:90, totalTests:12});
});

it('does not add a timer crossing 05:00 to the new partner day', () => {
  const now = new Date(2026, 4, 20, 5, 1).getTime();
  const state = computePartnerLive({is_studying:true, online:true, study_day:day,
    updated_at:now, timer_started_at:now-120000, session_elapsed_seconds:120, today_seconds:0},
    {myRole:'wife'} as CoupleSettings, now);
  assert.equal(state.sessionElapsedSeconds, 120);
  assert.equal(state.todaySeconds, 0);
});

it('counts new mistakes by creation study day regardless of review date', () => {
  const card = {box: 1, subject:'bio', cause:'مفهوم', next_review:'2026-06-20'};
  const mistakes = [new Date(2026,5,4,4,59), new Date(2026,5,4,5,0)].map((date, i) =>
    ({...card, id:String(i), created_at:date.getTime()} as MistakeCard));
  const report = () => generateWeeklyReport({...input, currentDay:'2026-06-10', mistakes});
  assert.equal(report().mistakePatterns.newMistakesLogged, 1);
  mistakes[0].next_review = '2026-06-10';
  mistakes[1].deleted_at = Date.now();
  assert.equal(report().mistakePatterns.newMistakesLogged, 0);
});

it('keeps the latest completion date when an archived card is edited', () => {
  const card = {updated_at: 400, history:[{box:6,ts:100},{box:1,ts:200},{box:6,ts:300}]} as MistakeCard;
  assert.equal(archiveTimestamp(card), 300);
  assert.equal(archiveTimestamp({...card, history:[]}), 400);
});
