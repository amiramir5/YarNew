import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Clock,
  Flame,
  FileCheck2,
  Percent,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Lightbulb,
} from 'lucide-react';
import { Exam, Session } from '../../types';
import { SUBJECTS } from '../../lib/constants';
import { StudyDistributionPieChart } from '../common/StudyDistributionPieChart';
import {
  faNum,
  fmtHM,
  fmtPercent,
  getWeekDays,
  studyDayKey,
} from '../../lib/jalali';
import { getPerformanceInsights } from '../../lib/ai';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
} from 'recharts';

interface StatsViewProps {
  sessions: Session[];
  exams: Exam[];
  streak: number;
}

interface InsightsData {
  status: string;
  strengths: string[];
  weaknesses: string[];
  actionItems: string[];
  summary: string;
}

export const StatsView: React.FC<StatsViewProps> = ({ sessions, exams, streak }) => {
  const today = studyDayKey();
  const weekDays = getWeekDays(today);
  const weekIsoSet = new Set(weekDays.map((w) => w.iso));

  const validSessions = sessions.filter((s) => !s.deleted_at);
  const weekSessions = validSessions.filter((s) => weekIsoSet.has(s.day));

  const weekSeconds = weekSessions.reduce((sum, s) => sum + s.seconds, 0);
  const weekMinutes = Math.round(weekSeconds / 60);

  const validExams = exams.filter((e) => !e.deleted_at);
  const avgExamPercent =
    validExams.length > 0
      ? Math.round(validExams.reduce((sum, e) => sum + e.percent, 0) / validExams.length)
      : null;

  const byDayMinutes: Record<string, number> = {};
  weekDays.forEach((wd) => {
    byDayMinutes[wd.iso] = Math.round(
      weekSessions
        .filter((s) => s.day === wd.iso)
        .reduce((sum, s) => sum + s.seconds, 0) / 60
    );
  });

  const subjectMinutesMap: Record<string, number> = {};
  SUBJECTS.forEach((s) => {
    subjectMinutesMap[s.id] = 0;
  });
  validSessions.forEach((s) => {
    subjectMinutesMap[s.subject] =
      (subjectMinutesMap[s.subject] || 0) + Math.round(s.seconds / 60);
  });

  const totalAllMinutes = Object.values(subjectMinutesMap).reduce((a, b) => a + b, 0);
  const activeDaysThisWeek = weekDays.filter((wd) => (byDayMinutes[wd.iso] || 0) > 0).length;
  const dailyAverage = activeDaysThisWeek > 0 ? Math.round(weekMinutes / activeDaysThisWeek) : 0;

  const [insights, setInsights] = useState<InsightsData | null>(null);
  const [isInsightsLoading, setIsInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState('');

  const fetchInsights = async () => {
    setIsInsightsLoading(true);
    setInsightsError('');
    try {
      const data = await getPerformanceInsights({
        weekMinutes,
        totalMinutes: totalAllMinutes,
        streak,
        testsCount: validSessions.reduce((s, it) => s + it.correct + it.wrong + it.blank, 0) + validExams.length,
        avgExamPercent,
        subjectMinutes: subjectMinutesMap,
      });
      setInsights(data);
    } catch (err: any) {
      setInsightsError(err.message || 'خطا در دریافت تحلیل عملکرد هوش مصنوعی');
    } finally {
      setIsInsightsLoading(false);
    }
  };

  useEffect(() => {
    if (!insights && (validSessions.length > 0 || validExams.length > 0)) {
      fetchInsights();
    }
  }, []);

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      <div>
        <span className="inline-block text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5] mb-0.5">
          تحلیل داده‌ها
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-[#141619] dark:text-[#F3F4F6]">
          آمار و روند هفتگی
        </h1>
        <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-0.5">
          گزارش مقایسه‌ای شنبه تا جمعه با تفکیک سهم دروس
        </p>
      </div>

      {/* 4 KPI Tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">مطالعه هفته</span>
            <Clock className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums" dir="ltr">
            {fmtHM(weekMinutes)}
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            میانگین روزانه: {fmtHM(dailyAverage)}
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">تداوم پیوسته</span>
            <Flame className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {faNum(streak)} روز
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            {faNum(activeDaysThisWeek)} روز فعال در هفته
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">تعداد آزمون‌ها</span>
            <FileCheck2 className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {faNum(validExams.length)}
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            کارنامه ثبت‌شده
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <div className="flex items-center justify-between text-[#767C86] dark:text-[#8E95A2] mb-1.5">
            <span className="text-[11px] font-bold">میانگین درصد</span>
            <Percent className="w-4 h-4 text-[#0F9D68] dark:text-[#22C58B]" />
          </div>
          <div className="text-xl sm:text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {avgExamPercent !== null ? fmtPercent(avgExamPercent) : '—'}
          </div>
          <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] mt-1 block">
            میانگین کل آزمون‌ها
          </span>
        </div>
      </div>

      {/* Weekly Bar Chart */}
      <div className="editorial-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <BarChart3 className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              نمودار مطالعه هفته
            </h2>
          </div>
          <span className="text-xs font-bold text-[#767C86] dark:text-[#8E95A2] tabular-nums">
            مجموع: {fmtHM(weekMinutes)}
          </span>
        </div>

        <div className="w-full h-56 pt-2" dir="ltr">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weekDays.map((wd) => ({
                day: wd.weekdayName,
                minutes: byDayMinutes[wd.iso] || 0,
                hoursFormatted: fmtHM(byDayMinutes[wd.iso] || 0),
                isToday: wd.iso === today,
              }))}
              margin={{ top: 12, right: 16, left: -16, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.12} />
              <XAxis
                dataKey="day"
                tick={{ fontSize: 11, fill: '#767C86' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 10, fill: '#767C86' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(val) => `${val}د`}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (active && payload && payload.length) {
                    const data = payload[0].payload as any;
                    return (
                      <div
                        dir="rtl"
                        className="bg-[#191B1F] text-[#F3F4F6] text-xs p-2.5 rounded-xl shadow-lg border border-white/10 space-y-1"
                      >
                        <span className="font-bold block text-[#93B4FF]">{data.day}</span>
                        <div className="flex items-center gap-2">
                          <span className="text-[#B4BAC4]">مطالعه:</span>
                          <span className="font-mono font-bold">
                            {data.hoursFormatted} ({faNum(data.minutes)} دقیقه)
                          </span>
                        </div>
                      </div>
                    );
                  }
                  return null;
                }}
              />
              <Bar dataKey="minutes" radius={[6, 6, 0, 0]} maxBarSize={36}>
                {weekDays.map((wd, index) => (
                  <Cell
                    key={`cell-${index}`}
                    fill={wd.iso === today ? '#2557D6' : '#94A3B8'}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* AI Performance Insights */}
      <div className="editorial-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[var(--border-hairline)]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#2557D6]/10 dark:bg-[#5B8AF5]/15 text-[#2557D6] dark:text-[#5B8AF5] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                تحلیل هوشمند عملکرد
              </h2>
              <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2]">
                نقاط قوت، چالش‌ها و راهکارهای ارتقا بر اساس داده‌های واقعی
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchInsights}
            disabled={isInsightsLoading}
            className="h-9 px-3 rounded-xl neu-btn-secondary text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5] ${isInsightsLoading ? 'animate-spin' : ''}`} />
            <span>بروزرسانی تحلیل</span>
          </button>
        </div>

        {isInsightsLoading ? (
          <div className="py-8 flex flex-col items-center justify-center gap-2 text-[#767C86] text-xs">
            <RefreshCw className="w-5 h-5 animate-spin text-[#2557D6]" />
            <span>در حال واکاوی داده‌های مطالعه…</span>
          </div>
        ) : insightsError ? (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-600 dark:text-rose-400 flex items-center justify-between gap-2">
            <span>{insightsError}</span>
            <button
              type="button"
              onClick={fetchInsights}
              className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold text-[11px] cursor-pointer shrink-0"
            >
              تلاش مجدد
            </button>
          </div>
        ) : insights ? (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-xl editorial-card-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <span className="block text-[10.5px] font-bold text-[#767C86] dark:text-[#8E95A2]">ارزیابی کلی:</span>
                <span className="text-sm font-black text-[#2557D6] dark:text-[#5B8AF5]">
                  {insights.status}
                </span>
              </div>
              <p className="text-xs text-[#4B515A] dark:text-[#B4BAC4] sm:max-w-md leading-relaxed">
                {insights.summary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="p-3.5 rounded-xl editorial-card-subtle space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#0F9D68] dark:text-[#22C58B]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>نقاط قوت</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#4B515A] dark:text-[#B4BAC4]">
                  {insights.strengths?.map((s, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#0F9D68] mt-1.5 shrink-0" />
                      <span>{s}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-xl editorial-card-subtle space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-400">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>نقاط نیازمند توجه</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#4B515A] dark:text-[#B4BAC4]">
                  {insights.weaknesses?.map((w, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 mt-1.5 shrink-0" />
                      <span>{w}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="p-3.5 rounded-xl editorial-card-subtle space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#2557D6] dark:text-[#5B8AF5]">
                  <Lightbulb className="w-3.5 h-3.5" />
                  <span>برنامه اقدام</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#4B515A] dark:text-[#B4BAC4]">
                  {insights.actionItems?.map((a, idx) => (
                    <li key={idx} className="flex items-start gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-[#2557D6] mt-1.5 shrink-0" />
                      <span>{a}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-5 text-center text-xs text-[#767C86] dark:text-[#8E95A2]">
            پس از ثبت چند جلسه مطالعه، تحلیل هوشمند به صورت خودکار نمایش داده می‌شود.
          </div>
        )}
      </div>

      {/* Study Time Distribution Pie Chart */}
      <StudyDistributionPieChart sessions={sessions} defaultPeriod="week" />
    </div>
  );
};
