import React, { useState } from 'react';
import {
  Calendar,
  Clock,
  Flame,
  Percent,
  Play,
  Settings as SettingsIcon,
  Target,
  BookOpenCheck,
  CalendarCheck,
  Sparkles,
  Users,
  Hourglass,
  ChevronDown,
  ChevronUp,
  Archive,
  History,
  Plus,
  ArrowLeft,
  BarChart2,
} from 'lucide-react';
import { AppSettings, DailyPlan, Exam, MistakeCard, Session, ViewId } from '../../types';
import {
  calcDaysLeft,
  calcKonkoorPercent,
  daysInJMonth,
  faNum,
  formatPersianDate,
  fmtHM,
  fmtPercent,
  isoFromJalali,
  jalaliMonthKey,
  jalaliPartsFromIso,
  parseIso,
  studyDayKey,
} from '../../lib/jalali';
import { getSubject } from '../../lib/constants';
import { Subject3DIcon } from '../common/Subject3DIcon';
import { getStoredPartnerState, getCoupleSettings, CoupleMemberState } from '../../lib/coupleSync';
import { ProactiveAiBanner } from '../common/ProactiveAiBanner';
import heroStudyImg from '../../assets/illustrations/hero-study.jpg';

interface HomeViewProps {
  sessions: Session[];
  exams?: Exam[];
  mistakes?: MistakeCard[];
  plans?: DailyPlan[];
  settings: AppSettings;
  streak?: number;
  liveTimerSeconds: number;
  isTimerRunning: boolean;
  activeTimerSubject?: string;
  partnerState?: CoupleMemberState;
  onNavigate: (view: ViewId) => void;
  onEditExamDate: () => void;
  onOpenQuickSessionModal: () => void;
  onSavePlan?: (plan: DailyPlan) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  sessions,
  exams = [],
  mistakes = [],
  plans = [],
  settings,
  streak: propStreak,
  liveTimerSeconds,
  isTimerRunning,
  partnerState: propPartnerState,
  onNavigate,
  onEditExamDate,
  onOpenQuickSessionModal,
  onSavePlan = () => {},
}) => {
  const [showPastArchive, setShowPastArchive] = useState(false);
  const [showAnalyticsMobile, setShowAnalyticsMobile] = useState(false);
  const today = studyDayKey();
  const daysLeft = calcDaysLeft(settings.examDate);

  const coupleConfig = getCoupleSettings();
  const partnerLive = propPartnerState || getStoredPartnerState();
  const partnerTodayMins = Math.round(partnerLive.todaySeconds / 60);

  const todaySessions = (sessions || []).filter(
    (s) => s && !s.deleted_at && s.day === today
  );

  const todayStaticSeconds = todaySessions.reduce((sum, s) => sum + (s.seconds || 0), 0);
  const totalTodaySeconds = todayStaticSeconds + (liveTimerSeconds || 0);
  const currentMinutes = Math.round(totalTodaySeconds / 60);

  const todayTests = todaySessions.reduce(
    (sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0),
    0
  );
  const todayCorrect = todaySessions.reduce((sum, s) => sum + (s.correct || 0), 0);
  const todayWrong = todaySessions.reduce((sum, s) => sum + (s.wrong || 0), 0);
  const todayBlank = todaySessions.reduce((sum, s) => sum + (s.blank || 0), 0);
  const todayPercent = todayTests > 0 ? calcKonkoorPercent(todayCorrect, todayWrong, todayBlank) : 0;

  const targetMinutes = settings.dailyGoalMinutes || 600;
  const targetTests = settings.dailyGoalTests || 100;
  const goalPercent = Math.min(100, Math.round((currentMinutes / targetMinutes) * 100));

  const uniqueDays = Array.from(
    new Set((sessions || []).filter((s) => s && !s.deleted_at).map((s) => s.day))
  ).sort();
  let computedStreak = 0;
  if (uniqueDays.length > 0) {
    let checkDay = today;
    if (uniqueDays.includes(checkDay)) {
      while (uniqueDays.includes(checkDay)) {
        computedStreak++;
        const p = parseIso(checkDay);
        if (!p) break;
        const d = new Date(p[0], p[1] - 1, p[2]);
        d.setDate(d.getDate() - 1);
        checkDay = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      }
    }
  }
  const streak = propStreak !== undefined ? propStreak : computedStreak;

  const weekDays: Array<{ iso: string; weekdayName: string }> = [];
  for (let i = 6; i >= 0; i--) {
    const p = parseIso(today);
    if (p) {
      const d = new Date(p[0], p[1] - 1, p[2]);
      d.setDate(d.getDate() - i);
      const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      weekDays.push({
        iso,
        weekdayName: formatPersianDate(iso, 'weekday').split(' ')[0],
      });
    }
  }

  const byDayMinutes: Record<string, number> = {};
  (sessions || [])
    .filter((s) => s && !s.deleted_at)
    .forEach((s) => {
      byDayMinutes[s.day] = (byDayMinutes[s.day] || 0) + Math.round((s.seconds || 0) / 60);
    });
  byDayMinutes[today] = (byDayMinutes[today] || 0) + Math.round((liveTimerSeconds || 0) / 60);
  const maxWeekMinutes = Math.max(targetMinutes, ...weekDays.map((w) => byDayMinutes[w.iso] || 0));

  const todayJp = jalaliPartsFromIso(today) || [1405, 1, 1];
  const [curJy, curJm] = todayJp;
  const curMonthDays = Math.max(28, Math.min(31, daysInJMonth(curJy, curJm) || 30));
  const firstDayOfMonthIso = isoFromJalali(curJy, curJm, 1);
  const firstDayP = parseIso(firstDayOfMonthIso);
  const firstDayDt = firstDayP ? new Date(firstDayP[0], firstDayP[1] - 1, firstDayP[2]) : new Date();
  const firstDayJsDay = Number.isFinite(firstDayDt.getDay()) ? firstDayDt.getDay() : 0;
  const startOffset = Math.max(0, Math.min(6, (firstDayJsDay + 1) % 7));

  const monthDayMap: Record<string, number> = {};
  (sessions || [])
    .filter((s) => s && !s.deleted_at && jalaliMonthKey(s.day) === `${curJy}-${String(curJm).padStart(2, '0')}`)
    .forEach((s) => {
      monthDayMap[s.day] = (monthDayMap[s.day] || 0) + Math.round((s.seconds || 0) / 60);
    });
  if (jalaliMonthKey(today) === `${curJy}-${String(curJm).padStart(2, '0')}`) {
    monthDayMap[today] = (monthDayMap[today] || 0) + Math.round((liveTimerSeconds || 0) / 60);
  }

  const getHeatLevel = (mins: number) => {
    if (!mins || mins <= 0) return 0;
    if (mins < 240) return 1;
    if (mins < 420) return 2;
    if (mins < 540) return 3;
    if (mins <= 720) return 4;
    return 5;
  };

  const heatBgClasses = [
    'bg-[#F0EFEA] dark:bg-[#202328] text-[#767C86] dark:text-[#6B7280]',
    'bg-[#DBEAFE] dark:bg-[#1E2E4D] text-[#1E40AF] dark:text-[#93C5FD]',
    'bg-[#93C5FD] dark:bg-[#254480] text-[#1E3A8A] dark:text-[#DBEAFE]',
    'bg-[#3B82F6] dark:bg-[#3563D8] text-white',
    'bg-[#2557D6] dark:bg-[#4B7BF5] text-white font-bold',
    'bg-[#16338A] dark:bg-[#7BA4FF] text-white dark:text-[#111214] font-black',
  ];

  const pastSessions = [...(sessions || [])]
    .filter((s) => s && !s.deleted_at && s.day !== today)
    .sort((a, b) => b.created_at - a.created_at);

  return (
    <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-150">
      {/* 1. Soft Periwinkle-Indigo Hero Countdown Card */}
      <section className="hero-periwinkle rounded-2xl p-4 sm:p-5 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 text-[11px] text-[#475569] dark:text-[#94A3B8]">
            <span className="font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              سلام، {coupleConfig.myName}!
            </span>
            <span>·</span>
            <span className="truncate">{formatPersianDate(today, 'weekday')}</span>
          </div>

          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="font-black text-2xl sm:text-3xl tracking-tight font-mono leading-none text-[#2563EB] dark:text-[#60A5FA] tabular-nums">
              {faNum(daysLeft)}
            </span>
            <span className="text-xs sm:text-sm font-extrabold text-[#0F172A] dark:text-[#F8FAFC]">
              روز تا {settings.examTitle}
            </span>
            <button
              type="button"
              onClick={onEditExamDate}
              className="text-[10.5px] font-bold text-[#64748B] hover:text-[#2563EB] dark:hover:text-[#60A5FA] inline-flex items-center gap-0.5 cursor-pointer"
              title="تغییر تاریخ کنکور"
            >
              <SettingsIcon className="w-3 h-3" />
              <span>تغییر</span>
            </button>
          </div>
        </div>

        <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden border border-[#2563EB]/15 bg-white/80 dark:bg-[#131C31]/80 shrink-0 shadow-xs">
          <img
            src={heroStudyImg}
            alt="میز مطالعه کنکوریار"
            className="w-full h-full object-cover dark:brightness-95"
          />
        </div>
      </section>

      {/* 2. Compact Today Progress + 3-in-1 KPI Row + Primary CTA (Above the Fold!) */}
      <section className="editorial-card p-3.5 sm:p-4 space-y-3">
        {/* Progress Header */}
        <div className="flex items-center justify-between text-xs">
          <div className="flex items-center gap-1.5 font-extrabold text-[#141619] dark:text-[#F3F4F6]">
            <Target className="w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5]" />
            <span>پیشرفت هدف امروز</span>
          </div>
          <span className="font-mono font-black text-[#2557D6] dark:text-[#5B8AF5] tabular-nums">
            {fmtPercent(goalPercent)}
          </span>
        </div>

        <div className="w-full h-2 rounded-full bg-[#F0EFEA] dark:bg-[#202328] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500 bg-[#2557D6] dark:bg-[#4B7BF5]"
            style={{ width: `${goalPercent}%` }}
          />
        </div>

        {/* 3 Compact KPIs side-by-side */}
        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="p-2.5 rounded-xl editorial-card-subtle">
            <span className="text-[10px] font-bold text-[#767C86] dark:text-[#8E95A2] block">
              مطالعه امروز
            </span>
            <span className="text-sm sm:text-base font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums block mt-0.5" dir="ltr">
              {fmtHM(currentMinutes)}
            </span>
            <span className="text-[9.5px] text-[#767C86] dark:text-[#8E95A2] block">
              از {fmtHM(targetMinutes)}
            </span>
          </div>

          <div className="p-2.5 rounded-xl editorial-card-subtle">
            <span className="text-[10px] font-bold text-[#767C86] dark:text-[#8E95A2] block">
              تست امروز
            </span>
            <span className="text-sm sm:text-base font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums block mt-0.5">
              {faNum(todayTests)}
            </span>
            <span className="text-[9.5px] text-[#767C86] dark:text-[#8E95A2] block">
              از {faNum(targetTests)}
            </span>
          </div>

          <div className="p-2.5 rounded-xl editorial-card-subtle">
            <span className="text-[10px] font-bold text-[#767C86] dark:text-[#8E95A2] block">
              {todayTests > 0 ? 'تسلط امروز' : 'تداوم'}
            </span>
            <span className="text-sm sm:text-base font-black font-mono text-[#0F9D68] dark:text-[#22C58B] tabular-nums block mt-0.5">
              {todayTests > 0 ? fmtPercent(todayPercent) : `${faNum(streak)} روز`}
            </span>
            <span className="text-[9.5px] text-[#767C86] dark:text-[#8E95A2] block flex items-center justify-center gap-0.5">
              {todayTests > 0 ? <Percent className="w-2.5 h-2.5" /> : <Flame className="w-2.5 h-2.5 text-amber-500" />}
              <span>{todayTests > 0 ? 'با منفی' : 'پیوسته'}</span>
            </span>
          </div>
        </div>

        {/* Primary CTA + Quick Log */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('timer')}
            className="flex-1 h-10 rounded-xl neu-btn-primary text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            <span>{isTimerRunning ? 'ادامه پارت فعال' : 'شروع مطالعه'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenQuickSessionModal}
            className="h-10 px-3 rounded-xl neu-btn-secondary text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5]" />
            <span>ثبت دستی</span>
          </button>
        </div>
      </section>

      {/* 3. Compact Shared Study Live Strip */}
      <button
        type="button"
        onClick={() => onNavigate('couple')}
        className="w-full editorial-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-right hover:border-[#2557D6]/30 transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#0F9D68]/12 dark:bg-[#22C58B]/15 text-[#0F9D68] dark:text-[#22C58B] flex items-center justify-center shrink-0">
            <Users className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-extrabold text-[#141619] dark:text-[#F3F4F6] truncate">
                {coupleConfig.partnerName}
              </span>
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  partnerLive.isStudying ? 'bg-[#0F9D68] animate-pulse' : 'bg-[#767C86]'
                }`}
              />
              <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] truncate">
                {partnerLive.isStudying
                  ? partnerLive.subjectName
                  : 'آماده پارت'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="font-mono text-xs font-black text-[#0F9D68] dark:text-[#22C58B] tabular-nums" dir="ltr">
            {fmtHM(partnerTodayMins)}
          </span>
          <ArrowLeft className="w-3.5 h-3.5 text-[#767C86]" />
        </div>
      </button>

      {/* 4. Compact 3x2 (Mobile) / 6x1 (Desktop) Quick Access Grid */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
        {[
          { id: 'plan' as ViewId, label: 'برنامه', icon: CalendarCheck },
          { id: 'mistakes' as ViewId, label: 'لایتنر', icon: BookOpenCheck },
          { id: 'exams' as ViewId, label: 'آزمون‌ها', icon: Target },
          { id: 'sim' as ViewId, label: 'شبیه‌ساز', icon: Hourglass },
          { id: 'ai' as ViewId, label: 'مشاور AI', icon: Sparkles },
          { id: 'stats' as ViewId, label: 'آمار هفته', icon: BarChart2 },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="editorial-card px-3 py-2.5 flex items-center sm:flex-col justify-center gap-1.5 shrink-0 hover:border-[#2557D6]/35 cursor-pointer min-h-[42px]"
            >
              <Icon className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" strokeWidth={2} />
              <span className="text-[11px] font-bold text-[#141619] dark:text-[#F3F4F6] whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Proactive AI Counselor Banner */}
      {settings.ai.proactiveEnabled !== false && (
        <ProactiveAiBanner
          sessions={sessions}
          exams={exams}
          mistakes={mistakes}
          plans={plans}
          settings={settings}
          onSavePlan={onSavePlan}
          onNavigate={onNavigate}
        />
      )}

      {/* 5. Today's Sessions (Compact List) */}
      <section className="editorial-card p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              پارت‌های امروز
            </h2>
            {todaySessions.length > 0 && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-[#2557D6]/10 text-[#2557D6] dark:bg-[#5B8AF5]/15 dark:text-[#93B4FF] tabular-nums">
                {faNum(todaySessions.length)}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={onOpenQuickSessionModal}
            className="text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5] cursor-pointer"
          >
            + ثبت پارت
          </button>
        </div>

        {todaySessions.length === 0 ? (
          <p className="text-center py-3 text-[11.5px] text-[#767C86] dark:text-[#8E95A2] editorial-card-subtle">
            هنوز پارتی برای امروز ثبت نشده است.
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {todaySessions.map((s) => {
              const subj = getSubject(s.subject);
              const mins = Math.round(s.seconds / 60);
              return (
                <div key={s.id} className="py-2 flex items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Subject3DIcon subject={subj} size="xs" />
                    <div className="min-w-0">
                      <span className="font-bold text-xs text-[#141619] dark:text-[#F3F4F6] block truncate">
                        {subj.name} {s.chapter ? `— ${s.chapter}` : ''}
                      </span>
                      <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] block truncate">
                        {s.type}
                      </span>
                    </div>
                  </div>
                  <div className="text-left shrink-0">
                    <span className="font-mono text-xs font-black text-[#141619] dark:text-[#F3F4F6] block tabular-nums" dir="ltr">
                      {fmtHM(mins)}
                    </span>
                    {(s.correct > 0 || s.wrong > 0) && (
                      <span className="text-[10px] text-[#2557D6] dark:text-[#5B8AF5] font-mono block tabular-nums">
                        +{faNum(s.correct)} / -{faNum(s.wrong)}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 6. Secondary Analytics (Collapsible on Mobile, Always Open on Desktop) */}
      <div className="lg:hidden">
        <button
          type="button"
          onClick={() => setShowAnalyticsMobile((v) => !v)}
          className="w-full editorial-card px-3.5 py-2.5 flex items-center justify-between text-xs font-bold text-[#141619] dark:text-[#F3F4F6] cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
            <span>نمودار ۷ روزه و نقشه حرارتی ماه</span>
          </span>
          {showAnalyticsMobile ? <ChevronUp className="w-4 h-4 text-[#767C86]" /> : <ChevronDown className="w-4 h-4 text-[#767C86]" />}
        </button>
      </div>

      <div className={`${showAnalyticsMobile ? 'grid' : 'hidden lg:grid'} grid-cols-1 lg:grid-cols-2 gap-3.5`}>
        {/* 7-Day Compact Chart */}
        <div className="editorial-card p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              روند ۷ روز اخیر (دقیقه)
            </h3>
          </div>

          <div className="grid grid-cols-7 gap-1.5 h-28 pt-2 pb-0.5 w-full overflow-hidden">
            {weekDays.map((wd) => {
              const mins = byDayMinutes[wd.iso] || 0;
              const heightPct = Math.max(6, Math.round((mins / maxWeekMinutes) * 100));
              const isToday = wd.iso === today;

              return (
                <div key={wd.iso} className="flex flex-col items-center justify-end h-full gap-1 min-w-0">
                  <span className="text-[9.5px] font-mono text-[#767C86] dark:text-[#8E95A2] tabular-nums truncate">
                    {faNum(mins)}
                  </span>
                  <div className="w-full max-w-6 bg-[#F0EFEA] dark:bg-[#202328] rounded-md h-full flex items-end p-0.5">
                    <div
                      className={`w-full rounded-sm transition-all ${
                        isToday ? 'bg-[#2557D6] dark:bg-[#4B7BF5]' : 'bg-[#CBD5E1] dark:bg-[#333842]'
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className={`text-[9.5px] font-bold truncate max-w-full ${isToday ? 'text-[#2557D6]' : 'text-[#767C86]'}`}>
                    {wd.weekdayName}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Jalali Month Heatmap */}
        <div className="editorial-card p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              نقشه حرارتی ماه
            </h3>
            <span className="text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5]">
              {formatPersianDate(today, 'month-year')}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[9.5px] font-bold text-[#767C86]">
            <span>ش</span><span>ی</span><span>د</span><span>س</span><span>چ</span><span>پ</span><span>ج</span>
          </div>

          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: startOffset }, (_, i) => (
              <div key={`empty-${i}`} className="aspect-square" />
            ))}
            {Array.from({ length: curMonthDays }, (_, i) => {
              const dayNum = i + 1;
              const cellIso = isoFromJalali(curJy, curJm, dayNum);
              const mins = monthDayMap[cellIso] || 0;
              const level = getHeatLevel(mins);
              const isToday = cellIso === today;

              return (
                <div
                  key={cellIso}
                  title={`${dayNum} ${formatPersianDate(cellIso, 'month-year')} — ${mins} دقیقه`}
                  className={`aspect-square rounded-md flex items-center justify-center text-[9.5px] font-mono ${
                    heatBgClasses[level]
                  } ${isToday ? 'ring-1.5 ring-[#2557D6] dark:ring-[#5B8AF5]' : ''}`}
                >
                  {faNum(dayNum)}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 7. Collapsible Past Archive */}
      {pastSessions.length > 0 && (
        <div className="editorial-card px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setShowPastArchive(!showPastArchive)}
            className="w-full flex items-center justify-between gap-2 text-right cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <Archive className="w-4 h-4 text-[#767C86] shrink-0" />
              <span className="text-xs font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                آرشیو روزهای گذشته ({faNum(pastSessions.length)})
              </span>
            </div>
            {showPastArchive ? <ChevronUp className="w-4 h-4 text-[#767C86]" /> : <ChevronDown className="w-4 h-4 text-[#767C86]" />}
          </button>

          {showPastArchive && (
            <div className="mt-3 pt-2.5 border-t border-[var(--border-hairline)] space-y-2 animate-in fade-in duration-150">
              <div className="divide-y divide-[var(--border-hairline)] max-h-60 overflow-y-auto">
                {pastSessions.slice(0, 20).map((s) => {
                  const subj = getSubject(s.subject);
                  const mins = Math.round(s.seconds / 60);
                  return (
                    <div key={s.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <Subject3DIcon subject={subj} size="xs" />
                        <div className="min-w-0">
                          <div className="font-bold text-[#141619] dark:text-[#F3F4F6] truncate text-xs">
                            {subj.name} {s.chapter ? `— ${s.chapter}` : ''}
                          </div>
                          <div className="text-[10px] text-[#767C86] truncate">
                            {formatPersianDate(s.day, 'short')} · {s.type}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-bold tabular-nums shrink-0" dir="ltr">
                        {fmtHM(mins)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('stats')}
                className="w-full text-center text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5] py-1 cursor-pointer inline-flex items-center justify-center gap-1"
              >
                <History className="w-3.5 h-3.5" />
                <span>تحلیل کامل در آمار</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
