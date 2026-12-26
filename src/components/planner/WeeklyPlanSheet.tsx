import React, {useEffect, useMemo, useState} from 'react';
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Printer,
  RotateCcw,
} from 'lucide-react';
import type {DailyPlan, PlanItem, Session} from '../../types';
import {formatPersianDate, getWeekDays, normalizeStudyDay, faNum} from '../../lib/jalali';
import {uid} from '../../lib/storage';
import {getSubject} from '../../lib/constants';
import {parseChapterPosition} from '../../lib/chapterPosition';
import {playSound} from '../../lib/audio';
import {
  PLAN_TASK_STATUS_LABELS,
  countPlanStatuses,
  flattenPlanItems,
  getPlansForDay,
  groupPlansByDay,
  nextPlanItemStatus,
  planItemStatus,
  type FlattenedPlanItem,
} from '../../lib/planMerge';

function emptyPlan(day: string): DailyPlan {
  const now = Date.now();
  return {
    id: uid(),
    day,
    wake_time: '',
    items: [],
    created_at: now,
    updated_at: now,
    device_id: 'client',
    deleted_at: null,
  };
}

function formatStudyDuration(seconds: number): string {
  const minutes = Math.round((seconds || 0) / 60);
  if (minutes <= 0) return 'زیر ۱ دقیقه';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${faNum(minutes)} دقیقه`;
  return rest ? `${faNum(hours)} ساعت و ${faNum(rest)} دقیقه` : `${faNum(hours)} ساعت`;
}

function shiftIsoDay(iso: string, deltaDays: number): string {
  const base = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return iso;
  base.setUTCDate(base.getUTCDate() + deltaDays);
  return base.toISOString().slice(0, 10);
}

function weeksBetween(anchorStartIso: string, baseStartIso: string): number {
  const a = new Date(`${anchorStartIso}T00:00:00Z`).getTime();
  const b = new Date(`${baseStartIso}T00:00:00Z`).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.round((a - b) / (7 * 24 * 60 * 60 * 1000));
}

interface CompactPosition {
  grade: string | null;
  chapter: number | null;
  goftar: number | null;
}

/** Numbers only for reports: `دوازدهم ف۳ گ۲`, never chapter/goftar names or notes. */
function compactSessionPosition(session: Session): CompactPosition | null {
  const position = parseChapterPosition(session.book, session.chapter, session.goftar);
  if (position.chapter === null && position.goftar === null) return null;
  return position;
}

function formatCompactPositions(positions: CompactPosition[]): string {
  const byNumbers = new Map<string, string | null>();
  for (const position of positions) {
    const numbers = [
      position.chapter !== null ? `ف${faNum(position.chapter)}` : '',
      position.goftar !== null ? `گ${faNum(position.goftar)}` : '',
    ].filter(Boolean).join(' ');
    if (!numbers) continue;
    const current = byNumbers.get(numbers);
    if (current === undefined || (!current && position.grade)) byNumbers.set(numbers, position.grade);
  }
  const groups = new Map<string, string[]>();
  for (const [numbers, grade] of byNumbers) {
    const key = grade || '';
    groups.set(key, [...(groups.get(key) || []), numbers]);
  }
  const parts: string[] = [];
  for (const [grade, numbers] of groups) {
    parts.push(`${grade ? `${grade} ` : ''}${numbers.slice(0, 3).join('، ')}`);
  }
  return parts.join(' · ');
}

interface DaySubjectSummary {
  name: string;
  seconds: number;
  tests: number;
  correct: number;
  attempted: number;
  parts: number;
  positions: CompactPosition[];
}

interface DayReport {
  date: {iso: string; [key: string]: any};
  parts: Session[];
  summaries: DaySubjectSummary[];
  rows: FlattenedPlanItem[];
  counts: {full: number; partial: number; unread: number};
  daySeconds: number;
  tests: number;
  correct: number;
  attempted: number;
  isOff: boolean;
  holidayStudyParts: number;
}

const REPORT_RULE = '──────────────';

export function WeeklyPlanSheet({
  day,
  plans,
  sessions,
  daysOff = [],
  onSave,
  soundEnabled = true,
}: {
  day: string;
  plans: DailyPlan[];
  sessions: Session[];
  daysOff?: string[];
  onSave: (plan: DailyPlan) => void;
  soundEnabled?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const [anchorDay, setAnchorDay] = useState(() => normalizeStudyDay(day) || day);
  const [reportDay, setReportDay] = useState<string | null>(null);
  const playTap = () => playSound('tap', soundEnabled);

  // Follow the selected day whenever the plan view changes it.
  useEffect(() => {
    const normalized = normalizeStudyDay(day) || day;
    setAnchorDay(normalized);
  }, [day]);

  const baseWeekStart = useMemo(() => getWeekDays(day)[0]?.iso || day, [day]);
  const days = useMemo(() => getWeekDays(anchorDay), [anchorDay]);
  const weekOffset = useMemo(() => weeksBetween(days[0]?.iso || anchorDay, baseWeekStart), [days, anchorDay, baseWeekStart]);
  const normalizedPropDay = useMemo(() => normalizeStudyDay(day) || day, [day]);
  const daysOffSet = useMemo(() => new Set((daysOff || []).map((d) => normalizeStudyDay(d)).filter(Boolean)), [daysOff]);
  const isHolidayDay = (iso: string) => daysOffSet.has(iso);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2200);
    return () => window.clearTimeout(timer);
  }, [copied]);

  // Index plans once instead of scanning the full plans array for every cell.
  const plansByDay = useMemo(() => groupPlansByDay(plans), [plans]);
  const sessionsByDay = useMemo(() => {
    const map = new Map<string, Session[]>();
    for (const session of sessions) {
      if (!session || session.deleted_at) continue;
      const iso = normalizeStudyDay(session.day);
      if (!iso) continue;
      const list = map.get(iso);
      if (list) list.push(session);
      else map.set(iso, [session]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
    }
    return map;
  }, [sessions]);

  const columns = useMemo(
    () =>
      days.map((date) => {
        const dayPlans = getPlansForDay(plansByDay, date.iso);
        return {date, dayPlans, rows: flattenPlanItems(dayPlans)};
      }),
    [days, plansByDay]
  );

  const rowCount = useMemo(() => Math.max(7, ...columns.map((column) => column.rows.length)), [columns]);

  // When browsing another week, pick a sensible day to show in the report.
  useEffect(() => {
    const isos = days.map((d) => d.iso);
    if (reportDay && isos.includes(reportDay)) return;
    if (isos.includes(normalizedPropDay)) {
      setReportDay(normalizedPropDay);
      return;
    }
    const withActivity = [...days]
      .reverse()
      .find((d) => (sessionsByDay.get(d.iso) || []).length > 0 || (plansByDay.get(d.iso) || []).length > 0);
    setReportDay((withActivity || days[days.length - 1])?.iso || isos[0] || null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, normalizedPropDay, sessionsByDay, plansByDay]);

  const dayReports: DayReport[] = useMemo(
    () =>
      days.map((date, dayIndex) => {
        const parts = sessionsByDay.get(date.iso) || [];
        const rows = columns[dayIndex]?.rows || [];
        const counts = countPlanStatuses(rows.map((row) => row.item));
        const bySubject = new Map<string, DaySubjectSummary>();
        let daySeconds = 0;
        for (const session of parts) {
          daySeconds += session.seconds || 0;
          const name = getSubject(session.subject).name;
          let entry = bySubject.get(session.subject);
          if (!entry) {
            entry = {name, seconds: 0, tests: 0, correct: 0, attempted: 0, parts: 0, positions: []};
            bySubject.set(session.subject, entry);
          }
          entry.parts += 1;
          entry.seconds += session.seconds || 0;
          const correct = session.correct || 0;
          const wrong = session.wrong || 0;
          const blank = session.blank || 0;
          entry.tests += correct + wrong + blank;
          entry.correct += correct;
          entry.attempted += correct + wrong;
          const position = compactSessionPosition(session);
          if (position) entry.positions.push(position);
        }
        const summaries = [...bySubject.values()].sort((a, b) => b.seconds - a.seconds);
        let tests = 0;
        let correct = 0;
        let attempted = 0;
        for (const summary of summaries) {
          tests += summary.tests;
          correct += summary.correct;
          attempted += summary.attempted;
        }
        const holidayStudyParts = parts.length;
        return {
          date,
          parts,
          summaries,
          rows,
          counts,
          daySeconds,
          tests,
          correct,
          attempted,
          isOff: isHolidayDay(date.iso),
          holidayStudyParts,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [days, sessionsByDay, columns, daysOffSet]
  );

  const report = useMemo(() => {
    let totalSeconds = 0;
    let totalTests = 0;
    let totalAttempted = 0;
    let totalCorrect = 0;
    const planTotals = {full: 0, partial: 0, unread: 0};

    const blocks = dayReports.map((dayReport) => {
      const {date, parts, summaries, rows, counts, daySeconds} = dayReport;
      planTotals.full += counts.full;
      planTotals.partial += counts.partial;
      planTotals.unread += counts.unread;
      totalSeconds += daySeconds;
      totalTests += dayReport.tests;
      totalCorrect += dayReport.correct;
      totalAttempted += dayReport.attempted;

      const lines: string[] = [];
      const offTag = dayReport.isOff ? ' · تعطیل' : '';
      lines.push(`📅 ${formatPersianDate(date.iso, 'weekday')} · ${parts.length ? formatStudyDuration(daySeconds) : 'بدون مطالعه'}${offTag}`);

      for (const summary of summaries) {
        const meta: string[] = [formatStudyDuration(summary.seconds)];
        if (summary.tests > 0) {
          const accuracy = summary.attempted > 0 ? ` (${faNum(Math.round((summary.correct / summary.attempted) * 100))}٪)` : '';
          meta.push(`${faNum(summary.tests)} تست${accuracy}`);
        }
        const positions = formatCompactPositions(summary.positions);
        if (positions) meta.push(positions);
        lines.push(`  • ${summary.name} — ${meta.join(' · ')}`);
      }

      if (rows.length) {
        lines.push(`  ✅ برنامه: ${faNum(counts.full)} کامل · ${faNum(counts.partial)} ناقص · ${faNum(counts.unread)} نخونده`);
      }
      if (!parts.length && !rows.length) lines.push('  بدون مطالعه و برنامهٔ ثبت‌شده');
      return lines.join('\n');
    });

    const summary: string[] = [];
    const accuracy = totalAttempted > 0 ? ` · دقت ${faNum(Math.round((totalCorrect / totalAttempted) * 100))}٪` : '';
    summary.push(`⏱ جمع هفته: ${formatStudyDuration(totalSeconds)} · ${faNum(totalTests)} تست${accuracy}`);
    const planTotal = planTotals.full + planTotals.partial + planTotals.unread;
    if (planTotal > 0) {
      summary.push(`✅ برنامهٔ هفته: ${faNum(planTotals.full)} کامل · ${faNum(planTotals.partial)} ناقص · ${faNum(planTotals.unread)} نخونده`);
    }
    return [...blocks, REPORT_RULE, ...summary].join('\n\n');
  }, [dayReports]);

  const weekTotals = useMemo(() => {
    let seconds = 0;
    let tests = 0;
    let correct = 0;
    let attempted = 0;
    let activeDays = 0;
    const planTotals = {full: 0, partial: 0, unread: 0};
    for (const item of dayReports) {
      seconds += item.daySeconds;
      tests += item.tests;
      correct += item.correct;
      attempted += item.attempted;
      planTotals.full += item.counts.full;
      planTotals.partial += item.counts.partial;
      planTotals.unread += item.counts.unread;
      if (item.parts.length > 0) activeDays += 1;
    }
    const accuracy = attempted > 0 ? Math.round((correct / attempted) * 100) : null;
    return {seconds, tests, accuracy, activeDays, planTotals};
  }, [dayReports]);

  const selectedReport = useMemo(
    () => dayReports.find((item) => item.date.iso === reportDay) || dayReports[dayReports.length - 1] || null,
    [dayReports, reportDay]
  );
  const maxDaySeconds = useMemo(
    () => Math.max(1, ...dayReports.map((item) => item.daySeconds)),
    [dayReports]
  );

  const autoSize = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, 64)}px`;
  };

  const commitCell = (dateIso: string, rowIndex: number, rawText: string) => {
    const column = columns.find((c) => c.date.iso === dateIso);
    if (!column) return;
    const text = rawText.trim();
    const active = column.rows[rowIndex];

    if (active) {
      if (text === (active.item.text || '')) return;
      const items = (active.plan.items || []).map((item, index) =>
        index === active.index ? {...item, text} : item
      );
      onSave({...active.plan, items, updated_at: Date.now()});
      return;
    }

    if (!text) return;
    const base = column.dayPlans[0] || emptyPlan(dateIso);
    const items = (base.items || []).map((item) => ({...item}));
    // Append instead of padding by row index: duplicate/hidden items can never
    // be overwritten by typing into a visually empty lower row.
    items.push({
      id: uid(),
      text,
      done: false,
      status: 'unread',
      ...(isHolidayDay(dateIso) ? {holidayStudy: true} : {}),
    });
    onSave({...base, items, updated_at: Date.now()});
  };

  const cycleStatus = (row: FlattenedPlanItem) => {
    playTap();
    const current = planItemStatus(row.item);
    const next = nextPlanItemStatus(current);
    const items = (row.plan.items || []).map((item, index) =>
      index === row.index ? {...item, status: next, done: next === 'full'} : item
    );
    onSave({...row.plan, items, updated_at: Date.now()});
  };

  const toggleHolidayStudy = (row: FlattenedPlanItem) => {
    playTap();
    const next = !row.item.holidayStudy;
    const items = (row.plan.items || []).map((item, index) =>
      index === row.index ? {...item, holidayStudy: next} : item
    );
    onSave({...row.plan, items, updated_at: Date.now()});
  };

  const addHolidayStudyRow = (dateIso: string) => {
    const column = columns.find((c) => c.date.iso === dateIso);
    if (!column) return;
    playTap();
    const base = column.dayPlans[0] || emptyPlan(dateIso);
    const items: PlanItem[] = (base.items || []).map((item) => ({...item}));
    items.push({id: uid(), text: '', done: false, status: 'unread', holidayStudy: true});
    onSave({...base, items, updated_at: Date.now()});
  };

  const weekLabel = weekOffset === 0
    ? 'همین هفته'
    : weekOffset === -1
      ? 'هفتهٔ قبل'
      : weekOffset < 0
        ? `${faNum(Math.abs(weekOffset))} هفته قبل`
        : weekOffset === 1
          ? 'هفتهٔ بعد'
          : `${faNum(weekOffset)} هفته بعد`;
  const weekRangeLabel = `${formatPersianDate(days[0]?.iso || anchorDay, 'short')} تا ${formatPersianDate(days[days.length - 1]?.iso || anchorDay, 'short')}`;

  return (
    <section className="editorial-card p-3 sm:p-4 space-y-4 weekly-plan-print" aria-label="برنامهٔ تایپ‌شدهٔ هفتگی">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-bold">برگهٔ هفتگی من</h2>
          <p className="text-[10.5px] text-[var(--ink-muted)] mt-1">وضعیت هر پارت را همان‌جا بزن: نخونده ← کامل ← ناقص</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="yar-surface rounded-xl p-3 text-xs flex gap-2 cursor-pointer"
            onClick={async () => {
              playTap();
              try {
                await navigator.clipboard.writeText(report);
                setCopied(true);
              } catch {
                setCopied(false);
              }
            }}
          >
            {copied ? <Check size={16} /> : <Copy size={16} />} کپی گزارش کار
          </button>
          <button
            type="button"
            onClick={() => {
              playTap();
              window.print();
            }}
            className="yar-surface rounded-xl p-3 text-xs flex gap-2 cursor-pointer"
          >
            <Printer size={16} /> چاپ / PDF
          </button>
        </div>
      </header>

      <div className="weekly-nav print:hidden" role="group" aria-label="جابه‌جایی بین هفته‌ها">
        <button
          type="button"
          className="weekly-nav-btn cursor-pointer"
          onClick={() => {
            playTap();
            setAnchorDay((current) => shiftIsoDay(current, -7));
          }}
          aria-label="هفتهٔ قبل"
        >
          <ChevronRight className="w-4 h-4" />
          <span>هفته قبل</span>
        </button>
        <div className="weekly-nav-label">
          <span className="weekly-nav-title">{weekLabel}</span>
          <bdi dir="ltr" className="weekly-nav-range">{weekRangeLabel}</bdi>
          {weekOffset !== 0 && (
            <button
              type="button"
              className="weekly-nav-back cursor-pointer"
              onClick={() => {
                playTap();
                setAnchorDay(normalizedPropDay);
              }}
            >
              <RotateCcw className="w-3 h-3" />
              برگشت به هفتهٔ انتخابی
            </button>
          )}
        </div>
        <button
          type="button"
          className="weekly-nav-btn cursor-pointer"
          onClick={() => {
            playTap();
            setAnchorDay((current) => shiftIsoDay(current, 7));
          }}
          disabled={weekOffset >= 0}
          aria-label="هفتهٔ بعد"
        >
          <span>هفته بعد</span>
          <ChevronLeft className="w-4 h-4" />
        </button>
      </div>

      <p className="text-xs text-[var(--ink-muted)] print:hidden">
        هر خانه را مستقیم ویرایش کن؛ با خروج از خانه ذخیره می‌شود. خانه‌های روز تعطیل خط‌خورده‌اند؛
        اگر می‌خواهی همان روز پارتی را بخوانی، روی همان خانه بزن تا «می‌خونم» فعال شود.
      </p>

      <div className="overflow-x-auto">
        <table className="weekly-paper w-full min-w-[780px] table-fixed border-collapse text-xs">
          <thead>
            <tr>
              <th className="w-14">پارت</th>
              {days.map((date) => (
                <th
                  key={date.iso}
                  className={isHolidayDay(date.iso) ? 'weekly-holiday-head' : undefined}
                >
                  <span className="inline-flex items-center gap-1">
                    {formatPersianDate(date.iso, 'weekday')}
                    {isHolidayDay(date.iso) && <span className="weekly-th-off">تعطیل</span>}
                  </span>
                  <small className="weekly-th-date">{formatPersianDate(date.iso, 'short')}</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({length: rowCount}, (_, index) => (
              <tr key={index}>
                <th>{faNum(index + 1)}</th>
                {columns.map((column) => {
                  const row = column.rows[index];
                  const status = row ? planItemStatus(row.item) : null;
                  const holiday = isHolidayDay(column.date.iso);
                  const mutedOnHoliday = holiday && !row?.item.holidayStudy;
                  const weekday = formatPersianDate(column.date.iso, 'weekday');
                  const cellKey = `${column.date.iso}-${index}`;

                  if (holiday && mutedOnHoliday && row) {
                    return (
                      <td key={cellKey} className="weekly-holiday-col">
                        <div className="weekly-cell weekly-cell-off">
                          <button
                            type="button"
                            className="weekly-holiday-cover print:hidden cursor-pointer"
                            onClick={() => toggleHolidayStudy(row)}
                            aria-label={`${weekday} تعطیل است؛ برای مطالعهٔ پارت ${faNum(index + 1)} بزن`}
                            title="برای مطالعه این پارت در روز تعطیل بزن"
                          >
                            <span className="weekly-holiday-cover-text">{row.item.text || 'پارت بدون عنوان'}</span>
                            <span className="weekly-holiday-cta">
                              <BookOpen className="w-3 h-3" />
                              می‌خونم
                            </span>
                          </button>
                          <span className="hidden print:block whitespace-pre-wrap px-2 pb-2 text-[10px]">
                            {row.item.text} — تعطیل
                          </span>
                        </div>
                      </td>
                    );
                  }

                  if (holiday && !row) {
                    return (
                      <td key={cellKey} className="weekly-holiday-col">
                        <div className="weekly-cell weekly-cell-off">
                          <button
                            type="button"
                            className="weekly-holiday-add print:hidden cursor-pointer"
                            onClick={() => addHolidayStudyRow(column.date.iso)}
                            aria-label={`افزودن پارت مطالعه در روز تعطیل ${weekday}`}
                          >
                            <span className="weekly-off-dash" aria-hidden="true">—</span>
                            <span className="weekly-holiday-cta">
                              <BookOpen className="w-3 h-3" />
                              می‌خونم
                            </span>
                          </button>
                        </div>
                      </td>
                    );
                  }

                  return (
                    <td key={cellKey} className={holiday ? 'weekly-holiday-col' : undefined}>
                      <div className={`weekly-cell ${holiday ? 'is-holiday-study' : ''}`}>
                        <textarea
                          key={`${column.date.iso}-${index}-${row?.item.id || row?.plan.id || 'new'}-${row?.item.text || ''}`}
                          aria-label={`پارت ${index + 1} ${weekday}`}
                          defaultValue={row?.item.text || ''}
                          rows={2}
                          ref={autoSize}
                          onInput={(e) => autoSize(e.currentTarget)}
                          className="w-full resize-none overflow-hidden bg-transparent px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
                          onBlur={(e) => commitCell(column.date.iso, index, e.target.value)}
                        />
                        {row && status && (
                          <button
                            type="button"
                            className={`weekly-status-btn is-${status} print:hidden`}
                            onClick={() => cycleStatus(row)}
                            title="برای تغییر وضعیت بزن: نخونده ← کامل ← ناقص"
                            aria-label={`وضعیت ${weekday} پارت ${faNum(index + 1)}: ${PLAN_TASK_STATUS_LABELS[status]}؛ برای تغییر بزن`}
                          >
                            <span className="weekly-status-mark" aria-hidden="true">
                              {status === 'full' ? '✓' : status === 'partial' ? '◐' : '○'}
                            </span>
                            {PLAN_TASK_STATUS_LABELS[status]}
                          </button>
                        )}
                        {holiday && row && (
                          <button
                            type="button"
                            className="weekly-holiday-release print:hidden cursor-pointer"
                            onClick={() => toggleHolidayStudy(row)}
                            title="برگرداندن این پارت به حالت تعطیل"
                            aria-label={`لغو مطالعهٔ پارت ${faNum(index + 1)} در روز تعطیل`}
                          >
                            لغو مطالعه
                          </button>
                        )}
                        <span className="hidden print:block whitespace-pre-wrap px-2 pb-2 text-[10px]">
                          {(row?.item.text || '').trim()}
                          {status ? ` — ${PLAN_TASK_STATUS_LABELS[status]}` : ''}
                          {holiday ? ' (روز تعطیل)' : ''}
                        </span>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <details className="yar-details text-xs leading-7 mt-3 pt-3 border-t border-[var(--border-hairline)]" open>
        <summary className="font-bold min-h-10 rounded-xl px-3 py-2 bg-[var(--plan-cell)] border-[1.5px] border-[var(--plan-border)] shadow-[2px_2px_0_var(--plan-shadow)]">
          <span className="yar-summary-main">
            <span>گزارش کار هفتگی</span>
            <span className="weekly-report-summary-pill">{weekLabel}</span>
          </span>
          <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
        </summary>

        <div className="weekly-report mt-3 space-y-3">
          <div className="weekly-report-head flex flex-wrap items-center justify-between gap-2 print:hidden">
            <div className="min-w-0">
              <div className="font-extrabold text-[var(--ink-primary)]">گزارش {weekLabel}</div>
              <bdi dir="ltr" className="text-[10.5px] font-semibold text-[var(--ink-muted)]">{weekRangeLabel}</bdi>
            </div>
            <span className="weekly-report-hint">روی هر روز بزن تا جزئیات همان روز را ببینی</span>
          </div>

          <div className="weekly-report-stats">
            <div className="weekly-rstat is-time">
              <span className="weekly-rstat-label">زمان مطالعهٔ هفته</span>
              <strong className="weekly-rstat-value">{weekTotals.seconds ? formatStudyDuration(weekTotals.seconds) : '—'}</strong>
            </div>
            <div className="weekly-rstat is-tests">
              <span className="weekly-rstat-label">تست و دقت</span>
              <strong className="weekly-rstat-value">
                {weekTotals.tests ? `${faNum(weekTotals.tests)} تست` : '—'}
                {weekTotals.accuracy !== null && <small> · {faNum(weekTotals.accuracy)}٪</small>}
              </strong>
            </div>
            <div className="weekly-rstat is-plan">
              <span className="weekly-rstat-label">وضعیت برنامه</span>
              <strong className="weekly-rstat-value">
                {weekTotals.planTotals.full + weekTotals.planTotals.partial + weekTotals.planTotals.unread > 0
                  ? `${faNum(weekTotals.planTotals.full)} کامل · ${faNum(weekTotals.planTotals.partial)} ناقص · ${faNum(weekTotals.planTotals.unread)} نخونده`
                  : 'ثبت نشده'}
              </strong>
            </div>
            <div className="weekly-rstat is-days">
              <span className="weekly-rstat-label">روزهای فعال</span>
              <strong className="weekly-rstat-value">{faNum(weekTotals.activeDays)} از {faNum(7)} روز</strong>
            </div>
          </div>

          <div className="weekly-report-days print:hidden" role="tablist" aria-label="روزهای هفته">
            {dayReports.map((dayReport) => {
              const active = selectedReport?.date.iso === dayReport.date.iso;
              const barPct = dayReport.daySeconds > 0 ? Math.max(8, Math.round((dayReport.daySeconds / maxDaySeconds) * 100)) : 0;
              return (
                <button
                  key={dayReport.date.iso}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    playTap();
                    setReportDay(dayReport.date.iso);
                  }}
                  className={`weekly-rday cursor-pointer ${active ? 'is-active' : ''} ${dayReport.isOff ? 'is-off' : ''}`}
                >
                  <span className="weekly-rday-name">{formatPersianDate(dayReport.date.iso, 'weekday').split('،')[0]}</span>
                  <span className="weekly-rday-date">{formatPersianDate(dayReport.date.iso, 'short')}</span>
                  <span className="weekly-rday-bar" aria-hidden="true">
                    <i style={{height: `${barPct}%`}} />
                  </span>
                  <span className="weekly-rday-meta">
                    {dayReport.daySeconds > 0
                      ? formatStudyDuration(dayReport.daySeconds).replace('ساعت و ', 'س ').replace('دقیقه', 'د')
                      : '—'}
                  </span>
                  {dayReport.isOff && <span className="weekly-rday-off">تعطیل</span>}
                </button>
              );
            })}
          </div>

          {selectedReport && (
            <div className="weekly-report-detail">
              <div className="weekly-rdetail-head">
                <div className="min-w-0">
                  <div className="font-extrabold text-[var(--ink-primary)]">
                    {formatPersianDate(selectedReport.date.iso, 'weekday')}
                    {selectedReport.isOff && <span className="weekly-rdetail-off">تعطیل</span>}
                  </div>
                  <div className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5">
                    {selectedReport.parts.length
                      ? `${formatStudyDuration(selectedReport.daySeconds)} مطالعه در ${faNum(selectedReport.parts.length)} پارت`
                      : 'در این روز مطالعه‌ای ثبت نشده'}
                    {selectedReport.tests > 0 && ` · ${faNum(selectedReport.tests)} تست`}
                    {selectedReport.tests > 0 && selectedReport.attempted > 0 && ` (دقت ${faNum(Math.round((selectedReport.correct / selectedReport.attempted) * 100))}٪)`}
                  </div>
                </div>
                {selectedReport.isOff && selectedReport.holidayStudyParts > 0 && (
                  <span className="weekly-rdetail-study">{faNum(selectedReport.holidayStudyParts)} پارت مطالعه در روز تعطیل</span>
                )}
              </div>

              {selectedReport.summaries.length > 0 ? (
                <div className="weekly-rdetail-subjects">
                  {selectedReport.summaries.map((summary) => (
                    <div key={summary.name} className="weekly-rsubject">
                      <div className="min-w-0">
                        <div className="weekly-rsubject-name">{summary.name}</div>
                        {summary.positions.length > 0 && (
                          <div className="weekly-rsubject-pos">{formatCompactPositions(summary.positions)}</div>
                        )}
                      </div>
                      <div className="weekly-rsubject-stats">
                        <span className="weekly-rsubject-time">{formatStudyDuration(summary.seconds)}</span>
                        {summary.tests > 0 && (
                          <span className="weekly-rsubject-tests">
                            {faNum(summary.tests)} تست
                            {summary.attempted > 0 && ` · ${faNum(Math.round((summary.correct / summary.attempted) * 100))}٪`}
                          </span>
                        )}
                        <span className="weekly-rsubject-parts">{faNum(summary.parts)} پارت</span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="weekly-rdetail-empty">بدون مطالعهٔ ثبت‌شده در این روز.</p>
              )}

              {selectedReport.rows.length > 0 && (
                <div className="weekly-rdetail-plan">
                  <div className="weekly-rdetail-plan-title">پارت‌های برنامه</div>
                  <ul className="space-y-1.5">
                    {selectedReport.rows.map((row) => {
                      const status = planItemStatus(row.item);
                      const muted = selectedReport.isOff && !row.item.holidayStudy;
                      return (
                        <li key={`${row.plan.id}-${row.index}`} className={`weekly-rplan-row ${muted ? 'is-off' : ''}`}>
                          <span className={`weekly-rplan-dot is-${status}`} aria-hidden="true" />
                          <span className={`weekly-rplan-text ${muted ? 'line-through' : ''}`}>{row.item.text || 'بدون عنوان'}</span>
                          <span className={`weekly-rplan-state is-${status}`}>
                            {muted ? 'تعطیل' : row.item.holidayStudy && selectedReport.isOff ? `${PLAN_TASK_STATUS_LABELS[status]} · می‌خونم` : PLAN_TASK_STATUS_LABELS[status]}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </div>
          )}

          <details className="yar-details weekly-report-raw print:hidden">
            <summary className="cursor-pointer font-bold text-[11px] text-[var(--ink-secondary)] py-2">
              متن کامل گزارش برای کپی
              <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
            </summary>
            <pre className="whitespace-pre-wrap font-[inherit] mt-1 leading-8 report-pre">{report}</pre>
          </details>
          <pre className="hidden print:block whitespace-pre-wrap font-[inherit] leading-8 report-pre">{report}</pre>
        </div>
      </details>
    </section>
  );
}
