import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  countPlanStatuses,
  nextPlanItemStatus,
  planItemStatus,
} from '../src/lib/planMerge';
import { generateWeeklyReport } from '../src/lib/studyReports';
import { getDefaultSettings } from '../src/lib/storage';
import { addDays, studyDayKey } from '../src/lib/jalali';
import type { DailyPlan, Session } from '../src/types';

describe('Plan task statuses (full / partial / unread)', () => {
  it('derives legacy status from done and prefers an explicit status', () => {
    assert.equal(planItemStatus({ done: true }), 'full');
    assert.equal(planItemStatus({ done: false }), 'unread');
    assert.equal(planItemStatus({ done: false, status: 'partial' }), 'partial');
    assert.equal(planItemStatus({ done: true, status: 'unread' }), 'unread');
    assert.equal(planItemStatus(null), 'unread');
  });

  it('cycles unread -> full -> partial -> unread', () => {
    assert.equal(nextPlanItemStatus('unread'), 'full');
    assert.equal(nextPlanItemStatus('full'), 'partial');
    assert.equal(nextPlanItemStatus('partial'), 'unread');
  });

  it('counts statuses for reports', () => {
    assert.deepEqual(
      countPlanStatuses([
        { done: true },
        { done: false, status: 'full' },
        { done: false, status: 'partial' },
        { done: false, status: 'unread' },
      ]),
      { full: 2, partial: 1, unread: 1 }
    );
  });

  it('includes weekly plan execution statuses in the study report', () => {
    const today = studyDayKey();
    const plans: DailyPlan[] = [
      {
        id: 'p1',
        day: today,
        wake_time: '06:00',
        items: [
          { id: 'a', text: 'فیزیک', done: true, status: 'full' },
          { id: 'b', text: 'شیمی', done: false, status: 'partial' },
          { id: 'c', text: 'زیست', done: false, status: 'unread' },
        ],
        created_at: 1,
        updated_at: 1,
        device_id: 'd',
        deleted_at: null,
      },
      {
        id: 'p2',
        day: addDays(today, -2),
        wake_time: '',
        items: [{ id: 'd', text: 'ریاضی', done: false }],
        created_at: 1,
        updated_at: 1,
        device_id: 'd',
        deleted_at: null,
      },
    ];
    const sessions: Session[] = [
      {
        id: 's1',
        created_at: 1,
        updated_at: 1,
        deleted_at: null,
        device_id: 'd',
        subject: 'bio',
        seconds: 1500,
        correct: 12,
        wrong: 3,
        blank: 0,
        note: '',
        day: today,
        type: 'مطالعه',
      },
    ];
    const report = generateWeeklyReport({
      sessions,
      exams: [],
      mistakes: [],
      plans,
      settings: getDefaultSettings(),
      currentDay: today,
    });
    assert.deepEqual(report.planExecution, {
      totalItems: 4,
      full: 1,
      partial: 1,
      unread: 2,
      completionPercent: 25,
      daysWithPlan: 2,
    });
  });
});
