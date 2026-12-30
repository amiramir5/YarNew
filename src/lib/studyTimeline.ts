import type { Session } from '../types';
import { getSubject } from './constants';
import { toPersianDigits } from '../utils/persian';

/** Rest durations below five minutes are blended into the study flow. */
export const REST_SHORT_MS = 5 * 60 * 1000;
/** Rest durations of fifteen minutes or more become pale neutral blocks. */
export const REST_LONG_MS = 15 * 60 * 1000;

/** Dedicated timeline palette requested by the student (does not alter global subject colors). */
export const TIMELINE_SUBJECT_COLORS: Record<string, string> = {
  bio: '#10b981', // green
  chem: '#3b82f6', // blue
  phy: '#f59e0b', // yellow / amber
  math: '#ef4444', // red
};

export type TimelineRestKind = 'short' | 'medium' | 'long';

export interface StudyTimelineStudyItem {
  kind: 'study';
  id: string;
  session: Session;
  start: number;
  end: number;
  durationMs: number;
  subjectColor: string;
}

export interface StudyTimelineRestItem {
  kind: 'rest';
  id: string;
  start: number;
  end: number;
  durationMs: number;
  restKind: TimelineRestKind;
  ongoing: boolean;
  beforeSubject?: string;
  afterSubject?: string;
  beforeColor?: string;
  afterColor?: string;
}

export type StudyTimelineItem = StudyTimelineStudyItem | StudyTimelineRestItem;

export interface BuildStudyTimelineOptions {
  now?: number;
  /** Add a live trailing rest block from the last session until `now`. */
  ongoing?: boolean;
}

export function getTimelineSubjectColor(subjectId: string): string {
  return TIMELINE_SUBJECT_COLORS[subjectId] || getSubject(subjectId).color || '#6366f1';
}

export function classifyRestDuration(durationMs: number): TimelineRestKind {
  if (durationMs < REST_SHORT_MS) return 'short';
  if (durationMs >= REST_LONG_MS) return 'long';
  return 'medium';
}

/**
 * Short rests (under five minutes) resume immediately without asking the
 * student what they were doing. Breaks of five minutes or more still prompt.
 */
export function shouldAskRestReason(
  restStartedAt: number | null | undefined,
  now: number = Date.now()
): boolean {
  const startedAt = Number(restStartedAt);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return false;
  return Math.max(0, now - startedAt) >= REST_SHORT_MS;
}

function makeRestItem(
  start: number,
  end: number,
  beforeSubject: string | undefined,
  afterSubject: string | undefined,
  ongoing: boolean
): StudyTimelineRestItem {
  const durationMs = Math.max(0, end - start);
  return {
    kind: 'rest',
    id: `rest-${start}-${end}-${ongoing ? 'live' : 'gap'}`,
    start,
    end,
    durationMs,
    restKind: classifyRestDuration(durationMs),
    ongoing,
    beforeSubject,
    afterSubject,
    beforeColor: beforeSubject ? getTimelineSubjectColor(beforeSubject) : undefined,
    afterColor: afterSubject ? getTimelineSubjectColor(afterSubject) : undefined,
  };
}

/**
 * Build one chronological day timeline from study sessions. Session.created_at
 * is the end; only legacy sessions need start inferred from net duration.
 */
export function buildStudyTimeline(
  sessions: Session[] | null | undefined,
  options: BuildStudyTimelineOptions = {}
): StudyTimelineItem[] {
  const rows = (Array.isArray(sessions) ? sessions : [])
    .filter((s) => {
      if (!s || s.deleted_at) return false;
      const seconds = Number(s.seconds);
      const endedAt = Number(s.created_at);
      return Number.isFinite(seconds) && seconds > 0 && Number.isFinite(endedAt) && endedAt > 0;
    })
    .map((session) => {
      const end = Number(session.created_at);
      const durationMs = Math.max(0, Number(session.seconds) * 1000);
      const first = session.first_started_at;
      return { session, start: first && first > 0 && first <= end ? first : end - durationMs, end, durationMs };
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const items: StudyTimelineItem[] = [];
  let previousEnd: number | null = null;
  let previousSubject: string | undefined;

  for (const row of rows) {
    if (previousEnd !== null && row.start > previousEnd) {
      items.push(makeRestItem(previousEnd, row.start, previousSubject, row.session.subject, false));
    }
    items.push({
      kind: 'study',
      id: row.session.id,
      session: row.session,
      start: row.start,
      end: row.end,
      durationMs: row.durationMs,
      subjectColor: getTimelineSubjectColor(row.session.subject),
    });
    previousEnd = previousEnd === null ? row.end : Math.max(previousEnd, row.end);
    previousSubject = row.session.subject;
  }

  const now = Number(options.now);
  if (previousEnd !== null && options.ongoing && Number.isFinite(now) && now > previousEnd) {
    items.push(makeRestItem(previousEnd, now, previousSubject, undefined, true));
  }

  return items;
}

/** Persian clock used for the home companion's live rest duration, e.g. ۱:۳۰:۴۵. */
export function formatRestClock(ms: number): string {
  const total = Math.max(0, Math.floor((Number.isFinite(Number(ms)) ? Number(ms) : 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return `${toPersianDigits(hours)}:${toPersianDigits(String(minutes).padStart(2, '0'))}:${toPersianDigits(String(seconds).padStart(2, '0'))}`;
}

export function formatRestDuration(ms: number): string {
  const totalSeconds = Math.max(0, Math.round((Number.isFinite(Number(ms)) ? Number(ms) : 0) / 1000));
  if (totalSeconds < 60) return `${toPersianDigits(totalSeconds)} ثانیه`;
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 60) return `${toPersianDigits(totalMinutes)} دقیقه`;
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0
    ? `${toPersianDigits(hours)} ساعت و ${toPersianDigits(minutes)} دقیقه`
    : `${toPersianDigits(hours)} ساعت`;
}
