import React, { memo, useState, useEffect, useMemo, useRef } from 'react';
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  CalendarOff,
} from 'lucide-react';
import { Exam, Session } from '../../types';
import { SUBJECTS, getSubject } from '../../lib/constants';
import {
  faNum,
  fmtHM,
  fmtPercent,
  getWeekDays,
  studyDayKey,
  addDays,
  normalizeStudyDay,
  formatPersianDate,
} from '../../lib/jalali';
import { getPerformanceInsights } from '../../lib/ai';
import { Card } from '../ui/Card';
import { ProgressBar } from '../ui/ProgressBar';
import {
  CountUpNumber,
  StaggerGroup,
  StaggerItem,
} from '../motion/MotionPrimitives';
import {
  AnimatedDonutChart,
  AnimatedStudyBarChart,
} from '../charts/AnimatedCharts';
import { formatStudyDuration, toPersianDigits } from '../../utils/persian';

interface StatsViewProps {
  sessions: Session[];
  exams: Exam[];
  streak: number;
  daysOff?: string[];
  onToggleDayOff?: (day: string) => void;
}

interface InsightsData {
  status: string;
  strengths: string[];
  weaknesses: string[];
  actionItems: string[];
  summary: string;
}

const StatsViewComponent: React.FC<StatsViewProps> = ({
  sessions,
  exams,
  streak,
  daysOff = [],
  onToggleDayOff,
}) => {
  const [range, setRange] = useState<'7d' | '14d'>('7d');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [weekOffset, setWeekOffset] = useState(0);

  const today = studyDayKey();
  const daysCount = range === '7d' ? 7 : 14;
  const anchorDay = addDays(today, weekOffset * 7);
  const anchorWeekDays = useMemo(() => getWeekDays(anchorDay), [anchorDay]);
  const offDaySet = useMemo(
    () => new Set((daysOff || []).map((d) => normalizeStudyDay(d))),
    [daysOff]
  );

  const dateWindow = useMemo(() => {
    if (range === '7d') {
      return anchorWeekDays.map((w) => w.iso);
    }
    return Array.from({ length: 14 }, (_, i) => addDays(anchorDay, i - 13));
  }, [range, anchorDay, anchorWeekDays]);

  const validSessions = useMemo(
    () => (sessions || []).filter((s) => s && !s.deleted_at),
    [sessions]
  );

  const filteredSessions = useMemo(() => {
    const set = new Set(dateWindow);
    return validSessions.filter(
      (s) =>
        set.has(normalizeStudyDay(s.day)) &&
        (subjectFilter === 'all' || s.subject === subjectFilter)
    );
  }, [validSessions, dateWindow, subjectFilter]);

  const totalMinutes = useMemo(
    () => Math.round(filteredSessions.reduce((sum, s) => sum + (s.seconds || 0), 0) / 60),
    [filteredSessions]
  );

  const totalTests = useMemo(
    () =>
      filteredSessions.reduce(
        (sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0),
        0
      ),
    [filteredSessions]
  );

  const dailyGoalMinutes = 360;
  const goalCompletionPct = Math.min(
    100,
    Math.round((totalMinutes / Math.max(1, dailyGoalMinutes * daysCount)) * 100)
  );

  const activeDaysCount = useMemo(() => {
    return dateWindow.filter((iso) => {
      const mins = filteredSessions
        .filter((s) => normalizeStudyDay(s.day) === iso)
        .reduce((sum, s) => sum + (s.seconds || 0) / 60, 0);
      return mins >= 30;
    }).length;
  }, [dateWindow, filteredSessions]);

  const consistencyPct = Math.round((activeDaysCount / daysCount) * 100);
  const dailyAvgMinutes = Math.round(totalMinutes / daysCount);

  const validExams = useMemo(() => {
    const set = new Set(dateWindow);
    return (exams || []).filter(
      (e) => e && !e.deleted_at && set.has(normalizeStudyDay(e.day))
    );
  }, [exams, dateWindow]);

  const avgExamPercent = useMemo(() => {
    const list =
      subjectFilter === 'all'
        ? validExams
        : validExams.filter((e) => e.subject === subjectFilter);
    if (list.length === 0) return null;
    return Math.round(list.reduce((sum, e) => sum + e.percent, 0) / list.length);
  }, [validExams, subjectFilter]);

  const barChartData = useMemo(() => {
    if (range === '7d') {
      return anchorWeekDays.map((wd) => {
        const mins = filteredSessions
          .filter((s) => normalizeStudyDay(s.day) === wd.iso)
          .reduce((sum, s) => sum + (s.seconds || 0) / 60, 0);
        return {
          label: wd.weekdayName,
          hours: Math.round((mins / 60) * 10) / 10,
        };
      });
    }
    return dateWindow.map((iso) => {
      const mins = filteredSessions
        .filter((s) => normalizeStudyDay(s.day) === iso)
        .reduce((sum, s) => sum + (s.seconds || 0) / 60, 0);
      return {
        label: iso.slice(5),
        hours: Math.round((mins / 60) * 10) / 10,
      };
    });
  }, [range, anchorWeekDays, dateWindow, filteredSessions]);

  const subjectBreakdown = useMemo(() => {
    const set = new Set(dateWindow);
    const inWin = validSessions.filter((s) => set.has(normalizeStudyDay(s.day)));
    const totalAll = inWin.reduce((sum, s) => sum + (s.seconds || 0) / 60, 0);
    return SUBJECTS.filter((s) => s.category === 'konkoor')
      .map((sub) => {
        const mins = Math.round(
          inWin.filter((s) => s.subject === sub.id).reduce((sum, s) => sum + (s.seconds || 0) / 60, 0)
        );
        const share = totalAll > 0 ? Math.round((mins / totalAll) * 100) : 0;
        return {
          id: sub.id,
          name: sub.name,
          color: sub.color,
          minutes: mins,
          hours: Math.round((mins / 60) * 10) / 10,
          share,
        };
      })
      .sort((a, b) => b.minutes - a.minutes);
  }, [validSessions, dateWindow]);

  const donutChartData = useMemo(
    () =>
      subjectBreakdown
        .filter((s) => s.minutes > 0)
        .map((s) => ({
          id: s.id,
          name: s.name,
          minutes: s.minutes,
          value: s.minutes,
          color: s.color,
        })),
    [subjectBreakdown]
  );

  // AI Performance Insights (YarNew intelligence preserved)
  const [insights, setInsights] = useState<InsightsData | null>(null);
  const [isInsightsLoading, setIsInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');
  const insightsRequestRef = useRef(0);

  const fetchInsights = async () => {
    const requestId = ++insightsRequestRef.current;
    setIsInsightsLoading(true);
    setInsightsError('');
    const subjectMinutesMap: Record<string, number> = {};
    subjectBreakdown.forEach((s) => {
      subjectMinutesMap[s.id] = s.minutes;
    });
    try {
      const data = await getPerformanceInsights({
        weekMinutes: totalMinutes,
        totalMinutes: Math.round(validSessions.reduce((a, b) => a + (b.seconds || 0), 0) / 60),
        streak,
        testsCount: totalTests + validExams.length,
        avgExamPercent,
        subjectMinutes: subjectMinutesMap,
      });
      // Ignore responses that arrive after the user switched window/filter.
      if (requestId !== insightsRequestRef.current) return;
      setInsights(data);
    } catch (err: any) {
      if (requestId !== insightsRequestRef.current) return;
      setInsightsError(err.message || 'خطا در دریافت تحلیل عملکرد هوش مصنوعی');
    } finally {
      if (requestId === insightsRequestRef.current) setIsInsightsLoading(false);
    }
  };

  // The analysis is about a specific week/range/subject, so switching any of
  // them must refresh it instead of showing a stale verdict.
  useEffect(() => {
    if (validSessions.length > 0 || validExams.length > 0) {
      fetchInsights();
    } else {
      setInsights(null);
    }
    // Only the window/filter drive a refetch; fetchInsights closes over the
    // freshly computed values of the render that triggered it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekOffset, range, subjectFilter]);

  return (
    <StaggerGroup className="space-y-4 lg:space-y-5">
      {/* Header + Filters */}
      <StaggerItem className="analysis-header flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-extrabold text-[var(--ink-primary)]">
            آمار و تحلیل هفتگی
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            پایش دقیق ساعات مطالعه، سهم دروس، تعداد تست و ثبات روزانه
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
            {(['7d', '14d'] as const).map((r) => (
              <button
                key={r}
                aria-pressed={range === r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  range === r
                    ? 'bg-[var(--bg-surface)] text-[var(--accent-ink)] shadow-xs'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {r === '7d' ? '۷ روز اخیر' : '۱۴ روز اخیر'}
              </button>
            ))}
          </div>

          <select
            value={subjectFilter}
            aria-label="درس گزارش"
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="h-9 rounded-xl yar-input appearance-none px-3 text-xs font-bold"
          >
            <option value="all">همه دروس</option>
            {SUBJECTS.filter((s) => s.category === 'konkoor').map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>
      </StaggerItem>

      {/* Week navigation: inspect any previous week without losing context */}
      <StaggerItem className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 py-2">
        <button
          type="button"
          onClick={() => setWeekOffset((o) => o - 1)}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-[11px] font-bold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          title="هفته قبل"
        >
          <ChevronRight className="w-3.5 h-3.5" />
          هفته قبل
        </button>

        <div className="text-center min-w-0">
          <div className="text-xs font-black text-[var(--ink-primary)]">
            {weekOffset === 0 ? 'هفته جاری' : `${faNum(Math.abs(weekOffset))} هفته قبل`}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)] tabular-nums" dir="ltr">
            {formatPersianDate(dateWindow[0], 'short')} — {formatPersianDate(dateWindow[dateWindow.length - 1], 'short')}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onToggleDayOff && weekOffset === 0 && (
            <button
              type="button"
              onClick={() => onToggleDayOff(today)}
              className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-xl text-[10px] font-bold transition-colors cursor-pointer ${
                offDaySet.has(today)
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/50 dark:text-amber-300'
                  : 'bg-[var(--bg-subtle)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              }`}
              title="تعطیل کردن امروز"
            >
              <CalendarOff className="w-3.5 h-3.5" />
              {offDaySet.has(today) ? 'امروز تعطیل است' : 'امروز تعطیل'}
            </button>
          )}
          <button
            type="button"
            disabled={weekOffset >= 0}
            onClick={() => setWeekOffset((o) => Math.min(0, o + 1))}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] text-[11px] font-bold text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="هفته بعد"
          >
            هفته بعد
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </StaggerItem>
      <StaggerItem className="report-summary grid grid-cols-2 lg:grid-cols-4">
        <Card padding="sm" className="space-y-1">
          <div className="text-[11px] text-[var(--ink-muted)]">مجموع مطالعه</div>
          <div className="text-xl font-extrabold text-[var(--accent-ink)] tabular-nums">
            <CountUpNumber
              value={totalMinutes}
              formatter={(m) => formatStudyDuration(m, true)}
            />
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
            میانگین روزانه: {fmtHM(dailyAvgMinutes)}
          </div>
        </Card>

        <Card padding="sm" className="space-y-1">
          <div className="text-[11px] text-[var(--ink-muted)]">تست‌های تکمیل‌شده</div>
          <div className="text-xl font-extrabold text-[var(--ink-primary)] tabular-nums">
            <CountUpNumber value={totalTests} /> تست
          </div>
          <div className="text-[11px] text-[var(--success)] tabular-nums">
            دقت آزمون‌ها: {avgExamPercent !== null ? fmtPercent(avgExamPercent) : '—'}
          </div>
        </Card>

        <Card padding="sm" className="space-y-2">
          <div className="text-[11px] text-[var(--ink-muted)]">تحقق هدف مطالعه</div>
          <div className="text-xl font-extrabold text-[var(--accent-ink)] tabular-nums">
            <CountUpNumber value={goalCompletionPct} />٪
          </div>
          <ProgressBar value={goalCompletionPct} height="sm" />
        </Card>

        <Card padding="sm" className="space-y-1">
          <div className="text-[11px] text-[var(--ink-muted)]">ثبات و پیوستگی</div>
          <div className="text-xl font-extrabold text-[var(--success)] tabular-nums">
            <CountUpNumber value={consistencyPct} />٪
          </div>
          <div className="text-[11px] text-[var(--ink-muted)] tabular-nums">
            {toPersianDigits(activeDaysCount)} روز فعال از {toPersianDigits(daysCount)} روز
          </div>
        </Card>
      </StaggerItem>

      {/* Main Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
        <StaggerItem className="lg:col-span-7">
          <Card padding="md" className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
              <h3 className="text-sm font-bold text-[var(--ink-primary)]">
                نمودار مطالعه روزانه (ساعت)
              </h3>
              <span className="text-xs text-[var(--ink-muted)]">
                {subjectFilter === 'all' ? 'همه دروس' : getSubject(subjectFilter).name}
              </span>
            </div>

            <AnimatedStudyBarChart
              data={barChartData}
              heightClass="h-60"
              maxBarSize={34}
              tooltipLabel="مدت مطالعه"
              animationKey={`stats-bar-${weekOffset}-${range}-${subjectFilter}`}
            />
          </Card>
        </StaggerItem>

        <StaggerItem className="lg:col-span-5">
          <Card padding="md" className="space-y-3 h-full flex flex-col justify-between">
            <h3 className="text-sm font-bold text-[var(--ink-primary)] pb-2.5 border-b border-[var(--border-hairline)]">
              سهم مطالعه هر درس
            </h3>

            {donutChartData.length > 0 ? (
              <AnimatedDonutChart
                data={donutChartData}
                animationKey={`stats-donut-${weekOffset}-${range}-${subjectFilter}`}
              />
            ) : (
              <div className="h-44 flex items-center justify-center text-xs text-[var(--ink-muted)]">
                هنوز مطالعه‌ای در این بازه ثبت نشده است.
              </div>
            )}

            <div className="space-y-2 pt-2 border-t border-[var(--border-hairline)]">
              {subjectBreakdown.map((sub) => (
                <div key={sub.id} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span className="font-semibold text-[var(--ink-primary)]">{sub.name}</span>
                  </div>
                  <div className="flex items-center gap-2.5 tabular-nums text-[var(--ink-muted)]">
                    <span>{toPersianDigits(sub.hours)} ساعت</span>
                    <span className="font-bold text-[var(--ink-primary)] w-8 text-left">
                      {toPersianDigits(sub.share)}٪
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </StaggerItem>
      </div>

      {/* AI Performance Insights (YarNew intelligence preserved) */}
      <StaggerItem>
        <Card padding="md" className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                  تحلیل هوشمند عملکرد
                </h2>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  نقاط قوت، چالش‌ها و راهکارهای ارتقا بر اساس داده‌های واقعی
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={fetchInsights}
              disabled={isInsightsLoading}
              className="h-9 px-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-xs font-bold text-[var(--ink-primary)] flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[var(--accent-ink)] ${isInsightsLoading ? 'animate-spin' : ''}`}
              />
              <span>بروزرسانی تحلیل</span>
            </button>
          </div>

          {isInsightsLoading ? (
            <div className="py-6 flex flex-col items-center justify-center gap-2 text-[var(--ink-muted)] text-xs">
              <RefreshCw className="w-5 h-5 animate-spin text-[var(--accent-ink)]" />
              <span>در حال واکاوی داده‌های مطالعه…</span>
            </div>
          ) : insightsError ? (
            <div className="p-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger)]/20 text-xs text-[var(--danger)] flex items-center justify-between gap-2">
              <span>{insightsError}</span>
              <button
                type="button"
                onClick={fetchInsights}
                className="px-3 py-1.5 rounded-lg bg-[var(--danger)] text-white font-bold text-[11px] cursor-pointer shrink-0"
              >
                تلاش مجدد
              </button>
            </div>
          ) : insights ? (
            <div className="space-y-3 text-xs">
              <p className="text-[var(--ink-secondary)] leading-relaxed">{insights.summary}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3 rounded-2xl bg-[var(--success-soft)] space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--success)]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>نقاط قوت</span>
                  </div>
                  <ul className="space-y-1 text-[var(--ink-primary)]">
                    {insights.strengths.map((s, i) => (
                      <li key={i}>• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-2xl bg-[var(--warning-soft)] space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--warning)]">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>چالش‌ها</span>
                  </div>
                  <ul className="space-y-1 text-[var(--ink-primary)]">
                    {insights.weaknesses.map((w, i) => (
                      <li key={i}>• {w}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-3 rounded-2xl bg-[var(--accent-soft)] space-y-1.5">
                  <div className="flex items-center gap-1.5 font-bold text-[var(--accent-ink)]">
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>اقدام‌های پیشنهادی</span>
                  </div>
                  <ul className="space-y-1 text-[var(--ink-primary)]">
                    {insights.actionItems.map((a, i) => (
                      <li key={i}>• {a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-4 text-center text-xs text-[var(--ink-muted)]">
              پس از ثبت چند جلسه مطالعه، تحلیل هوشمند به صورت خودکار نمایش داده می‌شود.
            </div>
          )}
        </Card>
      </StaggerItem>
    </StaggerGroup>
  );
};

export const StatsView = memo(StatsViewComponent);
StatsView.displayName = 'StatsView';
