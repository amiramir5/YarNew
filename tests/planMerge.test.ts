import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DailyPlan } from '../src/types';
import {
  flattenPlanItems,
  getPlansForDay,
  groupPlansByDay,
  mergePlansForDay,
  summarizePlansForDay,
} from '../src/lib/planMerge';

function makePlan(id: string, day: string, updated_at: number, texts: string[]): DailyPlan {
  return {
    id,
    day,
    wake_time: '',
    items: texts.map((text, index) => ({ id: `${id}-item-${index}`, text, done: index === 0 })),
    created_at: updated_at,
    updated_at,
    device_id: 'test',
    deleted_at: null,
  };
}

describe('Daily plan merging for weekly views', () => {
  it('groups datetime and Persian-digit days under the same ISO key', () => {
    const grouped = groupPlansByDay([
      makePlan('a', '2026-12-14', 1, ['math']),
      makePlan('b', '2026-12-14T08:00:00', 2, ['physics']),
      makePlan('c', '۱۴۰۵-۰۹-۲۴', 3, ['chemistry']),
      makePlan('d', '2026-12-15', 4, ['deleted']),
    ].map((plan) => (plan.id === 'd' ? { ...plan, deleted_at: 5 } : plan)));

    assert.equal(grouped.get('2026-12-14')?.length, 2);
    assert.equal(grouped.get('2026-12-15'), undefined);
  });

  it('keeps every task when duplicate plan records exist for one day', () => {
    const merged = mergePlansForDay(
      [
        makePlan('older', '2026-12-14', 10, ['math', 'physics']),
        makePlan('newer', '2026-12-14T00:00:00', 20, ['biology']),
      ],
      '2026-12-14'
    );

    assert.ok(merged);
    assert.equal(merged!.id, 'newer');
    assert.deepEqual(merged!.items.map((item) => item.text), ['biology', 'math', 'physics']);
    assert.equal(summarizePlansForDay([], '2026-12-14').total, 0);
  });

  it('shows the newest copy first when duplicate records share item ids', () => {
    const older = makePlan('older', '2026-12-14', 10, ['old text']);
    const newer = makePlan('newer', '2026-12-14', 20, ['new text']);
    newer.items[0].id = 'shared-item';
    older.items[0].id = 'shared-item';

    const rows = flattenPlanItems(getPlansForDay([older, newer], '2026-12-14'));

    assert.equal(rows.length, 1);
    assert.equal(rows[0].item.text, 'new text');
    assert.equal(rows[0].plan.id, 'newer');
  });

  it('summarizes completed tasks across all duplicate plans', () => {
    const second = makePlan('b', '2026-12-14T10:00:00', 20, ['open']);
    second.items[0].done = false;
    const summary = summarizePlansForDay(
      [
        makePlan('a', '2026-12-14', 10, ['done', 'open']),
        second,
      ],
      '2026-12-14'
    );

    assert.deepEqual(summary, { total: 3, completed: 1 });
  });
});
