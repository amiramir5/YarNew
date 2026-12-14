import type { ChapterGrade } from './constants';
import { getChapterGrade } from './constants';

const ORDINALS: Record<string, number> = {
  اول: 1,
  یکم: 1,
  یک: 1,
  دوم: 2,
  دومین: 2,
  دو: 2,
  سوم: 3,
  سومین: 3,
  سه: 3,
  چهارم: 4,
  چهارمین: 4,
  چهار: 4,
  پنجم: 5,
  پنجمین: 5,
  پنج: 5,
  ششم: 6,
  ششمین: 6,
  شش: 6,
  هفتم: 7,
  هفت: 7,
  هشتم: 8,
  هشت: 8,
  نهم: 9,
  نه: 9,
  دهم: 10,
  دهمین: 10,
  ده: 10,
  یازدهم: 11,
  دوازدهم: 12,
};

const ORDINAL_PATTERN = Object.keys(ORDINALS)
  .sort((a, b) => b.length - a.length)
  .join('|');

export interface ChapterPosition {
  grade: ChapterGrade | null;
  chapter: number | null;
  goftar: number | null;
}

/** Convert Persian/Arabic digits to Latin digits without touching the rest. */
export function toLatinDigits(value: string): string {
  return String(value || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

/** Normalized text used only for tolerant comparisons, never for display. */
export function normalizePositionText(value?: string): string {
  return toLatinDigits(value || '')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractGrade(value?: string): ChapterGrade | null {
  const text = normalizePositionText(value);
  // A grade is only a grade when it labels a book: `دوازدهم:`, `زیست ۳
  // (دوازدهم)`, `زیست دوازدهم`, or a standalone leading grade. This avoids
  // reading `فصل دهم` (chapter ten) as the tenth grade.
  const bookGrade = text.match(
    /(?:^|[\s،:(])(دوازدهم|یازدهم|دهم)\s*[:：)]|(?:زیست(?:\u200cشناسی)?|شیمی|فیزیک|ریاضی|هندسه|گسسته|آمار)\s*[0-9]?\s*[\(\[]?\s*(دوازدهم|یازدهم|دهم)/
  );
  if (bookGrade) return (bookGrade[2] || bookGrade[1]) as ChapterGrade;
  const leading = text.match(/^(دوازدهم|یازدهم|دهم)(?:\s|$)/);
  return leading ? (leading[1] as ChapterGrade) : null;
}

function numberAfterLabel(text: string, labels: string): number | null {
  const match = text.match(
    new RegExp(
      `(?:^|[\\s،,:()·\\-—])(?:${labels})\\s*[.:\\-]?\\s*(\\d{1,2}|${ORDINAL_PATTERN})`,
      'u'
    )
  );
  if (!match) return null;
  const token = match[1];
  const numeric = Number(toLatinDigits(token));
  if (Number.isFinite(numeric) && numeric > 0) return numeric;
  return ORDINALS[token] ?? null;
}

/**
 * Understands both canonical chapter labels and the shorthand students type:
 * `ف1`, `فصل ۴`, `گ3 ف4`, `گفتار سوم فصل چهارم`, `زیست دوازدهم گ۲ ف۴`.
 */
export function parseChapterPosition(...values: Array<string | undefined | null>): ChapterPosition {
  const text = normalizePositionText(values.filter(Boolean).join(' '));
  if (!text) return { grade: null, chapter: null, goftar: null };
  return {
    grade: extractGrade(text),
    chapter: numberAfterLabel(text, 'فصل|ف'),
    goftar: numberAfterLabel(text, 'گفتار|گ'),
  };
}

export function looksLikeChapterPosition(value?: string): boolean {
  const parsed = parseChapterPosition(value);
  return parsed.chapter !== null || parsed.goftar !== null;
}

export function chapterNumberFromCanonical(chapter: string): number | null {
  return parseChapterPosition(chapter).chapter;
}

/**
 * Finds a chapter in a specific book using exact text first, then the chapter
 * number. This is what keeps `ف1` and `گ3 ف4` attached to the right grade book.
 */
export function findChapterIndex(book: string[], rawValue?: string): number {
  if (!rawValue) return -1;
  const normalized = normalizePositionText(rawValue);
  if (!normalized) return -1;
  const exact = book.findIndex((chapter) => normalizePositionText(chapter) === normalized);
  if (exact >= 0) return exact;

  const position = parseChapterPosition(rawValue);
  if (position.chapter !== null) {
    const candidates = position.grade
      ? book.filter((chapter) => getChapterGrade(chapter) === position.grade)
      : book;
    const byNumber = candidates.findIndex((chapter) => chapterNumberFromCanonical(chapter) === position.chapter);
    if (byNumber >= 0) {
      const target = candidates[byNumber];
      return book.findIndex((chapter) => chapter === target);
    }
  }

  const partialBook = position.grade
    ? book.filter((chapter) => getChapterGrade(chapter) === position.grade)
    : book;
  const partial = partialBook
    .map((chapter) => ({ chapter: normalizePositionText(chapter), index: book.indexOf(chapter) }))
    .filter(({ chapter }) => chapter.includes(normalized) || normalized.includes(chapter))
    .sort((a, b) => b.chapter.length - a.chapter.length)[0];
  return partial ? partial.index : -1;
}
