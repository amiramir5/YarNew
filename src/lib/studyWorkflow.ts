import type { DailyPlan, PlanItem, ProgressEntry, Session } from '../types';
import { addDays, faNum, normalizeStudyDay } from './jalali';
import { getSubject } from './constants';
import { parseChapterPosition } from './chapterPosition';
import { planItemStatus } from './planMerge';

const REVIEW_PREFIX = 'مرور هفتگی ';

interface ReviewPosition {
  grade: string | null;
  chapter: number | null;
  goftar: number | null;
}

/** Recorded study, rather than an intended schedule, is the source of truth. */
export function sessionProgress(session: Session): ProgressEntry | null {
  if (session.deleted_at || !Number.isFinite(session.seconds) || session.seconds <= 0 || !normalizeStudyDay(session.day) || !(session.chapter || session.goftar || session.note)?.trim()) return null;
  return {
    id: `session-progress-${session.id}`, created_at: session.created_at,
    updated_at: session.updated_at, deleted_at: null, device_id: session.device_id,
    day: session.day, subject: session.subject, chapter: session.chapter || session.goftar || 'مطالعهٔ ثبت‌شده',
    note: [session.goftar && !session.chapter?.includes(session.goftar) ? session.goftar : '', session.note].filter(Boolean).join(' · '),
  };
}

function isReviewDone(item: PlanItem): boolean {
  return planItemStatus(item) === 'full';
}

function reviewSubjectOf(text: string): string | null {
  if (!text.startsWith(REVIEW_PREFIX)) return null;
  const rest = text.slice(REVIEW_PREFIX.length);
  const dash = rest.indexOf(' — ');
  return (dash >= 0 ? rest.slice(0, dash) : rest).trim() || null;
}

function reviewTailOf(text: string): string {
  const rest = text.startsWith(REVIEW_PREFIX) ? text.slice(REVIEW_PREFIX.length) : text;
  const dash = rest.indexOf(' — ');
  return dash >= 0 ? rest.slice(dash + 3) : '';
}

function positionFromValues(...values: Array<string | undefined | null>): ReviewPosition | null {
  const position = parseChapterPosition(...values);
  if (position.chapter === null && position.goftar === null) return null;
  return position;
}

function reviewPositionsOf(text: string): ReviewPosition | null {
  return positionFromValues(reviewTailOf(text));
}

/** Compact review title: numbers only (`ف۳ گ۲`), no chapter/goftar names or notes. */
function formatReviewTitle(subjectName: string, positions: ReviewPosition[]): string {
  const byNumbers = new Map<string, { grade: string | null; chapter: number; goftar: number }>();
  for (const position of positions) {
    const numbers = [
      position.chapter !== null ? `ف${faNum(position.chapter)}` : '',
      position.goftar !== null ? `گ${faNum(position.goftar)}` : '',
    ].filter(Boolean).join(' ');
    if (!numbers) continue;
    const current = byNumbers.get(numbers);
    if (!current || (!current.grade && position.grade)) {
      byNumbers.set(numbers, {
        grade: current?.grade || position.grade,
        chapter: position.chapter ?? Number.MAX_SAFE_INTEGER,
        goftar: position.goftar ?? Number.MAX_SAFE_INTEGER,
      });
    }
  }
  const ordered = [...byNumbers.entries()].sort((a, b) => a[1].chapter - b[1].chapter || a[1].goftar - b[1].goftar);
  const groups = new Map<string, string[]>();
  for (const [numbers, meta] of ordered) {
    const key = meta.grade || '';
    groups.set(key, [...(groups.get(key) || []), numbers]);
  }
  const parts: string[] = [];
  for (const [grade, numbers] of groups) {
    const shown = numbers.slice(0, 3);
    const extra = numbers.length - shown.length;
    parts.push(`${grade ? `${grade} ` : ''}${shown.join('، ')}${extra > 0 ? ` +${faNum(extra)}` : ''}`);
  }
  return `${REVIEW_PREFIX}${subjectName}${parts.length ? ` — ${parts.join(' · ')}` : ''}`;
}

function sameItem(a: PlanItem, b: PlanItem): boolean {
  return a.id === b.id && a.text === b.text && !!a.done === !!b.done && (a.status || '') === (b.status || '') && (a.pathId || '') === (b.pathId || '');
}

function sameItems(a: PlanItem[], b: PlanItem[]): boolean {
  return a.length === b.length && a.every((item, index) => sameItem(item, b[index]));
}

/**
 * Keeps one undone review item per subject per review day. Every extra session
 * of the same subject folds its numeric position into that item instead of
 * creating another box, while completed reviews stay untouched as history.
 */
function consolidateSubject(
  items: PlanItem[],
  subjectName: string,
  extra: ReviewPosition[],
  fallbackId: string
): { items: PlanItem[]; changed: boolean } {
  const undoneIndexes: number[] = [];
  items.forEach((item, index) => {
    if (!isReviewDone(item) && reviewSubjectOf(item.text) === subjectName) undoneIndexes.push(index);
  });
  const doneItems = items.filter((item) => isReviewDone(item) && reviewSubjectOf(item.text) === subjectName);

  if (undoneIndexes.length === 0) {
    if (extra.length === 0) return { items, changed: false };
    const title = formatReviewTitle(subjectName, extra);
    if (doneItems.some((item) => item.text === title)) return { items, changed: false };
    return {
      items: [...items, { id: fallbackId, text: title, done: false, status: 'unread' }],
      changed: true,
    };
  }

  const positions: ReviewPosition[] = [...extra];
  for (const index of undoneIndexes) {
    const position = reviewPositionsOf(items[index].text);
    if (position) positions.push(position);
  }
  const title = formatReviewTitle(subjectName, positions);
  const firstIndex = undoneIndexes[0];
  const first = items[firstIndex];
  const merged: PlanItem = {
    ...first,
    id: first.id || fallbackId,
    text: title,
    done: false,
    status: 'unread',
  };
  const drop = new Set(undoneIndexes.slice(1));
  const nextItems = items.flatMap((item, index) => {
    if (index === firstIndex) return [merged];
    if (drop.has(index)) return [];
    return [item];
  });
  return { items: nextItems, changed: !sameItems(items, nextItems) };
}

export function sessionReview(session: Session, plans: DailyPlan[], now = Date.now()): DailyPlan | null {
  const day = normalizeStudyDay(session.day);
  if (!day || session.deleted_at || !Number.isFinite(session.seconds) || session.seconds <= 0 || !session.chapter?.trim() && !session.goftar?.trim() && !session.note?.trim()) return null;
  const reviewDay = addDays(day, 7);
  const existing = plans.find(p => !p.deleted_at && normalizeStudyDay(p.day) === reviewDay);
  const subjectName = getSubject(session.subject).name;
  const position = positionFromValues(session.book, session.chapter, session.goftar);
  const fallbackId = `session-review-${reviewDay}-${session.subject}`;
  const result = consolidateSubject(existing?.items || [], subjectName, position ? [position] : [], fallbackId);
  if (existing && !result.changed) return null;

  if (existing) {
    return { ...existing, updated_at: now, items: result.items };
  }
  if (result.items.length === 0) return null;
  return {
    id: `review-day-${reviewDay}`,
    day: reviewDay,
    wake_time: '05:00',
    items: result.items,
    created_at: now,
    updated_at: now,
    device_id: 'client',
    deleted_at: null,
  };
}

/** One-time cleanup for review days created before reviews merged per subject. */
export function cleanupReviewPlans(plans: DailyPlan[], now = Date.now()): DailyPlan[] {
  let anyChanged = false;
  const next = plans.map((plan) => {
    if (plan.deleted_at || !Array.isArray(plan.items) || plan.items.length === 0) return plan;
    const subjects = [
      ...new Set(
        plan.items
          .map((item) => (!isReviewDone(item) ? reviewSubjectOf(item.text) : null))
          .filter((name): name is string => !!name)
      ),
    ];
    if (subjects.length === 0) return plan;
    let items = plan.items;
    let changed = false;
    for (const subjectName of subjects) {
      const result = consolidateSubject(items, subjectName, [], `session-review-${normalizeStudyDay(plan.day)}-${subjectName}`);
      if (result.changed) {
        items = result.items;
        changed = true;
      }
    }
    if (!changed) return plan;
    anyChanged = true;
    return { ...plan, items, updated_at: now };
  });
  return anyChanged ? next : plans;
}

export function latestSubjectProgress(entries: ProgressEntry[], sessions: Session[], throughDay: string) {
  const map = new Map<string, ProgressEntry>();
  const through = normalizeStudyDay(throughDay);
  // Derived entries are regenerated from their source, so a deleted/edited
  // session cannot leave a stale "latest topic" behind.
  const candidates = [...entries.filter(entry => !entry.id.startsWith('session-progress-')), ...sessions.map(sessionProgress).filter((p): p is ProgressEntry => !!p)];
  for (const entry of candidates) {
    const day = normalizeStudyDay(entry.day);
    if (entry.deleted_at || !day || (through && day > through)) continue;
    const old = map.get(entry.subject);
    const oldDay = old ? normalizeStudyDay(old.day) : '';
    if (!old || day > oldDay || day === oldDay && entry.updated_at > old.updated_at) map.set(entry.subject, entry);
  }
  return [...map.values()].sort((a, b) => normalizeStudyDay(b.day).localeCompare(normalizeStudyDay(a.day)) || b.updated_at - a.updated_at);
}

export function studyHabitAdvice(sessions: Session[]) {
  const recent = sessions.filter(s => !s.deleted_at && s.seconds >= 300).slice().sort((a,b) => b.created_at-a.created_at).slice(0, 40);
  if (recent.length < 3) return 'برای شناخت ساعت‌های معمول مطالعه، دست‌کم سه پارت ثبت کن.';
  const buckets = new Map<number, number>();
  for (const session of recent) {
    const hour = new Date(session.created_at - session.seconds * 1000).getHours();
    buckets.set(hour, (buckets.get(hour) || 0) + session.seconds);
  }
  const hour = [...buckets].sort((a,b) => b[1]-a[1])[0][0];
  return `بیشترین مطالعهٔ ثبت‌شده‌ات حوالی ساعت ${hour} شروع شده؛ یک مرور کوتاه قبل از آن بگذار. فاصله‌های بدون ثبت الزاماً زمان تلف‌شده نیستند؛ خواب و استراحت را هم در نظر بگیر.`;
}
