import React, { useMemo, useState } from 'react';
import { useLiveTimerSeconds } from '../../lib/liveTimer';
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Bot,
  CalendarCheck2,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  ClipboardCheck,
  FileSpreadsheet,
  Flame,
  Play,
  Plus,
  Settings as SettingsIcon,
  Trophy,
  Users,
} from 'lucide-react';
import { AppSettings, DailyPlan, Exam, MistakeCard, Session, ViewId } from '../../types';
import {
  calcDaysLeft,
  faNum,
  fmtClock,
  fmtHM,
  formatPersianDate,
  getWeekDays,
  normalizeStudyDay,
  studyDayKey,
} from '../../lib/jalali';
import { getCoupleSettings, getStoredPartnerState, CoupleMemberState } from '../../lib/coupleSync';
import { mergePlansForDay } from '../../lib/planMerge';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { ProgressBar } from '../ui/ProgressBar';
import { Avatar } from '../common/Avatar';
import { CheckToggle } from '../common/CheckToggle';
import {
  AnimatedCollapse,
  CountUpNumber,
  StaggerGroup,
  StaggerItem,
} from '../motion/MotionPrimitives';
const AnimatedStudyBarChart = React.lazy(() => import('../charts/AnimatedCharts').then(m=>({default:m.AnimatedStudyBarChart})));
import { formatStudyDuration, toPersianDigits } from '../../utils/persian';
import konkurCapImg from '../../assets/images/konkur_cap_books_3d_cutout_v2.png';
import { CompanionHomeCard } from '../companions/CompanionHomeCard';
import {StudyBrief} from '../common/StudyBrief';

interface HomeViewProps {
  checklist:Record<string,boolean>;
  toggle:(key:string)=>void;
  finish:()=>void;
  sessions: Session[];
  exams?: Exam[];
  mistakes?: MistakeCard[];
  plans?: DailyPlan[];
  settings: AppSettings;
  streak?: number;
  liveTimerSeconds: number;
  isTimerRunning: boolean;
  restStartedAt?: number | null;
  activeTimerSubject?: string;
  partnerState?: CoupleMemberState;
  onNavigate: (view: ViewId) => void;
  onEditExamDate: () => void;
  onOpenQuickSessionModal: () => void;
  onSavePlan?: (plan: DailyPlan) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  checklist,toggle,finish,
  sessions,
  exams = [],
  mistakes = [],
  plans = [],
  settings,
  streak = 0,
  liveTimerSeconds: committedLiveTimerSeconds = 0,
  isTimerRunning,
  restStartedAt = null,
  partnerState: propPartnerState,
  onNavigate,
  onEditExamDate,
  onOpenQuickSessionModal,
  onSavePlan = () => {},
}) => {
  const [showUpcoming, setShowUpcoming] = useState(true);
  const [showWeekly, setShowWeekly] = useState(true);

  // Subscribe only this view to the per-second store so App never re-renders
  // the whole tree (and charts) while the timer runs.
  const storeLiveTimerSeconds = useLiveTimerSeconds();
  const liveTimerSeconds = isTimerRunning
    ? Math.max(committedLiveTimerSeconds || 0, storeLiveTimerSeconds)
    : committedLiveTimerSeconds || 0;

  const today = studyDayKey();
  const daysLeft = calcDaysLeft(settings.examDate);
  const coupleConfig = getCoupleSettings();
  const partnerLive = propPartnerState || getStoredPartnerState();

  const validSessions = useMemo(
    () => (sessions || []).filter((s) => s && !s.deleted_at),
    [sessions]
  );

  const todaySessions = useMemo(
    () => validSessions.filter((s) => normalizeStudyDay(s.day) === today),
    [validSessions, today]
  );

  const todayStaticSeconds = useMemo(
    () => todaySessions.reduce((sum, s) => sum + (s.seconds || 0), 0),
    [todaySessions]
  );
  const totalTodaySeconds = todayStaticSeconds + (liveTimerSeconds || 0);
  const currentMinutes = Math.round(totalTodaySeconds / 60);

  const todayTests = useMemo(
    () =>
      todaySessions.reduce(
        (sum, s) => sum + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0),
        0
      ),
    [todaySessions]
  );

  const targetMinutes = settings.dailyGoalMinutes || 360;
  const goalPercent = Math.min(100, Math.round((currentMinutes / Math.max(1, targetMinutes)) * 100));

  const todayPlan = useMemo(
    () => mergePlansForDay(plans, today),
    [plans, today]
  );
  const todayPlanItems = todayPlan?.items || [];
  const completedTasksCount = todayPlanItems.filter((it) => it.done).length;
  const planCompletionPct =
    todayPlanItems.length > 0
      ? Math.round((completedTasksCount / todayPlanItems.length) * 100)
      : 0;

  const dueMistakesCount = useMemo(
    () => mistakes.filter((m) => !m.deleted_at && normalizeStudyDay(m.next_review) <= today).length,
    [mistakes, today]
  );

  const validExamsCount = useMemo(
    () => exams.filter((e) => !e.deleted_at).length,
    [exams]
  );

  // Last 7 days bar chart data ordered Saturday (شنبه) -> Friday (جمعه)
  const weeklyChartData = useMemo(() => {
    const weekDays = getWeekDays(today);
    return weekDays.map((wd) => {
      const mins = validSessions
        .filter((s) => normalizeStudyDay(s.day) === wd.iso)
        .reduce((sum, s) => sum + (s.seconds || 0) / 60, 0);
      return {
        label: wd.weekdayName,
        hours: Math.round((mins / 60) * 10) / 10,
      };
    });
  }, [validSessions, today]);

  // Keep animationKey stable across live timer ticks so bars never replay/loop
  const weeklyChartKey = useMemo(
    () => `dash-${validSessions.length}-${todayStaticSeconds}`,
    [validSessions.length, todayStaticSeconds]
  );

  const handleTogglePlanItem = (idx: number) => {
    if (!todayPlan) return;
    const nextItems = todayPlan.items.map((it, i) =>
      i === idx ? { ...it, done: !it.done } : it
    );
    onSavePlan({
      ...todayPlan,
      items: nextItems,
      updated_at: Date.now(),
    });
  };

  const quickLinks: Array<{
    id: ViewId;
    label: string;
    sub: string;
    icon: React.FC<{ className?: string }>;
    accent: string;
  }> = [
    {
      id: 'exams',
      label: 'آزمون‌ها و نتایج',
      sub: `${toPersianDigits(validExamsCount)} کارنامه`,
      icon: ClipboardCheck,
      accent: 'text-[var(--accent-ink)] bg-[var(--accent-soft)]',
    },
    {
      id: 'sim',
      label: 'شبیه‌ساز آزمون',
      sub: 'آزمون زمان‌دار',
      icon: FileSpreadsheet,
      accent:
        'text-[var(--accent-ink)] bg-[color-mix(in_srgb,var(--accent-gradient-end)_15%,var(--bg-surface))] border border-[var(--accent)]/15',
    },
    {
      id: 'stats',
      label: 'آمار هفتگی',
      sub: `${toPersianDigits(streak)} روز پیوسته`,
      icon: BarChart3,
      accent: 'text-[var(--accent-ink)] bg-[var(--accent-soft)]',
    },
    {
      id: 'ai',
      label: 'دستیار هوشمند',
      sub: 'تحلیل و مشاوره',
      icon: Bot,
      accent:
        'text-[var(--accent-ink)] bg-[color-mix(in_srgb,var(--accent-gradient-end)_15%,var(--bg-surface))] border border-[var(--accent)]/15',
    },
  ];

  const todayFormatted = formatPersianDate(today, 'weekday');
  const examDateFormatted = formatPersianDate(settings.examDate, 'long');
  const sharedTodaySeconds = totalTodaySeconds + (partnerLive.todaySeconds || 0);

  return (
    <StaggerGroup className="space-y-4 lg:space-y-5 pb-3 md:pb-2">
      {/* Main Responsive Grid: Single compact flow on mobile, 12-col split on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Primary Column (8 cols on lg) */}
        <div className="lg:col-span-8 space-y-4">
          {/* Top Hero Row: Countdown + Today's Progress side-by-side on sm+ */}
          <StaggerItem className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 scroll-mt-20">
            {/* Konkur Countdown Card */}
            <div className="relative overflow-hidden rounded-2xl bg-[linear-gradient(to_left,var(--accent-soft),color-mix(in_srgb,var(--accent-soft)_72%,var(--bg-surface)))] dark:bg-[linear-gradient(to_left,color-mix(in_srgb,var(--accent)_18%,var(--bg-surface)),color-mix(in_srgb,var(--accent)_26%,var(--bg-subtle)))] border border-[color-mix(in_srgb,var(--accent)_24%,var(--border-hairline))] shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_6px_20px_-8px_var(--accent-shadow)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_10px_24px_-8px_rgba(0,0,0,0.5)] p-4 flex items-center justify-between gap-3">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 yar-dot-texture opacity-90 [mask-image:linear-gradient(to_left,rgba(0,0,0,0.95),rgba(0,0,0,0.42))]"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 konkur-countdown-hatch"
              />
              <svg
                aria-hidden="true"
                viewBox="0 0 220 120"
                fill="none"
                className="pointer-events-none absolute inset-0 w-full h-full opacity-60 dark:opacity-45"
                preserveAspectRatio="none"
              >
                <defs>
                  <pattern id="konkur-countdown-diag" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(38)">
                    <line x1="0" y1="0" x2="0" y2="9" stroke="var(--accent)" strokeOpacity="0.22" strokeWidth="1" />
                  </pattern>
                </defs>
                <rect x="0" y="40" width="126" height="80" fill="url(#konkur-countdown-diag)" />
                <circle cx="36" cy="96" r="34" stroke="var(--accent)" strokeOpacity="0.34" strokeWidth="1" strokeDasharray="2 5" />
                <circle cx="36" cy="96" r="72" stroke="#FFFFFF" strokeOpacity="0.65" strokeWidth="1" />
                <circle cx="36" cy="96" r="104" stroke="var(--accent)" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="4 4" />
                <circle cx="182" cy="22" r="2.2" fill="var(--accent)" fillOpacity="0.42" />
                <circle cx="198" cy="40" r="1.4" fill="var(--accent)" fillOpacity="0.35" />
                <circle cx="160" cy="12" r="1.4" fill="#FFFFFF" fillOpacity="0.85" />
                <path d="M150 84l2.2 4.6 4.8 2.2-4.8 2.2-2.2 4.6-2.2-4.6-4.8-2.2 4.8-2.2z" fill="var(--accent)" fillOpacity="0.3" />
              </svg>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -left-8 w-36 h-36 rounded-full bg-white/45 dark:bg-[var(--accent)]/15 blur-2xl"
              />

              <div className="space-y-1.5 relative z-10 min-w-0">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/75 dark:bg-[color-mix(in_srgb,var(--bg-surface)_82%,transparent)] border border-[var(--accent)]/18 text-[11px] font-bold text-[var(--ink-primary)] tabular-nums shadow-[0_1px_3px_rgba(0,0,0,0.04)] max-w-full">
                  <CalendarDays className="w-3.5 h-3.5 text-[var(--accent-ink)] shrink-0" />
                  <span className="truncate">{todayFormatted}</span>
                </div>
                <div className="text-xs font-semibold text-[var(--ink-secondary)]">
                  تا {settings.examTitle}
                </div>
                <div className="flex items-baseline gap-1">
                  <CountUpNumber
                    value={daysLeft}
                    tabular={false}
                    className="text-3xl sm:text-[32px] font-extrabold tracking-[-0.04em] text-[var(--ink-primary)] leading-none"
                  />
                  <span className="text-sm font-bold text-[var(--accent-ink)]">روز</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-[var(--ink-muted)]">
                  <span>{examDateFormatted}</span>
                  <button
                    type="button"
                    onClick={onEditExamDate}
                    className="inline-flex items-center gap-0.5 font-bold text-[var(--accent-ink)] hover:underline cursor-pointer"
                    title="تغییر تاریخ کنکور"
                  >
                    <SettingsIcon className="w-3 h-3" />
                    <span>تغییر</span>
                  </button>
                </div>
              </div>

              {/* 3D Graduation Cap & Stacked Books Cutout */}
              <div className="relative z-10 w-[86px] h-[78px] sm:w-[92px] sm:h-[84px] shrink-0 flex items-center justify-center">
                <img
                  src={konkurCapImg}
                  alt=""
                  className="w-full h-full object-contain drop-shadow-[0_10px_14px_rgba(15,20,42,0.22)] dark:drop-shadow-[0_10px_16px_rgba(0,0,0,0.5)] select-none"
                />
              </div>
            </div>

            {/* Today's Progress Card */}
            <Card padding="sm" className="flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 space-y-1.5">
                  <div className="text-xs font-bold text-[var(--ink-primary)]">
                    پیشرفت امروز
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] mt-0.5 tabular-nums">
                    {formatStudyDuration(currentMinutes)} از {formatStudyDuration(targetMinutes, true)}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Flame className="w-4 h-4 text-[var(--warning)]" />
                    <span className="text-xl font-extrabold text-[var(--ink-primary)] tabular-nums">
                      <CountUpNumber value={goalPercent} />٪
                    </span>
                  </div>
                </div>
                <CompanionHomeCard sessions={sessions} settings={settings}
                  liveTimerSeconds={liveTimerSeconds} isTimerRunning={isTimerRunning}
                  restStartedAt={restStartedAt}
                  onOpen={() => onNavigate('companions')} />
              </div>

              <div className="space-y-2">
                <ProgressBar value={goalPercent} height="md" />
                <div className="flex items-center justify-between text-[11px] text-[var(--ink-muted)] tabular-nums">
                  <span>{isTimerRunning ? `جلسهٔ فعال ${fmtClock(liveTimerSeconds)}` : restStartedAt ? 'در حال استراحت' : liveTimerSeconds ? 'جلسه متوقف است' : 'هنوز شروع نکردی'}</span>
                  <span>پیوستگی: {toPersianDigits(streak)} روز</span>
                </div>
              </div>
            </Card>
          </StaggerItem>

          {/* 3 Compact Stat Tiles */}
          <StaggerItem className="grid grid-cols-3 gap-2.5 sm:gap-3">
            <Card padding="sm" className="text-center flex flex-col items-center justify-center gap-1.5 py-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)] tabular-nums leading-none">
                <CountUpNumber
                  value={currentMinutes}
                  formatter={(m) => formatStudyDuration(m, true)}
                />
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">مطالعه امروز</div>
            </Card>

            <Card padding="sm" className="text-center flex flex-col items-center justify-center gap-1.5 py-3">
              <div className="w-9 h-9 rounded-xl bg-[color-mix(in_srgb,var(--accent-gradient-end)_15%,var(--bg-surface))] text-[var(--accent-ink)] border border-[var(--accent)]/15 flex items-center justify-center">
                <CalendarCheck2 className="w-4 h-4" />
              </div>
              <div className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)] tabular-nums leading-none">
                {todayPlanItems.length ? <><CountUpNumber value={planCompletionPct} />٪</> : '—'}
              </div>
              <div className="text-xs text-[var(--ink-muted)]">{todayPlanItems.length ? 'تکمیل برنامه' : 'بدون برنامه'}</div>
            </Card>

            <Card padding="sm" className="text-center flex flex-col items-center justify-center gap-1.5 py-3">
              <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-[var(--accent)]/18 flex items-center justify-center">
                <Trophy className="w-4 h-4" />
              </div>
              <div className="text-sm sm:text-base font-extrabold text-[var(--ink-primary)] tabular-nums leading-none">
                <CountUpNumber value={todayTests} /> تست
              </div>
              <div className="text-[11px] text-[var(--ink-muted)]">تست امروز</div>
            </Card>
          </StaggerItem>

          {/* Primary Study CTA + Quick Manual Session Link */}
          <StaggerItem className="pt-0.5 pb-2 space-y-2">
            <Button
              variant="primary"
              size="lg"
              fullWidth
              onClick={() => onNavigate('timer')}
              className="h-12 text-[15px] shadow-[0_6px_16px_var(--accent-shadow)]"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>{isTimerRunning ? 'بازگشت به تایمر' : liveTimerSeconds ? 'ادامهٔ جلسه' : 'شروع مطالعه'}</span>
            </Button>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={onOpenQuickSessionModal}
                className="inline-flex items-center gap-1 text-[11.5px] font-semibold text-[var(--ink-muted)] hover:text-[var(--accent-ink)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت دستی مطالعه گذشته</span>
              </button>
            </div>
          </StaggerItem>

          {/* Collapsible Upcoming Tasks Today */}
          <StaggerItem className="space-y-2">
            {!isTimerRunning&&liveTimerSeconds>0&&<div className="text-xs flex items-center justify-between yar-surface rounded-xl px-3">زمان ثبت‌نشده {fmtClock(liveTimerSeconds)}<button className="p-3 font-bold" onClick={finish}>ثبت کن</button></div>}
            <StudyBrief sessions={validSessions} cards={mistakes} checklist={checklist} toggle={toggle} go={onNavigate} task={todayPlanItems.find(i=>!i.done)?.text} remaining={Math.max(0,targetMinutes-currentMinutes)}/>
          </StaggerItem>
          <StaggerItem className="scroll-mt-20">
            <Card padding="none" className="overflow-hidden">
              <button
                type="button"
                onClick={() => setShowUpcoming((v) => !v)}
                className="w-full px-4 py-3.5 flex items-center justify-between text-right cursor-pointer hover:bg-[var(--bg-subtle)] transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[var(--ink-primary)]">
                    برنامه امروز
                  </span>
                  <span className="text-xs text-[var(--ink-muted)] tabular-nums">
                    {todayPlanItems.length > 0 && `· ${toPersianDigits(completedTasksCount)} از ${toPersianDigits(todayPlanItems.length)} انجام‌شده`}
                  </span>
                </div>
                {showUpcoming ? (
                  <ChevronUp className="w-4 h-4 text-[var(--ink-muted)]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
                )}
              </button>

              <AnimatedCollapse open={showUpcoming}>
                <div className="px-4 pb-4 space-y-2 border-t border-[var(--border-hairline)] pt-3">
                  {todayPlanItems.length > 0 ? (
                    todayPlanItems.slice(0, 4).map((task, idx) => (
                      <div
                        key={task.id || idx}
                        className="flex items-center justify-between gap-3 p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] hover:border-[var(--accent)]/35 hover:bg-[var(--accent-soft)]/35 transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <CheckToggle
                            checked={!!task.done}
                            onToggle={() => handleTogglePlanItem(idx)}
                            label={task.done ? 'لغو تکمیل' : 'علامت تکمیل'}
                          />
                          <button
                            type="button"
                            onClick={() => handleTogglePlanItem(idx)}
                            className="min-w-0 flex-1 text-right cursor-pointer"
                          >
                            <div
                              className={`text-[13px] font-semibold leading-snug break-words transition-colors ${
                                task.done
                                  ? 'line-through text-[var(--ink-muted)]'
                                  : 'text-[var(--ink-primary)]'
                              }`}
                            >
                              {task.text}
                            </div>
                          </button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="py-3 text-center text-xs text-[var(--ink-muted)]">
                      هنوز هدفی برای برنامه امروز ثبت نشده است.
                    </div>
                  )}

                  <div className="pt-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onNavigate('plan')}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                    >
                      <span>مشاهده برنامه کامل</span>
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </AnimatedCollapse>
            </Card>
          </StaggerItem>

          {/* Collapsible Weekly Study Mini Chart */}
          <StaggerItem className="scroll-mt-20">
            <Card padding="none" className="overflow-hidden">
              <button
                type="button"
                onClick={() => setShowWeekly((v) => !v)}
                className="w-full px-4 py-3.5 flex items-center justify-between text-right cursor-pointer hover:bg-[var(--bg-subtle)] transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-[var(--ink-primary)]">
                    مطالعهٔ این هفته از شنبه تا جمعه
                  </span>
                  <span className="text-xs text-[var(--ink-muted)]">· ساعات مطالعه</span>
                </div>
                {showWeekly ? (
                  <ChevronUp className="w-4 h-4 text-[var(--ink-muted)]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[var(--ink-muted)]" />
                )}
              </button>

              <AnimatedCollapse open={showWeekly}>
                <div className="px-4 pb-4 pt-2 border-t border-[var(--border-hairline)]">
                  <React.Suspense fallback={<p role="status">در حال رسم نمودار…</p>}><AnimatedStudyBarChart
                    data={weeklyChartData}
                    heightClass="h-44"
                    showGrid={false}
                    showYAxis={false}
                    maxBarSize={32}
                    tooltipLabel="مطالعه"
                    animationKey={weeklyChartKey}
                  /></React.Suspense>
                </div>
              </AnimatedCollapse>
            </Card>
          </StaggerItem>
        </div>

        {/* Secondary Column (4 cols on lg) */}
        <div className="lg:col-span-4 space-y-4">
          {/* Shared Study Status Card */}
          <StaggerItem>
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center shadow-[inset_0_1px_0_rgba(255,255,255,0.75)] dark:shadow-none">
                    <Users className="w-3.5 h-3.5" />
                  </div>
                  <span className="text-sm font-bold text-[var(--ink-primary)]">
                    مطالعه اشتراکی
                  </span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--success)]">
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      partnerLive.online ? 'bg-[var(--success)]' : 'bg-[var(--ink-muted)]'
                    }`}
                  />
                  {partnerLive.online ? 'آنلاین' : 'آفلاین'}
                </span>
              </div>

              <div className="flex items-center gap-3 p-3 rounded-xl bg-[var(--accent-soft)]/50 dark:bg-[var(--bg-subtle)] border border-[var(--accent)]/18 dark:border-[var(--border-hairline)] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)] dark:shadow-none">
                <div className="flex -space-x-2.5 space-x-reverse shrink-0">
                  <Avatar name={coupleConfig.myName} avatarId={settings.avatarId} size="md" className="relative z-20" />
                  <Avatar name={coupleConfig.partnerName || 'پارتنر'} avatarId="glasses-fox" variant="partner" size="md" className="relative z-10" />
                  <Avatar name="هم‌گروهی" avatarId="smart-owl" variant="partner" size="md" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                    {partnerLive.isStudying ? 'گروه مطالعه فعال' : 'اتاق مطالعه دونفره'}
                  </div>
                  <div className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
                    {partnerLive.isStudying
                      ? `${coupleConfig.partnerName || 'پارتنر'} در حال تمرکز هم‌زمان`
                      : `پارتنر: ${faNum(Math.round((partnerLive.todaySeconds || 0) / 60))} دقیقه امروز`}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs px-1 pt-0.5">
                <span className="text-[var(--ink-muted)]">مجموع مطالعهٔ دو نفر</span>
                <span className="font-extrabold text-sm text-[var(--accent-ink)] tabular-nums" dir="ltr">
                  {fmtClock(sharedTodaySeconds)}
                </span>
              </div>

              <Button
                variant="soft"
                size="sm"
                fullWidth
                onClick={() => onNavigate('couple')}
                className="border border-[var(--accent)]/20"
              >
                ورود به اتاق اشتراکی
              </Button>
            </Card>
          </StaggerItem>

          {/* Quick Access Grid */}
          <StaggerItem>
            <Card padding="md" className="space-y-3">
              <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-hairline)]">
                <h3 className="text-base font-bold text-[var(--ink-primary)]">دسترسی سریع</h3>
                <button
                  type="button"
                  onClick={() => onNavigate('monthly')}
                  className="text-xs font-semibold text-[var(--accent-ink)] hover:underline cursor-pointer"
                >
                  گزارش ماهانه
                </button>
              </div>

              <div className="grid sm:grid-cols-2 lg:grid-cols-1 gap-1">
                {quickLinks.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onNavigate(item.id)}
                      className="flex items-center gap-3 p-2 rounded-xl hover:bg-[var(--bg-hover)] active:scale-[0.98] transition-colors text-right cursor-pointer"
                    >
                      <div className={`size-9 shrink-0 rounded-lg grid place-items-center ${item.accent}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 w-full">
                        <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                          {item.label}
                        </div>
                        <div className="text-[11px] text-[var(--ink-muted)] truncate mt-0.5">
                          {item.sub}
                        </div>
                      </div>
                      <ChevronLeft className="size-4 shrink-0 text-[var(--ink-muted)]" />
                    </button>
                  );
                })}
              </div>
            </Card>
          </StaggerItem>

        </div>
      </div>
    </StaggerGroup>
  );
};
