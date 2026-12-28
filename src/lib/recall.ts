import { LEITNER_DAYS } from './constants';
import { addDays, normalizeStudyDay, studyDayKey } from './jalali';
import type { MistakeCard } from '../types';

export type Grade = boolean | 'hard';

export function reviewedToday(cards: MistakeCard[], today: string) {
  return cards.filter(card => {
    // A restored archive card can be due again on the day it was completed.
    if (card.deleted_at || (!isArchivedCard(card) && normalizeStudyDay(card.next_review) <= today)) return false;
    return card.history?.some(entry => Number.isFinite(entry?.ts) && studyDayKey(new Date(entry.ts)) === today);
  }).length;
}

/** Sentinel box stored on cards whose 5th review was completed successfully. */
export const LEITNER_ARCHIVE_BOX = 6;
export function isArchivedBox(box: number | null | undefined) {
  return Number(box) === LEITNER_ARCHIVE_BOX;
}
export function isArchivedCard(card: { box?: number | null } | null | undefined) {
  return Boolean(card) && isArchivedBox(card?.box);
}

export function archiveTimestamp(card: MistakeCard) {
  const history = card.history || [];
  for (let i = history.length - 1; i >= 0; i--) {
    if (isArchivedBox(history[i]?.box) && history[i]?.ts) return history[i].ts;
  }
  return card.updated_at || card.created_at;
}

export function gradeCard(box: number, grade: Grade, today: string) {
  const current = Math.min(5, Math.max(1, Number.isFinite(box) ? Math.floor(box) : 1));
  const next = grade === 'hard' ? current : grade ? Math.min(5, current + 1) : 1;
  const interval = grade === 'hard' ? 1 : LEITNER_DAYS[next - 1];
  return {box: next, interval, day: addDays(today, interval)};
}

/**
 * Applies a review result. Succeeding on the 5th review archives the card
 * instead of keeping it due forever; all other outcomes keep the classic
 * spaced-repetition behaviour.
 */
export function reviewCard(box: number, grade: Grade, today: string) {
  const current = Math.min(5, Math.max(1, Number.isFinite(box) ? Math.floor(box) : 1));
  if (current === 5 && grade === true) {
    return {box: LEITNER_ARCHIVE_BOX, interval: 0, day: '', archived: true as const};
  }
  return {...gradeCard(current, grade, today), archived: false as const};
}

// Plain text keeps both sides readable in older clients, exports and editors.
export const answerMarker = '\nپاسخ کارت:\n';
export function needsAnswer(text: string) {
  return text.includes(answerMarker) || /\{\{[^{}]+\}\}/.test(text);
}
export function recallSides(text: string, title: string) {
  const [question, ...answer] = text.split(answerMarker);
  const masked = question.replace(/\{\{([^{}]+)\}\}/g, '…');
  const cloze = masked !== question;
  const solution = question.replace(/\{\{([^{}]+)\}\}/g, '$1');
  return {front: cloze || answer.length ? masked : title,
    back: [cloze || !answer.length ? solution : '', answer.join(answerMarker)].filter(Boolean).join('\n')};
}
