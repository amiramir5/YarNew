import type { DailyPlan, ProgressEntry, Session } from '../types';
import { addDays, normalizeStudyDay } from './jalali';
import { getSubject } from './constants';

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

export function sessionReview(session: Session, plans: DailyPlan[], now = Date.now()): DailyPlan | null {
  const day = normalizeStudyDay(session.day);
  if (!day || session.deleted_at || !Number.isFinite(session.seconds) || session.seconds <= 0 || !session.chapter?.trim() && !session.goftar?.trim() && !session.note?.trim()) return null;
  const reviewDay = addDays(day, 7);
  const existing = plans.find(p => !p.deleted_at && normalizeStudyDay(p.day) === reviewDay);
  const itemId = `session-review-${session.id}`;
  if (existing?.items.some(item => item.id === itemId)) return null;
  const topic = [session.chapter, session.goftar && !session.chapter?.includes(session.goftar) ? session.goftar : '', session.note].filter(Boolean).join(' · ');
  return {
    ...(existing || { id: `review-day-${reviewDay}`, day: reviewDay, wake_time: '06:00', items: [], created_at: now, device_id: 'client', deleted_at: null }),
    updated_at: now,
    items: [...(existing?.items || []), { id: itemId, text: `مرور هفتگی ${getSubject(session.subject).name} — ${topic}`, done: false }],
  };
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
