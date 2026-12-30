import { normalizeStudyDay } from './jalali';

/** Compare legacy timestamp/day forms consistently when adding AND removing. */
export function toggleDayOff(days: string[] | undefined, day: string): string[] {
  const normalized = normalizeStudyDay(day);
  const current = [...new Set((Array.isArray(days) ? days : []).map(normalizeStudyDay).filter(Boolean))];
  if (!normalized) return current;
  return current.includes(normalized) ? current.filter(value => value !== normalized) : [...current, normalized];
}
