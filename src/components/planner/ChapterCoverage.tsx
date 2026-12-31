import React from 'react';
import {ChevronDown} from 'lucide-react';
import type {ProgressEntry,Session} from '../../types';
import {chapterCoverage} from '../../lib/chapterCoverage';
import {chapterNumberFromCanonical} from '../../lib/chapterPosition';
import {getSubject} from '../../lib/constants';
import {faNum} from '../../lib/jalali';
import {playSound} from '../../lib/audio';

interface ChapterCoverageProps {
  subject: string;
  grade: string;
  entries: ProgressEntry[];
  sessions: Session[];
  day: string;
  skippedChapters?: string[];
  onToggleSkippedChapter?: (chapter: string) => void;
  soundEnabled?: boolean;
}

export function ChapterCoverage({
  subject, grade,
  entries,
  sessions,
  day,
  skippedChapters = [],
  onToggleSkippedChapter,
  soundEnabled = true,
}: ChapterCoverageProps) {
  const rows = React.useMemo(() => chapterCoverage(entries, sessions, day, skippedChapters),
    [entries, sessions, day, skippedChapters]).filter(row => row.subject === subject)
    .sort((a,b)=>Number(b.grade===grade)-Number(a.grade===grade));
  if (!rows.length) return null;

  return (
    <section aria-label="پیشرفت به تفکیک پایه">
      <div className="grid gap-2 lg:grid-cols-3 items-start">
        {rows.map((row) => {
          const bookTitle = getSubject(row.subject).name;
          const currentIndex = row.chapters.findIndex((chapter) => chapter === row.chapter);
          const currentNumber = row.known
            ? chapterNumberFromCanonical(row.chapter) ?? (currentIndex >= 0 ? currentIndex + 1 : null)
            : null;
          return (
            <article key={`${row.subject}-${row.grade}`} data-selected={row.grade===grade} className="p-3 rounded-xl space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-bold">
                <span className="min-w-0 truncate">
                  {bookTitle} <span className="text-[10px] font-semibold text-[var(--ink-muted)]">· {row.grade}</span>
                </span>
                <span className="chapter-percent shrink-0 tabular-nums">
                  {row.known ? `${faNum(row.percent)}٪` : 'ثبت نشده'}
                </span>
              </div>

              {row.known ? (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="chapter-pill is-current">
                    فصل {faNum(currentNumber ?? 0)} از {faNum(row.total)}
                  </span>
                  {row.goftarNumber && row.goftarTotal > 0 && (
                    <span className="chapter-pill">
                      گفتار {faNum(Math.min(row.goftarTotal, Math.max(1, row.goftarNumber)))} از {faNum(row.goftarTotal)}
                    </span>
                  )}
                </div>
              ) : null}

              <div className="chapter-track" aria-hidden="true">
                {row.chapters.map(ch => <span key={ch} className={row.skippedChapters.includes(ch)?'skipped':ch===row.chapter?'current':row.readChapters.includes(ch)?'read':''}/>)}
              </div>
              {row.known && <>
              <p className="text-[11px] text-[var(--ink-muted)] leading-5">
                {faNum(row.completed)} از {faNum(row.total)} فصل خوانده‌شده · {faNum(row.remaining)} فصل باقی‌مانده
                {row.skippedChapters.length > 0 && ` · ${faNum(row.skippedChapters.length)} جاافتاده`}
              </p>
              </>}
              {onToggleSkippedChapter && (
                <details className="yar-details pt-1 border-t border-[var(--border-hairline)]">
                  <summary className="text-[11px] font-bold text-[var(--accent-ink)] py-1.5 min-h-10">
                    <span className="yar-summary-main">
                      <span>فصل‌ها و جاافتاده‌ها ({faNum(row.skippedChapters.length)})</span>
                    </span>
                    <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
                  </summary>
                  <div className="mt-1.5 space-y-1 pr-0.5">
                    <p className="text-xs leading-6">روی فصل بزن تا از برآورد کم شود یا دوباره حساب شود.</p>
                    {row.chapters.map((chapter, index) => {
                      const isSkipped = row.skippedChapters.includes(chapter);
                      const isCurrent = row.chapter === chapter;
                      const isRead = row.readChapters.includes(chapter);
                      const number = chapterNumberFromCanonical(chapter) ?? index + 1;
                      const state = isSkipped
                          ? 'جاافتاده'
                        : isCurrent
                          ? row.goftarNumber
                            ? 'در حال مطالعه'
                            : 'فصل جاری'
                          : isRead
                            ? 'خوانده‌شده'
                            : 'خوانده‌نشده';
                      return (
                        <button
                          key={chapter}
                          type="button"
                          onClick={() => {
                            playSound('tap', soundEnabled);
                            onToggleSkippedChapter(chapter);
                          }}
                          aria-pressed={isSkipped}
                          title={isSkipped ? `فصل ${faNum(number)} — برگرداندن به برنامه` : `فصل ${faNum(number)} — اسکیپ برای بعد`}
                          className={`w-full flex items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-right text-[10px] leading-5 transition-colors cursor-pointer ${
                            isSkipped
                              ? 'border-amber-300/70 bg-amber-50/60 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                              : isCurrent
                                ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                                : isRead
                                  ? 'border-emerald-200/70 bg-emerald-50/50 dark:bg-emerald-950/20 text-[var(--ink-secondary)]'
                                  : 'border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-muted)]'
                          }`}
                        >
                          <span className="min-w-0 font-extrabold">{chapter}</span>
                          <span className="shrink-0 font-bold">{state}</span>
                        </button>
                      );
                    })}
                  </div>
                </details>
              )}
            </article>
          );
        })}
      </div>
      <p className="mt-2 text-[11px] text-[var(--ink-secondary)] leading-5">درصدها برآوردند؛ فصل‌های قبل از دورترین ثبت هم حساب می‌شوند، مگر آن‌ها را جاافتاده علامت بزنی.</p>
    </section>
  );
}
