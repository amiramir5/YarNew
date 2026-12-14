import type {ProgressEntry,Session} from '../types';
import {SUBJECT_CHAPTERS,getChapterGrade,getGoftarsForChapter,type ChapterGrade} from './constants';
import {sessionProgress} from './studyWorkflow';
import {normalizeStudyDay} from './jalali';
import {
  chapterNumberFromCanonical,
  extractGrade,
  findChapterIndex,
  normalizePositionText,
  parseChapterPosition,
} from './chapterPosition';

export interface ChapterCoverageRow {
  subject: string;
  grade: ChapterGrade;
  total: number;
  chapters: string[];
  readChapters: string[];
  skippedChapters: string[];
  chapter: string;
  currentGoftar: string;
  goftarNumber: number | null;
  goftarTotal: number;
  note: string;
  percent: number;
  completed: number;
  remaining: number;
  known: boolean;
}

function sameChapter(a: string, b: string): boolean {
  return normalizePositionText(a) === normalizePositionText(b);
}

function explicitRecordGrade(record: ProgressEntry): ChapterGrade | null {
  return parseChapterPosition(record.chapter, record.note).grade;
}

function completionFraction(chapter: string, goftarNumber: number | null): number {
  const goftars = getGoftarsForChapter(chapter);
  if (!goftars.length || !goftarNumber) return 1;
  return Math.min(goftars.length, Math.max(1, goftarNumber)) / goftars.length;
}

/**
 * Estimates "how far into this book have I read", not mastery. Every chapter
 * before the furthest recorded position counts as read, except chapters the
 * student explicitly marked as skipped. The current chapter counts fully when
 * no goftar is recorded, and proportionally when a goftar is recorded.
 */
export function chapterCoverage(
  entries: ProgressEntry[],
  sessions: Session[],
  throughDay: string,
  skipped: string[] = []
): ChapterCoverageRow[] {
  const through = normalizeStudyDay(throughDay);
  const skippedSet = new Set((skipped || []).map(normalizePositionText).filter(Boolean));
  const derived = sessions
    .map((session) => {
      const record = sessionProgress(session);
      if (!record) return null;
      // ProgressEntry has no book field, so carry the session book grade in the
      // derived copy only. The saved session's own chapter label stays intact.
      const grade = extractGrade(
        [session.book, session.chapter, session.goftar, session.note].filter(Boolean).join(' ')
      );
      return grade && !parseChapterPosition(record.chapter, record.note).grade
        ? { ...record, chapter: `${grade}: ${record.chapter}` }
        : record;
    })
    .filter((e): e is ProgressEntry => !!e);
  const records = [
    ...entries.filter((e) => !e.id.startsWith('session-progress-')),
    ...derived,
  ]
    .filter((e) => !e.deleted_at && normalizeStudyDay(e.day) && normalizeStudyDay(e.day) <= through)
    .sort(
      (a, b) =>
        normalizeStudyDay(b.day).localeCompare(normalizeStudyDay(a.day)) ||
        b.updated_at - a.updated_at
    );

  return Object.entries(SUBJECT_CHAPTERS).flatMap(([subject, allChapters]) => {
    const grades = (['دهم', 'یازدهم', 'دوازدهم'] as const)
      .map((grade) => ({
        grade,
        book: allChapters.filter((chapter) => getChapterGrade(chapter) === grade),
      }))
      .filter(({ book }) => book.length > 0);
    if (!grades.length) return [];

    const subjectRecords = records.filter((record) => record.subject === subject);
    const onlyGrade = grades.length === 1 ? grades[0].grade : null;

    return grades.map(({ grade, book }) => {
      const canonicalFor = (record: ProgressEntry) => {
        const text = [record.chapter, record.note].filter(Boolean).join(' ');
        const explicitGrade = explicitRecordGrade(record);
        if (explicitGrade && explicitGrade !== grade) return null;
        const directMatch = book.find((chapter) => sameChapter(chapter, record.chapter));
        if (directMatch) return directMatch;
        if (!explicitGrade && !onlyGrade) return null;
        const index = findChapterIndex(book, text);
        return index >= 0 ? book[index] : null;
      };

      let bestIndex = -1;
      let bestFraction = 0;
      let bestGoftar: number | null = null;
      let bestRecord: ProgressEntry | null = null;

      for (const record of subjectRecords) {
        const chapter = canonicalFor(record);
        if (!chapter) continue;
        const index = book.findIndex((item) => item === chapter);
        if (index < 0) continue;
        const goftarNumber = parseChapterPosition(record.chapter, record.note).goftar;
        const fraction = completionFraction(chapter, goftarNumber);
        if (
          index > bestIndex ||
          (index === bestIndex && fraction > bestFraction) ||
          (index === bestIndex && fraction === bestFraction && bestRecord && normalizeStudyDay(record.day) >= normalizeStudyDay(bestRecord.day))
        ) {
          bestIndex = index;
          bestFraction = fraction;
          bestGoftar = goftarNumber;
          bestRecord = record;
        }
      }

      const known = bestIndex >= 0;
      const chapter = known ? book[bestIndex] : '';
      const skippedChapters = book.filter((item) => skippedSet.has(normalizePositionText(item)));
      const currentSkipped = known && skippedSet.has(normalizePositionText(chapter));
      const readBefore = known
        ? book.slice(0, bestIndex).filter((item) => !skippedSet.has(normalizePositionText(item)))
        : [];
      const currentComplete = known && !currentSkipped && bestFraction >= 1;
      const readChapters = currentComplete ? [...readBefore, chapter] : readBefore;
      const completed = readChapters.length;
      const fraction = known && !currentSkipped ? bestFraction : 0;
      const percent = known ? Math.round(((readBefore.length + fraction) / book.length) * 100) : 0;
      const goftars = known ? getGoftarsForChapter(chapter) : [];
      const goftarTotal = goftars.length;
      const currentGoftar =
        bestGoftar && goftarTotal
          ? goftars[Math.min(goftarTotal, Math.max(1, bestGoftar)) - 1]
          : '';

      return {
        subject,
        grade,
        total: book.length,
        chapters: book,
        readChapters,
        skippedChapters,
        chapter,
        currentGoftar,
        goftarNumber: bestGoftar,
        goftarTotal,
        note: bestRecord?.note || '',
        percent,
        completed,
        remaining: Math.max(0, book.length - completed),
        known,
      };
    });
  }).filter((row) => row.total > 0);
}

/** Compact chapter title for the skip manager (keeps the full string for saving). */
export function chapterShortTitle(chapter: string): string {
  const number = chapterNumberFromCanonical(chapter);
  const withoutGrade = chapter.replace(/^(دهم|یازدهم|دوازدهم)\s*[:：]\s*/, '');
  return number ? `فصل ${number} · ${withoutGrade.replace(/^فصل\s*[0-9۰-۹]+\s*[—\-:]\s*/, '')}` : withoutGrade;
}
