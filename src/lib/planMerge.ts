import { DailyPlan, PlanItem, PlanTaskStatus } from '../types';
import { normalizeStudyDay } from './jalali';

export const PLAN_TASK_STATUS_LABELS: Record<PlanTaskStatus, string> = {
  full: 'کامل',
  partial: 'ناقص',
  unread: 'نخونده',
};

/** Resolve an item's status, deriving it from legacy `done` flags when missing. */
export function planItemStatus(item: Pick<PlanItem, 'done' | 'status'> | null | undefined): PlanTaskStatus {
  if (!item) return 'unread';
  if (item.status === 'full' || item.status === 'partial' || item.status === 'unread') return item.status;
  return item.done ? 'full' : 'unread';
}

/** Cycle order used by the status button in the weekly sheet. */
export function nextPlanItemStatus(status: PlanTaskStatus): PlanTaskStatus {
  if (status === 'unread') return 'full';
  if (status === 'full') return 'partial';
  return 'unread';
}

/** Count plan items by status for reports. */
export function countPlanStatuses(items: Array<PlanItem | Pick<PlanItem, 'done' | 'status'>>): {
  full: number;
  partial: number;
  unread: number;
} {
  const counts = { full: 0, partial: 0, unread: 0 };
  for (const item of items || []) counts[planItemStatus(item)] += 1;
  return counts;
}

export interface FlattenedPlanItem {
  plan: DailyPlan;
  item: PlanItem;
  /** Index of the item inside its source plan. */
  index: number;
}

function planTimestamp(plan: DailyPlan): number {
  const ts = plan.updated_at || plan.created_at || 0;
  return Number.isFinite(ts) ? ts : 0;
}

/**
 * Group every non-deleted plan by its normalized study day.
 * Legacy rows may contain an ISO datetime or Persian digits; normalizing here
 * makes sure those plans are still visible in the weekly sheet and calendar.
 */
export function groupPlansByDay(plans: DailyPlan[]): Map<string, DailyPlan[]> {
  const grouped = new Map<string, DailyPlan[]>();
  for (const plan of plans || []) {
    if (!plan || plan.deleted_at) continue;
    const iso = normalizeStudyDay(plan.day);
    if (!iso) continue;
    const list = grouped.get(iso);
    if (list) list.push(plan);
    else grouped.set(iso, [plan]);
  }
  return grouped;
}

/** All plans for one normalized day, newest update first. */
export function getPlansForDay(
  plans: DailyPlan[] | Map<string, DailyPlan[]>,
  day: string
): DailyPlan[] {
  const iso = normalizeStudyDay(day);
  if (!iso) return [];
  const grouped = plans instanceof Map ? plans : groupPlansByDay(plans);
  return [...(grouped.get(iso) || [])].sort((a, b) => planTimestamp(b) - planTimestamp(a));
}

/**
 * Flatten every item of every plan for a day without duplicating records that
 * were copied with the same item id (a common result of backups/cloud merges).
 * Plans are already newest-first, so the most recent copy of a shared item id
 * wins and an edit is never hidden by an older duplicate.
 */
export function flattenPlanItems(dayPlans: DailyPlan[]): FlattenedPlanItem[] {
  const rows: FlattenedPlanItem[] = [];
  const seen = new Set<string>();
  for (const plan of dayPlans) {
    (plan.items || []).forEach((item, index) => {
      if (!item) return;
      const key = item.id ? `item:${item.id}` : `plan:${plan.id}:${index}`;
      if (seen.has(key)) return;
      seen.add(key);
      rows.push({ plan, item, index });
    });
  }
  return rows;
}

/**
 * Merge duplicate plan records for one day into a single virtual plan.
 * The newest record is the canonical identity while items from every record
 * are preserved. Saving the returned plan replaces the canonical record, so
 * no task is lost and no duplicate task is shown twice.
 */
export function mergePlansForDay(
  plans: DailyPlan[] | Map<string, DailyPlan[]>,
  day: string
): DailyPlan | null {
  const iso = normalizeStudyDay(day);
  const dayPlans = getPlansForDay(plans, iso);
  if (!dayPlans.length) return null;

  const canonical = dayPlans.reduce((latest, plan) =>
    planTimestamp(plan) >= planTimestamp(latest) ? plan : latest
  );
  const items = flattenPlanItems(dayPlans).map((row) => row.item);
  const wakeTime = dayPlans.find((plan) => plan.wake_time)?.wake_time || '';

  return {
    ...canonical,
    day: iso || canonical.day,
    wake_time: wakeTime,
    items,
  };
}

/** Summary used by calendar dots and quick stats. */
export function summarizePlansForDay(
  plans: DailyPlan[] | Map<string, DailyPlan[]>,
  day: string
): { total: number; completed: number } {
  const rows = flattenPlanItems(getPlansForDay(plans, day));
  return {
    total: rows.length,
    completed: rows.filter((row) => row.item.done).length,
  };
}
