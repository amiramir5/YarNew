import React, { memo, useState, useEffect, useMemo, useRef } from 'react';
import { testTotals } from '../../lib/sessionTotals';
import {
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
  ChevronLeft,
  ChevronRight,
  CalendarOff,
  Clock3,
  ListChecks,
  Target,
  Flame,
  BarChart3,
  PieChart,
  TrendingUp,
  CalendarRange,
} from 'lucide-react';
import {sectionsOf,written} from '../../lib/assessment';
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
  dailyGoalMinutes: number;
  sessions: Session[];
  exams: Exam[];
  streak: number;
  daysOff?: string[];
  onToggleDayOff?: (day: string) => void;
}

import {PeriodDetails} from '../common/PeriodDetails';
interface InsightsData {
  status: string;
  strengths: string[];
  weaknesses: string[];
  actionItems: string[];
  summary: string;
}

const StatsViewComponent: React.FC<StatsViewProps> = ({
  dailyGoalMinutes,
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

  const { total: totalTests, answered, blank, unscored } = useMemo(() => testTotals(filteredSessions), [filteredSessions]);
  const goalDays = dateWindow.filter(day => !offDaySet.has(day)).length;

  const goalCompletionPct = Math.min(
    100,
    goalDays ? Math.round((totalMinutes / Math.max(1, dailyGoalMinutes * goalDays)) * 100) : 0
  );

  const activeDaysCount = useMemo(() => {
    return dateWindow.filter((iso) => {
      const mins = filteredSessions
        .filter((s) => normalizeStudyDay(s.day) === iso)
        .reduce((sum, s) => sum + (s.seconds || 0) / 60, 0);
      return mins > 0;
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
        ? validExams.filter(e=>!written(e))
        : validExams.flatMap(sectionsOf).filter((e) => e.subject === subjectFilter);
    if (list.length === 0) return null;
    return list.reduce((sum, e) => sum + e.percent, 0) / list.length;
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
        label: formatPersianDate(iso, 'short').slice(5),
        hours: Math.round((mins / 60) * 10) / 10,
      };
    });
  }, [range, anchorWeekDays, dateWindow, filteredSessions]);

  const subjectBreakdown = useMemo(() => {
    const inWin = filteredSessions;
    const totalAll = inWin.reduce((sum, s) => sum + (s.seconds || 0), 0);
    return SUBJECTS.filter((s) => s.category === 'konkoor' || inWin.some(row => row.subject === s.id))
      .map((sub) => {
        const seconds = inWin.filter(s => s.subject === sub.id).reduce((sum, s) => sum + (s.seconds || 0), 0);
        const mins = Math.round(seconds / 60);
        const share = totalAll > 0 ? Math.round((seconds / totalAll) * 100) : 0;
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
  }, [filteredSessions]);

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
        testsCount: totalTests,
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
    setInsights(null);
    setInsightsError('');
    if (filteredSessions.length > 0 || avgExamPercent !== null) {
      fetchInsights();
    } else {
      setIsInsightsLoading(false);
    }
    return () => { insightsRequestRef.current++; };
    // Only the window/filter drive a refetch; fetchInsights closes over the
    // freshly computed values of the render that triggered it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekOffset, range, subjectFilter, anchorDay, totalMinutes, totalTests, avgExamPercent, filteredSessions.length]);

  return (
    <StaggerGroup className="stats-view space-y-4 lg:space-y-5">
      {/* Hero header + filters */}
      <StaggerItem className="stats-hero relative overflow-hidden rounded-[26px] border p-4 sm:p-5">
        <div className="relative z-[1] space-y-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <span className="stats-eyebrow inline-flex items-center gap-1.5 text-[11px] font-extrabold">
                <TrendingUp className="w-3.5 h-3.5" />
                تحلیل عملکرد
              </span>
              <h1 className="font-extrabold text-[var(--ink-primary)] leading-tight">
                آمار و تحلیل هفتگی
              </h1>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                پایش دقیق ساعات مطالعه، سهم دروس، تعداد تست و ثبات روزانه
              </p>
            </div>
            <span className="stats-hero-icon shrink-0" aria-hidden="true">
              <BarChart3 className="w-5 h-5" />
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="stats-range inline-flex p-1 rounded-2xl">
              {(['7d', '14d'] as const).map((r) => (
                <button
                  key={r}
                  aria-pressed={range === r}
                  type="button"
                  onClick={() => setRange(r)}
                  className={`stats-range-btn cursor-pointer ${range === r ? 'is-active' : ''}`}
                >
                  {r === '7d' ? 'شنبه تا جمعه' : '۱۴ روز اخیر'}
                </button>
              ))}
            </div>

            <select
              value={subjectFilter}
              aria-label="درس گزارش"
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="yar-select yar-select-compact yar-input stats-filter min-h-11 rounded-2xl text-xs font-bold"
            >
              <option value="all">همه دروس</option>
              {SUBJECTS.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </StaggerItem>

      {/* Week navigation: inspect any previous week without losing context */}
      <StaggerItem className="stats-weeknav flex flex-wrap items-center justify-between gap-2 rounded-2xl border px-2.5 py-2">
        <button
          type="button"
          onClick={() => setWeekOffset((o) => o - 1)}
          className="stats-nav-btn cursor-pointer"
          title="هفته قبل"
        >
          <ChevronRight className="w-3.5 h-3.5" />
          هفته قبل
        </button>

        <div className="text-center min-w-0">
          <div className="flex items-center justify-center gap-1.5 text-xs font-black text-[var(--ink-primary)]">
            <CalendarRange className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            {weekOffset === 0 ? (range === '7d' ? 'هفته جاری' : '۱۴ روز تا امروز') : `${faNum(Math.abs(weekOffset))} هفته قبل`}
          </div>
          <div className="text-[10px] text-[var(--ink-muted)] tabular-nums mt-0.5" dir="ltr">
            {formatPersianDate(dateWindow[0], 'short')} — {formatPersianDate(dateWindow[dateWindow.length - 1], 'short')}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {onToggleDayOff && weekOffset === 0 && (
            <button
              type="button"
              onClick={() => onToggleDayOff(today)}
              className={`stats-off-btn cursor-pointer ${offDaySet.has(today) ? 'is-on' : ''}`}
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
            className="stats-nav-btn cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title="هفته بعد"
          >
            هفته بعد
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </StaggerItem>

      <StaggerItem><PeriodDetails sessions={sessions} exams={exams} subject={subjectFilter} end={anchorDay}/></StaggerItem>
      {/* Summary stat tiles */}
      <StaggerItem className="report-summary stats-summary grid grid-cols-2 lg:grid-cols-4">
        <Card padding="sm" className="stats-stat is-blue space-y-1.5">
          <div className="stats-stat-head">
            <span className="stats-stat-label">مجموع مطالعه</span>
            <span className="stats-stat-icon" aria-hidden="true">
              <Clock3 className="w-4 h-4" />
            </span>
          </div>
          <div className="stats-stat-value tabular-nums">
            <CountUpNumber
              value={totalMinutes}
              formatter={(m) => formatStudyDuration(m, true)}
            />
          </div>
          <div className="stats-stat-sub tabular-nums">
            میانگین روزانه: {fmtHM(dailyAvgMinutes)}
          </div>
        </Card>

        <Card padding="sm" className="stats-stat is-violet space-y-1.5">
          <div className="stats-stat-head">
            <span className="stats-stat-label">تست‌های ثبت‌شده</span>
            <span className="stats-stat-icon" aria-hidden="true">
              <ListChecks className="w-4 h-4" />
            </span>
          </div>
          <div className="stats-stat-value tabular-nums">
            <CountUpNumber value={totalTests} /> <span className="stats-stat-unit">تست</span>
          </div>
          <div className="stats-stat-sub is-positive tabular-nums">
            {totalTests > 0 && <div>{faNum(answered)} پاسخ · {faNum(blank)} نزده{unscored ? ` · ${faNum(unscored)} بدون تفکیک` : ''}</div>}
            میانگین آزمون: {avgExamPercent !== null ? fmtPercent(avgExamPercent) : '—'}
          </div>
        </Card>

        <Card padding="sm" className="stats-stat is-green space-y-1.5">
          <div className="stats-stat-head">
            <span className="stats-stat-label">تحقق هدف مطالعه</span>
            <span className="stats-stat-icon" aria-hidden="true">
              <Target className="w-4 h-4" />
            </span>
          </div>
          <div className="stats-stat-value tabular-nums">
            {goalDays ? <><CountUpNumber value={goalCompletionPct} />٪</> : 'بدون هدف'}
          </div>
          <div className="stats-goal-bar" role="presentation">
            <span style={{ width: `${goalCompletionPct}%` }} />
          </div>
          {goalDays < daysCount && <div className="stats-stat-sub">هدف برای {faNum(goalDays)} روز غیرتعطیل</div>}
        </Card>

        <Card padding="sm" className="stats-stat is-amber space-y-1.5">
          <div className="stats-stat-head">
            <span className="stats-stat-label">ثبات و پیوستگی</span>
            <span className="stats-stat-icon" aria-hidden="true">
              <Flame className="w-4 h-4" />
            </span>
          </div>
          <div className="stats-stat-value tabular-nums">
            <CountUpNumber value={consistencyPct} />٪
          </div>
          <div className="stats-stat-sub tabular-nums">
            {toPersianDigits(activeDaysCount)} روز فعال از {toPersianDigits(daysCount)} روز
          </div>
        </Card>
      </StaggerItem>

      {/* Main charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5">
        <StaggerItem className="lg:col-span-7">
          <Card padding="md" className="stats-panel space-y-3 h-full">
            <div className="stats-panel-head">
              <div className="flex items-center gap-2 min-w-0">
                <span className="stats-panel-icon" aria-hidden="true">
                  <BarChart3 className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-[var(--ink-primary)] truncate">
                  نمودار مطالعه روزانه (ساعت)
                </h3>
              </div>
              <span className="stats-panel-chip">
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
          <Card padding="md" className="stats-panel space-y-3 h-full flex flex-col justify-between">
            <div className="stats-panel-head">
              <div className="flex items-center gap-2 min-w-0">
                <span className="stats-panel-icon is-violet" aria-hidden="true">
                  <PieChart className="w-4 h-4" />
                </span>
                <h3 className="text-sm font-bold text-[var(--ink-primary)] truncate">
                  سهم مطالعه هر درس
                </h3>
              </div>
              <span className="stats-panel-chip">این بازه</span>
            </div>

            {donutChartData.length > 0 ? (
              <div className="stats-donut-wrap">
                <AnimatedDonutChart
                  data={donutChartData}
                  animationKey={`stats-donut-${weekOffset}-${range}-${subjectFilter}`}
                />
              </div>
            ) : (
              <div className="stats-empty-donut">
                <PieChart className="w-6 h-6 opacity-50" />
                <span>هنوز مطالعه‌ای در این بازه ثبت نشده است.</span>
              </div>
            )}

            <div className="stats-legend space-y-2 pt-2 border-t border-[var(--border-hairline)]">
              {subjectBreakdown.map((sub) => (
                <div key={sub.id} className="stats-legend-row">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="stats-legend-dot"
                      style={{ backgroundColor: sub.color }}
                    />
                    <span className="text-xs font-semibold text-[var(--ink-primary)] truncate">{sub.name}</span>
                  </div>
                  <div className="flex items-center gap-2.5 tabular-nums text-[var(--ink-muted)] text-[11px] shrink-0">
                    <span>{toPersianDigits(sub.hours)} ساعت</span>
                    <span className="stats-legend-share">{toPersianDigits(sub.share)}٪</span>
                  </div>
                  <span className="stats-legend-track" aria-hidden="true">
                    <span style={{ width: `${Math.min(100, sub.share)}%`, backgroundColor: sub.color }} />
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </StaggerItem>
      </div>

      {/* AI Performance Insights (YarNew intelligence preserved) */}
      <StaggerItem>
        <Card padding="md" className="stats-insights space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5">
              <span className="stats-insights-icon" aria-hidden="true">
                <Sparkles className="w-4 h-4" />
              </span>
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
              className="stats-refresh-btn cursor-pointer disabled:opacity-50 self-start sm:self-auto"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-[var(--accent-ink)] ${isInsightsLoading ? 'animate-spin' : ''}`}
              />
              <span>بروزرسانی تحلیل</span>
            </button>
          </div>

          {isInsightsLoading ? (
            <div className="stats-insights-loading">
              <span className="stats-insights-spinner">
                <RefreshCw className="w-4 h-4 animate-spin" />
              </span>
              <span>در حال واکاوی داده‌های مطالعه…</span>
            </div>
          ) : insightsError ? (
            <div className="stats-insights-error">
              <span>{insightsError}</span>
              <button
                type="button"
                onClick={fetchInsights}
                className="stats-retry-btn cursor-pointer shrink-0"
              >
                تلاش مجدد
              </button>
            </div>
          ) : insights ? (
            <div className="space-y-3 text-xs">
              <p className="stats-insights-summary">{insights.summary}</p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <div className="stats-insight-col is-success">
                  <div className="stats-insight-title">
                    <span className="stats-insight-chip"><CheckCircle2 className="w-3.5 h-3.5" /></span>
                    <span>نقاط قوت</span>
                  </div>
                  <ul>
                    {insights.strengths.map((s, i) => (
                      <li key={i} className="stats-insight-item">{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="stats-insight-col is-warning">
                  <div className="stats-insight-title">
                    <span className="stats-insight-chip"><AlertTriangle className="w-3.5 h-3.5" /></span>
                    <span>چالش‌ها</span>
                  </div>
                  <ul>
                    {insights.weaknesses.map((w, i) => (
                      <li key={i} className="stats-insight-item">{w}</li>
                    ))}
                  </ul>
                </div>

                <div className="stats-insight-col is-accent">
                  <div className="stats-insight-title">
                    <span className="stats-insight-chip"><Lightbulb className="w-3.5 h-3.5" /></span>
                    <span>اقدام‌های پیشنهادی</span>
                  </div>
                  <ul>
                    {insights.actionItems.map((a, i) => (
                      <li key={i} className="stats-insight-item">{a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          ) : (
            <div className="stats-insights-empty">
              <span className="stats-insights-spinner"><Sparkles className="w-4 h-4" /></span>
              <span>پس از ثبت چند جلسه مطالعه، تحلیل هوشمند به صورت خودکار نمایش داده می‌شود.</span>
            </div>
          )}
        </Card>
      </StaggerItem>
    </StaggerGroup>
  );
};

export const StatsView = memo(StatsViewComponent);
StatsView.displayName = 'StatsView';
