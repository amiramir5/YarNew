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
  daysInJMonth,
  faNum,
  fmtHM,
  fmtPercent,
  isoFromJalali,
  jalaliMonthKey,
  jalaliPartsFromIso,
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
      const mk = jalaliMonthKey(s.day);
      if (!mk) return;
      if (!monthBuckets[mk]) monthBuckets[mk] = { sessions: [], exams: [] };
      monthBuckets[mk].sessions.push(s);
    });

  exams
    .filter((e) => !e.deleted_at)
    .forEach((e) => {
      const mk = jalaliMonthKey(e.day);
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

  const activeDays = new Set(selectedBucket.sessions.map((s) => s.day)).size;

  const [mYear, mMonth] = selectedMonthKey.split('-').map(Number);
  const totalDaysInMonth = daysInJMonth(mYear, mMonth);

  const dailyMinutes: number[] = [];
  for (let d = 1; d <= totalDaysInMonth; d++) {
    const iso = isoFromJalali(mYear, mMonth, d);
    const daySec = selectedBucket.sessions
      .filter((s) => s.day === iso)
      .reduce((sum, s) => sum + s.seconds, 0);
    dailyMinutes.push(Math.round(daySec / 60));
  }

  const maxMonthDayMins = Math.max(...dailyMinutes, 60);
  const months = [
    'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
    'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'
  ];

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-block text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5] mb-0.5">
            نمای کلان
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[#141619] dark:text-[#F3F4F6]">
            گزارش ماهانه و تداوم
          </h1>
          <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-0.5">
            بررسی ماه‌به‌ماه ساعات مطالعه، تست‌ها و میانگین آزمون‌ها
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <label className="text-xs font-bold text-[#767C86] dark:text-[#8E95A2]">ماه:</label>
          <select
            value={selectedMonthKey}
            onChange={(e) => setSelectedMonthKey(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-white dark:bg-[#191B1F] text-xs font-bold text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-[#2557D6]"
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
      </div>

      {/* 4 KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">مطالعه ماه</span>
            <Clock className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums" dir="ltr">
            {fmtHM(monthMinutes)}
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            {faNum(Math.round(monthMinutes / 60))} ساعت
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">تست‌های ماه</span>
            <Target className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {faNum(monthTests)}
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            میانگین: {faNum(activeDays > 0 ? Math.round(monthTests / activeDays) : 0)} در روز
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">میانگین آزمون‌ها</span>
            <FileCheck2 className="w-4 h-4 text-[#0F9D68] dark:text-[#22C58B]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {avgExamScore !== null ? fmtPercent(avgExamScore) : '—'}
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            {faNum(monthExams.length)} آزمون ثبت‌شده
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">روزهای فعال</span>
            <CalendarCheck className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {faNum(activeDays)} روز
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            از {faNum(totalDaysInMonth)} روز ماه
          </span>
        </div>
      </div>

      {/* Month Days Bar Chart */}
      <div className="editorial-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <TrendingUp className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              نمودار روز به روز مطالعه
            </h2>
          </div>
          <span className="text-[11px] text-[#767C86] dark:text-[#8E95A2]">به دقیقه</span>
        </div>

        <div className="flex items-end justify-between gap-1 sm:gap-1.5 h-44 pt-4 pb-1 overflow-x-auto no-scrollbar">
          {dailyMinutes.map((mins, idx) => {
            const dayNum = idx + 1;
            const heightPct = Math.max(4, Math.round((mins / maxMonthDayMins) * 100));

            return (
              <div
                key={dayNum}
                className="flex-1 min-w-[14px] flex flex-col items-center justify-end h-full gap-1 group"
                title={`روز ${dayNum}: ${mins} دقیقه`}
              >
                <div className="w-full bg-[#F0EFEA] dark:bg-[#202328] rounded-md h-full flex items-end p-0.5">
                  <div
                    className="w-full rounded-sm bg-[#2557D6] dark:bg-[#4B7BF5] group-hover:opacity-80 transition-opacity"
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
                <span className="text-[9.5px] font-mono text-[#767C86] dark:text-[#8E95A2] tabular-nums">
                  {faNum(dayNum)}
                </span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
