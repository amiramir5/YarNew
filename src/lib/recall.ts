import { LEITNER_DAYS } from './constants';
import { addDays } from './jalali';

export type Grade = boolean | 'hard';
export function gradeCard(box: number, grade: Grade, today: string) {
  const current = Math.min(5, Math.max(1, Number.isFinite(box) ? Math.floor(box) : 1));
  const next = grade === 'hard' ? current : grade ? Math.min(5, current + 1) : 1;
  const interval = grade === 'hard' ? 1 : LEITNER_DAYS[next - 1];
  return {box: next, interval, day: addDays(today, interval)};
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
