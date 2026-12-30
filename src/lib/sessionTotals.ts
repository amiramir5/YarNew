import type { Session } from '../types';

// Unscored test volume travels in the session note on older cloud schemas.
// Never convert it into correct, wrong or blank answers or add it twice.
export function testTotals(rows: Pick<Session, 'correct'|'wrong'|'blank'|'note'>[]) {
  let answered = 0, blank = 0, unscored = 0;
  for (const row of rows) {
    const attempts = (row.correct || 0) + (row.wrong || 0);
    answered += attempts;
    blank += row.blank || 0;
    if (!attempts && !row.blank) {
      const match = row.note?.match(/ · حجم بدون تفکیک: (\d+) تست(?= · |$)/);
      unscored += Number(match?.[1] || 0);
    }
  }
  return { answered, blank, unscored, total: answered + blank + unscored };
}
