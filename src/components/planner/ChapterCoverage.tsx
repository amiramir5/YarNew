import React from 'react';
import {ChevronDown} from 'lucide-react';
import type {ProgressEntry,Session} from '../../types';
import {chapterCoverage} from '../../lib/chapterCoverage';
import {chapterNumberFromCanonical} from '../../lib/chapterPosition';
import {getSubject} from '../../lib/constants';
import {faNum} from '../../lib/jalali';
import {playSound} from '../../lib/audio';

interface ChapterCoverageProps {
  entries: ProgressEntry[];
  sessions: Session[];
  day: string;
  skippedChapters?: string[];
  onToggleSkippedChapter?: (chapter: string) => void;
  soundEnabled?: boolean;
}

export function ChapterCoverage({
  entries,
  sessions,
  day,
  skippedChapters = [],
  onToggleSkippedChapter,
  soundEnabled = true,
}: ChapterCoverageProps) {
  const rows = chapterCoverage(entries, sessions, day, skippedChapters);

  return (
    <section className="editorial-card p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-bold text-sm">نقشهٔ فصل‌ها</h2>
        <span className="text-[10px] text-[var(--ink-muted)]">برآورد مطالعه، نه سنجش تسلط</span>
      </div>
      <p className="text-xs text-[var(--ink-muted)] leading-6">
        هر فصل قبل از آخرین موقعیت ثبت‌شده خودکار خوانده‌شده حساب می‌شود. اگر فصلی را جا انداخته‌ای،
        روی همان فصل بزن تا «اسکیپ‌شده» شود و بعداً جدا از فصل‌های خوانده‌شده بماند.
      </p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((row) => {
          const bookTitle = getSubject(row.subject).name;
          const currentIndex = row.chapters.findIndex((chapter) => chapter === row.chapter);
          const currentNumber = row.known
            ? chapterNumberFromCanonical(row.chapter) ?? (currentIndex >= 0 ? currentIndex + 1 : null)
            : null;
          return (
            <article key={`${row.subject}-${row.grade}`} className="yar-surface p-3 rounded-xl space-y-2.5">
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
              ) : (
                <p className="chapter-empty text-[11px] leading-6 text-[var(--ink-muted)]">
                  هنوز فصلی برای این کتاب ثبت نکرده‌ای
                </p>
              )}

              <div className="plan-progress h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden" aria-hidden="true">
                <div className="plan-progress-fill h-full bg-[var(--accent)] transition-[width] duration-300" style={{ width: `${row.percent}%` }} />
              </div>
              <p className="text-[11px] text-[var(--ink-muted)] leading-5">
                {faNum(row.completed)} از {faNum(row.total)} فصل کامل · {faNum(row.remaining)} فصل باقی‌مانده
                {row.skippedChapters.length > 0 && ` · ${faNum(row.skippedChapters.length)} اسکیپ‌شده`}
              </p>

              {onToggleSkippedChapter && (
                <details className="yar-details pt-1 border-t border-[var(--border-hairline)]">
                  <summary className="text-[11px] font-bold text-[var(--accent-ink)] py-1.5 min-h-10">
                    <span className="yar-summary-main">
                      <span>مدیریت فصل‌ها و اسکیپ</span>
                    </span>
                    <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
                  </summary>
                  <div className="mt-1.5 max-h-56 overflow-y-auto space-y-1 pr-0.5">
                    {row.chapters.map((chapter, index) => {
                      const isSkipped = row.skippedChapters.includes(chapter);
                      const isCurrent = row.chapter === chapter;
                      const isRead = row.readChapters.includes(chapter);
                      const number = chapterNumberFromCanonical(chapter) ?? index + 1;
                      const state = isSkipped
                        ? 'اسکیپ‌شده'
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
                          <span className="min-w-0 truncate font-extrabold">فصل {faNum(number)}</span>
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
    </section>
  );
}
