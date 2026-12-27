import { DailyPlan, PlanItem, PlanTaskStatus } from '../types';
import { normalizeStudyDay, studyDayKey } from './jalali';

export const PLAN_TASK_STATUS_LABELS: Record<PlanTaskStatus, string> = {
  full: 'کامل',
  partial: 'ناقص',
  unread: 'نخونده',
};

export const PLAN_TASK_STATUS_MARKS: Record<PlanTaskStatus, string> = {
  full: '✓',
  partial: '◐',
  unread: '○',
};

/** Resolve an item's status, deriving it from legacy `done` flags when missing. */
export function planItemStatus(item: Pick<PlanItem, 'done' | 'status'> | null | undefined): PlanTaskStatus {
  if (!item) return 'unread';
  if (item.status === 'full' || item.status === 'partial' || item.status === 'unread') return item.status;
  return item.done ? 'full' : 'unread';
}

/**
 * Natural cycle shared by every screen:
 * نخونده → ناقص → کامل → نخونده
 */
export function nextPlanItemStatus(status: PlanTaskStatus): PlanTaskStatus {
  if (status === 'unread') return 'partial';
  if (status === 'partial') return 'full';
  return 'unread';
}

/** Write a status while keeping the legacy `done` flag in sync. */
export function withPlanItemStatus<T extends Pick<PlanItem, 'done' | 'status'>>(
  item: T,
  status: PlanTaskStatus,
  completedDay = status === 'full' ? studyDayKey() : undefined
): T {
  if (status === 'unread') {
    const { startedAt: _startedAt, progressAmount: _progressAmount, ...rest } = item as T & {
      startedAt?: number;
      progressAmount?: number;
    };
    return { ...(rest as T), status, done: false, completedDay: undefined };
  }
  return { ...item, status, done: status === 'full', completedDay:status==='full'?completedDay:undefined };
}

/** Mark an item as started (used when the timer starts from a planned part). */
export function startPlanItem<T extends PlanItem>(item: T, now = Date.now()): T {
  const status = planItemStatus(item);
  if (status === 'unread') return { ...withPlanItemStatus(item, 'partial'), startedAt: item.startedAt || now };
  return item;
}

/**
 * How much of a planned part is done, between 0 and 1.
 * - full = 1
 * - unread = 0
 * - partial with a numeric target and progress = actual ratio (capped below 1 until marked full)
 * - partial without measurable progress = half credit, never identical to untouched.
 */
export function planItemCompletion(item: Pick<PlanItem, 'done' | 'status' | 'targetAmount' | 'progressAmount'> | null | undefined): number {
  if (!item) return 0;
  const status = planItemStatus(item);
  if (status === 'full') return 1;
  if (status === 'unread') return 0;
  const target = Number(item.targetAmount);
  const progress = Number(item.progressAmount);
  if (Number.isFinite(target) && target > 0 && Number.isFinite(progress) && progress >= 0) {
    return Math.min(0.95, Math.max(0.05, progress / target));
  }
  return 0.5;
}

export interface PlanProgressSummary {
  total: number;
  full: number;
  partial: number;
  unread: number;
  /** Weighted progress 0..100; partial work counts fairly. */
  percent: number;
  /** Planned minutes on the parts that carry an estimate. */
  plannedMinutes: number;
  /** Volume stats for parts with a target amount and the same unit. */
  targetAmount: number;
  doneAmount: number;
}

export function summarizePlanProgress(items: Array<PlanItem | null | undefined>): PlanProgressSummary {
  const valid = (items || []).filter(Boolean) as PlanItem[];
  const counts = countPlanStatuses(valid);
  let weight = 0;
  let plannedMinutes = 0;
  let targetAmount = 0;
  let doneAmount = 0;
  for (const item of valid) {
    weight += planItemCompletion(item);
    if (Number.isFinite(Number(item.plannedMinutes)) && Number(item.plannedMinutes) > 0) {
      plannedMinutes += Math.round(Number(item.plannedMinutes));
    }
    const target = Number(item.targetAmount);
    const progress = Number(item.progressAmount);
    if (Number.isFinite(target) && target > 0 && Number.isFinite(progress) && progress > 0) {
      targetAmount += target;
      doneAmount += planItemStatus(item) === 'full' ? target : Math.min(target, progress);
    }
  }
  return {
    total: valid.length,
    ...counts,
    percent: valid.length ? Math.round((weight / valid.length) * 100) : 0,
    plannedMinutes,
    targetAmount,
    doneAmount,
  };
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
    completed: rows.filter((row) => planItemStatus(row.item) === 'full').length,
  };
}

/** Move a planned item between days/positions without changing its id or metadata. */
export interface PlanMove {
  itemId: string;
  fromDay: string;
  fromIndex: number;
  toDay: string;
  toIndex: number;
}

/**
 * Move one part inside the virtual flattened columns. Returns updated canonical
 * plans for source and destination (one plan when both are the same day).
 */
export function movePlanItem(
  plans: DailyPlan[],
  move: PlanMove,
  options: { now?: number; idFactory: () => string; isHolidayDay?: (day: string) => boolean }
): DailyPlan[] {
  const now = options.now ?? Date.now();
  const sourceDay = normalizeStudyDay(move.fromDay);
  const targetDay = normalizeStudyDay(move.toDay);
  if (!sourceDay || !targetDay) return [];
  const grouped = groupPlansByDay(plans);
  const sourcePlans = getPlansForDay(grouped, sourceDay);
  const sourceRows = flattenPlanItems(sourcePlans);
  const sourceRow = sourceRows[move.fromIndex];
  if (!sourceRow) return [];
  // Prefer id lookup when provided (row index can shift by one render).
  const resolvedSource = move.itemId ? sourceRows.find((row) => row.item.id === move.itemId) : sourceRow;
  if (!resolvedSource) return [];
  const movedItem: PlanItem = { ...resolvedSource.plan.items[resolvedSource.index] };
  if (!movedItem.id) movedItem.id = options.idFactory();

  const touched = new Map<string, DailyPlan>();
  const tombstoneDuplicates = (dayIso: string, baseId: string) => {
    for (const plan of grouped.get(dayIso) || []) {
      if (plan.id === baseId) continue;
      touched.set(plan.id, { ...plan, deleted_at: now, updated_at: now });
    }
  };

  if (sourceDay === targetDay) {
    const remaining = flattenPlanItems(sourcePlans)
      .filter((row) => row.item.id !== movedItem.id && (row.plan.id !== resolvedSource.plan.id || row.index !== resolvedSource.index))
      .map((row) => ({ ...row.item }));
    const insertAt = Math.max(0, Math.min(remaining.length, move.toIndex));
    remaining.splice(insertAt, 0, movedItem);
    const base = sourcePlans[0];
    tombstoneDuplicates(sourceDay, base.id);
    touched.set(base.id, { ...base, day: sourceDay, items: remaining, updated_at: now });
    return [...touched.values()];
  }

  const sourceBase = sourcePlans[0];
  const sourceItemsAll = flattenPlanItems(sourcePlans)
    .filter((row) => row.item.id !== movedItem.id && (row.plan.id !== resolvedSource.plan.id || row.index !== resolvedSource.index))
    .map((row) => ({ ...row.item }));
  tombstoneDuplicates(sourceDay, sourceBase.id);
  touched.set(sourceBase.id, {
    ...sourceBase,
    day: sourceDay,
    items: sourceItemsAll,
    updated_at: now,
  });

  const targetPlans = getPlansForDay(grouped, targetDay);
  const targetRows = flattenPlanItems(targetPlans);
  const targetItems = targetRows
    .map((row) => ({ ...row.item }))
    .filter((item) => item.id !== movedItem.id);
  const insertAt = Math.max(0, Math.min(targetItems.length, move.toIndex));
  if (options.isHolidayDay?.(targetDay)) movedItem.holidayStudy = false;
  targetItems.splice(insertAt, 0, movedItem);
  const targetBase: DailyPlan = targetPlans[0] || {
    id: options.idFactory(),
    day: targetDay,
    wake_time: '',
    items: [],
    created_at: now,
    updated_at: now,
    device_id: 'client',
    deleted_at: null,
  };
  tombstoneDuplicates(targetDay, targetBase.id);
  touched.set(targetBase.id, {
    ...targetBase,
    day: targetDay,
    items: targetItems,
    updated_at: now,
  });
  return [...touched.values()];
}
