import type { Session } from '../types';

// Existing sessions tables have no start column. Keep the timestamp in a
// transport-only suffix, stripped on both owner and partner reads.
export function cloudSessionNote(s: Session) {
  const first = s.first_started_at;
  const note = s.note || '';
  return first && Number.isSafeInteger(first) && first > 0 && first <= s.created_at
    ? `${note}\n[yar-start:${first}]` : note;
}

export function readSessionWindow(s: Session): Session {
  const match = /\n\[yar-start:(\d{13})\]$/.exec(s.note || '');
  if (!match || +match[1] > s.created_at) return s;
  return { ...s, first_started_at: +match[1], note: s.note.slice(0, match.index) };
}
