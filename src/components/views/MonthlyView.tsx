import React, { memo, useMemo, useState } from 'react';
import { testTotals } from '../../lib/sessionTotals';
import {
  Clock,
  Target,
  FileCheck2,
  CalendarCheck,
  TrendingUp,
  CalendarRange,
  BarChart3,
} from 'lucide-react';
import { Exam, Session } from '../../types';
import { monthlyPeriods } from '../../lib/monthlyPeriods';
import {written} from '../../lib/assessment';
import {
  AnimatedAreaTrendChart,
  AnimatedStudyBarChart,
} from '../charts/AnimatedCharts';
import { StaggerGroup, StaggerItem } from '../motion/MotionPrimitives';
import {
  daysInJMonth,
  faNum,
  fmtHM,
  fmtPercent,
  isoFromJalali,
  jalaliMonthKey,
  jalaliPartsFromIso,
  normalizeStudyDay,
  studyDayKey,
} from '../../lib/jalali';

interface MonthlyViewProps {
  sessions: Session[];
  exams: Exam[];
}

const PERSIAN_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
];
const EMPTY_BUCKET: { sessions: Session[]; exams: Exam[] } = { sessions: [], exams: [] };

const MonthlyViewComponent: React.FC<MonthlyViewProps> = ({ sessions, exams }) => {
  const today = studyDayKey();
  const todayJp = jalaliPartsFromIso(today) || [1405, 1, 1];
  const [curJy, curJm] = todayJp;

  const currentMonthKey = `${curJy}-${String(curJm).padStart(2, '0')}`;
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);

  // All derived chart inputs are memoized per account data so a parent
  // re-render (live timer, partner heartbeat, toasts…) never creates new
  // arrays for the memoized Recharts components and replays their animations.
  const monthBuckets = useMemo(() => {
    const buckets: Record<string, { sessions: Session[]; exams: Exam[] }> = {};
    sessions
      .filter((s) => !s.deleted_at)
      .forEach((s) => {
        const mk = jalaliMonthKey(normalizeStudyDay(s.day));
        if (!mk) return;
        if (!buckets[mk]) buckets[mk] = { sessions: [], exams: [] };
        buckets[mk].sessions.push(s);
      });
    exams
      .filter((e) => !e.deleted_at)
      .forEach((e) => {
        const mk = jalaliMonthKey(normalizeStudyDay(e.day));
        if (!mk) return;
        if (!buckets[mk]) buckets[mk] = { sessions: [], exams: [] };
        buckets[mk].exams.push(e);
      });
    return buckets;
  }, [sessions, exams]);

  const availableMonthKeys = useMemo(
    () => Array.from(new Set([currentMonthKey, ...Object.keys(monthBuckets)])).sort().reverse(),
    [currentMonthKey, monthBuckets]
  );

  const selectedBucket = monthBuckets[selectedMonthKey] || EMPTY_BUCKET;

  const { monthMinutes, monthTests, avgExamScore, activeDays } = useMemo(() => {
    const minutes = Math.round(selectedBucket.sessions.reduce((sum, s) => sum + s.seconds, 0) / 60);
    const tests = testTotals(selectedBucket.sessions).total;
    const monthExamsList = selectedBucket.exams.filter(e=>!written(e));
    const avg =
      monthExamsList.length > 0
        ? monthExamsList.reduce((sum, e) => sum + e.percent, 0) / monthExamsList.length
        : null;
    const active = new Set(selectedBucket.sessions.filter(s => s.seconds > 0).map((s) => normalizeStudyDay(s.day))).size;
    return { monthMinutes: minutes, monthTests: tests, avgExamScore: avg, activeDays: active };
  }, [selectedBucket]);

  const monthExams = selectedBucket.exams.filter(e=>!written(e));
  const [mYear, mMonth] = selectedMonthKey.split('-').map(Number);
  const totalDaysInMonth = daysInJMonth(mYear, mMonth);

  const dailySeconds = useMemo(() => {
    const arr: number[] = [];
    for (let d = 1; d <= totalDaysInMonth; d++) {
      const iso = isoFromJalali(mYear, mMonth, d);
      if (iso > today) break;
      const daySec = selectedBucket.sessions
        .filter((s) => normalizeStudyDay(s.day) === iso)
        .reduce((sum, s) => sum + s.seconds, 0);
      arr.push(daySec);
    }
    return arr;
  }, [selectedBucket, mYear, mMonth, totalDaysInMonth, today]);

  const dailyBarData = useMemo(
    () =>
      dailySeconds.map((seconds, idx) => ({
        label: faNum(idx + 1),
        hours: Math.round(seconds / 360) / 10,
      })),
    [dailySeconds]
  );

  const weeklyTrendData = useMemo(() =>
    monthlyPeriods(dailySeconds, totalDaysInMonth).map(period => ({
      ...period,
      label: `${faNum(period.start)} تا ${faNum(period.end)}`,
      value: period.averageHours,
    })), [dailySeconds, totalDaysInMonth]);

  const monthTitle = `${PERSIAN_MONTHS[mMonth - 1] || ''} ${faNum(mYear)}`;
  const activeDayAvgMinutes = activeDays > 0 ? Math.round(monthMinutes / activeDays) : 0;

  return (
    <StaggerGroup className="monthly-view space-y-4 sm:space-y-5">
      {/* Hero header + month picker */}
      <StaggerItem className="monthly-hero relative overflow-hidden rounded-[26px] border p-4 sm:p-5">
        <div className="relative z-[1] flex flex-col gap-3.5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <span className="monthly-eyebrow inline-flex items-center gap-1.5 text-[11px] font-extrabold">
                <CalendarRange className="w-3.5 h-3.5" />
                نمای کلان
              </span>
              <h1 className="text-xl sm:text-2xl font-black text-[var(--ink-primary)] leading-tight">
                گزارش ماهانه و تداوم
              </h1>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                بررسی ماه‌به‌ماه ساعات مطالعه، تست‌ها و میانگین آزمون‌ها
              </p>
            </div>
            <span className="monthly-hero-icon shrink-0" aria-hidden="true">
              <CalendarRange className="w-5 h-5" />
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="report-month" className="monthly-month-label">
              ماه گزارش
            </label>
            <select
              id="report-month"
              value={selectedMonthKey}
              onChange={(e) => setSelectedMonthKey(e.target.value)}
              className="yar-select yar-select-compact yar-input monthly-month-select min-h-11 rounded-2xl"
            >
              {availableMonthKeys.map((mk) => {
                const [y, m] = mk.split('-').map(Number);
                return (
                  <option key={mk} value={mk}>
                    {PERSIAN_MONTHS[m - 1]} {faNum(y)}
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      </StaggerItem>

      {/* 4 KPI Tiles */}
      <StaggerItem className="report-summary monthly-summary grid grid-cols-2 lg:grid-cols-4">
        <div className="yar-surface monthly-stat is-blue">
          <div className="monthly-stat-head">
            <span className="monthly-stat-label">مطالعه ماه</span>
            <span className="monthly-stat-icon" aria-hidden="true">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="monthly-stat-value font-mono" dir="ltr">
            {fmtHM(monthMinutes)}
          </div>
          <span className="monthly-stat-sub">
            میانگین روزانه: {fmtHM(activeDayAvgMinutes)}
          </span>
        </div>

        <div className="yar-surface monthly-stat is-amber">
          <div className="monthly-stat-head">
            <span className="monthly-stat-label">تست‌های ماه</span>
            <span className="monthly-stat-icon" aria-hidden="true">
              <Target className="w-4 h-4" />
            </span>
          </div>
          <div className="monthly-stat-value font-mono">{faNum(monthTests)}</div>
          <span className="monthly-stat-sub">
            میانگین: {faNum(activeDays > 0 ? Math.round(monthTests / activeDays) : 0)} در روز
          </span>
        </div>

        <div className="yar-surface monthly-stat is-green">
          <div className="monthly-stat-head">
            <span className="monthly-stat-label">میانگین آزمون‌ها</span>
            <span className="monthly-stat-icon" aria-hidden="true">
              <FileCheck2 className="w-4 h-4" />
            </span>
          </div>
          <div className="monthly-stat-value font-mono">
            {avgExamScore !== null ? fmtPercent(avgExamScore) : '—'}
          </div>
          <span className="monthly-stat-sub">
            {faNum(monthExams.length)} آزمون ثبت‌شده
          </span>
        </div>

        <div className="yar-surface monthly-stat is-violet">
          <div className="monthly-stat-head">
            <span className="monthly-stat-label">روزهای فعال</span>
            <span className="monthly-stat-icon" aria-hidden="true">
              <CalendarCheck className="w-4 h-4" />
            </span>
          </div>
          <div className="monthly-stat-value font-mono">{faNum(activeDays)} روز</div>
          <span className="monthly-stat-sub">
            از {faNum(totalDaysInMonth)} روز ماه
          </span>
        </div>
      </StaggerItem>

      {/* Weekly Trend Area Chart + Month Days Bar Chart */}
      <StaggerItem className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 yar-surface monthly-panel rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="monthly-panel-head">
            <div className="flex items-center gap-2 min-w-0">
              <span className="monthly-panel-icon" aria-hidden="true">
                <TrendingUp className="w-4 h-4" />
              </span>
              <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] truncate">
                میانگین مطالعهٔ روزانه
              </h2>
            </div>
            <span className="monthly-panel-chip">{monthTitle}</span>
          </div>
          <AnimatedAreaTrendChart
            data={weeklyTrendData}
            gradientId="monthlyTrendGrad"
            strokeColor="var(--accent)"
            unitSuffix=" ساعت"
            tooltipSeriesLabel="میانگین روزانه"
            animationKey={`month-trend-${selectedMonthKey}`}
          />
          <p className="text-xs text-[var(--ink-muted)]">مجموع مطالعه در هر بازه{selectedMonthKey === currentMonthKey ? ' تا امروز' : ''}</p>
          <dl className="grid grid-cols-2 gap-2 text-xs">
            {weeklyTrendData.map(({ label, elapsed, seconds }) => (
              <div key={label} className="flex flex-wrap justify-between gap-1 rounded-xl bg-[var(--surface-2)] p-2">
                <dt>روز {label}</dt>
                <dd className="font-bold">{elapsed ? fmtHM(Math.round(seconds / 60)) : '—'}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="lg:col-span-7 yar-surface monthly-panel rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="monthly-panel-head">
            <div className="flex items-center gap-2 min-w-0">
              <span className="monthly-panel-icon is-violet" aria-hidden="true">
                <BarChart3 className="w-4 h-4" />
              </span>
              <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] truncate">
                نمودار روز به روز مطالعه
              </h2>
            </div>
            <span className="monthly-panel-chip">بر حسب ساعت</span>
          </div>
          <AnimatedStudyBarChart
            data={dailyBarData}
            maxBarSize={14}
            tooltipLabel="مطالعه روزانه"
            animationKey={`month-bars-${selectedMonthKey}`}
          />
        </div>
      </StaggerItem>
    </StaggerGroup>
  );
};

export const MonthlyView = memo(MonthlyViewComponent);
MonthlyView.displayName = 'MonthlyView';
