import React, { useState } from 'react';
import {
  Clock,
  Target,
  FileCheck2,
  CalendarCheck,
  TrendingUp,
} from 'lucide-react';
import { Exam, Session } from '../../types';
import {
  AnimatedAreaTrendChart,
  AnimatedStudyBarChart,
} from '../charts/AnimatedCharts';
import { StaggerGroup, StaggerItem } from '../motion/MotionPrimitives';
import {
  daysInJMonth,
  getWeekDays,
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

export const MonthlyView: React.FC<MonthlyViewProps> = ({ sessions, exams }) => {
  const today = studyDayKey();
  const todayJp = jalaliPartsFromIso(today) || [1405, 1, 1];
  const [curJy, curJm] = todayJp;

  const currentMonthKey = `${curJy}-${String(curJm).padStart(2, '0')}`;
  const [selectedMonthKey, setSelectedMonthKey] = useState(currentMonthKey);

  const monthBuckets: Record<string, { sessions: Session[]; exams: Exam[] }> = {};

  sessions
    .filter((s) => !s.deleted_at)
    .forEach((s) => {
      const mk = jalaliMonthKey(normalizeStudyDay(s.day));
      if (!mk) return;
      if (!monthBuckets[mk]) monthBuckets[mk] = { sessions: [], exams: [] };
      monthBuckets[mk].sessions.push(s);
    });

  exams
    .filter((e) => !e.deleted_at)
    .forEach((e) => {
      const mk = jalaliMonthKey(normalizeStudyDay(e.day));
      if (!mk) return;
      if (!monthBuckets[mk]) monthBuckets[mk] = { sessions: [], exams: [] };
      monthBuckets[mk].exams.push(e);
    });

  const availableMonthKeys = Array.from(
    new Set([currentMonthKey, ...Object.keys(monthBuckets)])
  ).sort().reverse();

  const selectedBucket = monthBuckets[selectedMonthKey] || { sessions: [], exams: [] };
  const monthMinutes = Math.round(selectedBucket.sessions.reduce((sum, s) => sum + s.seconds, 0) / 60);
  const monthTests = selectedBucket.sessions.reduce((sum, s) => sum + s.correct + s.wrong + s.blank, 0);
  const monthExams = selectedBucket.exams;
  const avgExamScore =
    monthExams.length > 0
      ? monthExams.reduce((sum, e) => sum + e.percent, 0) / monthExams.length
      : null;

  const activeDays = new Set(selectedBucket.sessions.map((s) => normalizeStudyDay(s.day))).size;

  const [mYear, mMonth] = selectedMonthKey.split('-').map(Number);
  const totalDaysInMonth = daysInJMonth(mYear, mMonth);

  const dailyMinutes: number[] = [];
  for (let d = 1; d <= totalDaysInMonth; d++) {
    const iso = isoFromJalali(mYear, mMonth, d);
    if(iso>studyDayKey()) break;
    const daySec = selectedBucket.sessions
      .filter((s) => normalizeStudyDay(s.day) === iso)
      .reduce((sum, s) => sum + s.seconds, 0);
    dailyMinutes.push(Math.round(daySec / 60));
  }

  const maxMonthDayMins = Math.max(...dailyMinutes, 60);
  const months = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
  ];

  const dailyBarData = dailyMinutes.map((mins, idx) => ({
    label: faNum(idx + 1),
    hours: Math.round((mins / 60) * 10) / 10,
  }));

  const weeks = new Map<string,number>();
  dailyMinutes.forEach((minutes,i)=>{
    const start=getWeekDays(isoFromJalali(mYear,mMonth,i+1))[0].iso;
    weeks.set(start,(weeks.get(start)||0)+minutes);
  });
  const weeklyTrendData = [...weeks].map(([start,sumMins],w) => {
    return {
      label: `هفته ${faNum(w + 1)}${getWeekDays(start)[6].iso>studyDayKey()?' ناتمام':''}`,
      value: Math.round((sumMins / 60) * 10) / 10,
    };
  });

  return (
    <StaggerGroup className="space-y-4 sm:space-y-5">
      <StaggerItem className="analysis-header flex flex-wrap items-end justify-between gap-3">
        <div>
          <span className="inline-block text-[11px] font-bold text-[var(--accent-ink)] mb-0.5">
            نمای کلان
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[var(--ink-primary)]">
            گزارش ماهانه و تداوم
          </h1>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">
            بررسی ماه‌به‌ماه ساعات مطالعه، تست‌ها و میانگین آزمون‌ها
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <label htmlFor="report-month" className="text-sm font-bold text-[var(--ink-secondary)]">ماه گزارش</label>
          <select
            id="report-month"
            value={selectedMonthKey}
            onChange={(e) => setSelectedMonthKey(e.target.value)}
            className="h-9 rounded-xl yar-input px-3 text-xs font-bold"
          >
            {availableMonthKeys.map((mk) => {
              const [y, m] = mk.split('-').map(Number);
              return (
                <option key={mk} value={mk}>
                  {months[m - 1]} {faNum(y)}
                </option>
              );
            })}
          </select>
        </div>
      </StaggerItem>

      {/* 4 KPI Tiles */}
      <StaggerItem className="report-summary grid grid-cols-2 lg:grid-cols-4">
        <div className="yar-surface rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[var(--ink-muted)] mb-1.5">
            <span className="text-[11px] font-bold">مطالعه ماه</span>
            <Clock className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[var(--ink-primary)] tabular-nums" dir="ltr">
            {fmtHM(monthMinutes)}
          </div>
        </div>

        <div className="yar-surface rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[var(--ink-muted)] mb-1.5">
            <span className="text-[11px] font-bold">تست‌های ماه</span>
            <Target className="w-4 h-4 text-[var(--warning)]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[var(--ink-primary)] tabular-nums">
            {faNum(monthTests)}
          </div>
          <span className="text-[10.5px] text-[var(--ink-muted)] mt-1 block">
            میانگین: {faNum(activeDays > 0 ? Math.round(monthTests / activeDays) : 0)} در روز
          </span>
        </div>

        <div className="yar-surface rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[var(--ink-muted)] mb-1.5">
            <span className="text-[11px] font-bold">میانگین آزمون‌ها</span>
            <FileCheck2 className="w-4 h-4 text-[var(--success)]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[var(--ink-primary)] tabular-nums">
            {avgExamScore !== null ? fmtPercent(avgExamScore) : '—'}
          </div>
          <span className="text-[10.5px] text-[var(--ink-muted)] mt-1 block">
            {faNum(monthExams.length)} آزمون ثبت‌شده
          </span>
        </div>

        <div className="yar-surface rounded-2xl p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[var(--ink-muted)] mb-1.5">
            <span className="text-[11px] font-bold">روزهای فعال</span>
            <CalendarCheck className="w-4 h-4 text-[var(--accent-ink)]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[var(--ink-primary)] tabular-nums">
            {faNum(activeDays)} روز
          </div>
          <span className="text-[10.5px] text-[var(--ink-muted)] mt-1 block">
            از {faNum(totalDaysInMonth)} روز ماه
          </span>
        </div>
      </StaggerItem>

      {/* Weekly Trend Area Chart + Month Days Bar Chart */}
      <StaggerItem className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-5 yar-surface rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
            <TrendingUp className="w-4 h-4 text-[var(--accent-ink)]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
              روند هفتگی ماه
            </h2>
          </div>
          <AnimatedAreaTrendChart
            data={weeklyTrendData}
            gradientId="monthlyTrendGrad"
            strokeColor="var(--accent)"
            unitSuffix=" ساعت"
            tooltipSeriesLabel="مطالعه"
            animationKey={`month-trend-${selectedMonthKey}`}
          />
        </div>

        <div className="lg:col-span-7 yar-surface rounded-3xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--accent-ink)]" />
              <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                نمودار روز به روز مطالعه
              </h2>
            </div>
            <span className="text-[11px] text-[var(--ink-muted)]">بر حسب ساعت</span>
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
