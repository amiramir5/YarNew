import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  BookOpenCheck,
  Bot,
  CalendarCheck2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronUp,
  Circle,
  ClipboardCheck,
  FileSpreadsheet,
  Flame,
  Play,
  Plus,
  Settings as SettingsIcon,
  Trophy,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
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
import {
  AnimatedCollapse,
  CountUpNumber,
  StaggerGroup,
  StaggerItem,
} from '../motion/MotionPrimitives';
import {getSubject} from '../../lib/constants';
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
  liveTimerSeconds,
  isTimerRunning,
  partnerState: propPartnerState,
  onNavigate,
  onEditExamDate,
  onOpenQuickSessionModal,
  onSavePlan = () => {},
}) => {
  const [showUpcoming, setShowUpcoming] = useState(true);
  const [showWeekly, setShowWeekly] = useState(true);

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

  const recent = useMemo(() => [...validSessions].sort((a,b)=>b.day.localeCompare(a.day) || b.created_at-a.created_at).slice(0,3), [validSessions]);
  const todayFormatted = formatPersianDate(today, 'weekday');
  const examDateFormatted = formatPersianDate(settings.examDate, 'long');
  const sharedTodaySeconds = totalTodaySeconds + (partnerLive.todaySeconds || 0);

  return (
    <StaggerGroup className="space-y-4 lg:space-y-5 pb-3 md:pb-2">
      {/* Main Responsive Grid: Single compact flow on mobile, 12-col split on desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Primary Column (8 cols on lg) */}
        <div className="lg:col-span-8 space-y-4">
          <StaggerItem>
            <section className="day-sheet" aria-label="مطالعهٔ امروز">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="font-semibold text-sm text-[var(--ink-secondary)]">{todayFormatted}</h1>
                  <div className="text-[clamp(1.55rem,6vw,2.1rem)] font-black leading-snug mt-2 tabular-nums">{formatStudyDuration(currentMinutes)}</div>
                  <p className="text-sm text-[var(--ink-secondary)]">از هدف {formatStudyDuration(targetMinutes,true)} امروز</p>
                </div>
                <CompanionHomeCard sessions={sessions} settings={settings} liveTimerSeconds={liveTimerSeconds} isTimerRunning={isTimerRunning} onOpen={()=>onNavigate('companions')}/>
              </div>
              <div className="flex gap-3 items-center my-3" role="progressbar" aria-label="پیشرفت امروز" aria-valuenow={goalPercent}>
                <div className="flex-1"><ProgressBar value={goalPercent} height="md"/></div>
                <strong className="text-[var(--accent-ink)] tabular-nums">{toPersianDigits(goalPercent)}٪</strong>
              </div>
              <dl className="daily-totals">
                <div><dt>تکمیل برنامه</dt><dd>{todayPlanItems.length ? toPersianDigits(planCompletionPct)+'٪' : 'بدون برنامه'}</dd></div>
                <div><dt>تست امروز</dt><dd>{toPersianDigits(todayTests)}</dd></div>
                <div><dt>پیوستگی</dt><dd>{toPersianDigits(streak)} روز</dd></div>
              </dl>
              <div className="flex items-center gap-2 mt-4">
                <Button variant="primary" className="flex-1 h-12" onClick={()=>onNavigate('timer')}>
                  <Play className="size-4 fill-current"/>{isTimerRunning ? 'بازگشت به تمرکز' : liveTimerSeconds ? 'ادامهٔ جلسه' : 'شروع مطالعه'}
                </Button>
                <Button variant="secondary" className="h-12" onClick={onOpenQuickSessionModal}><Plus className="size-4"/>ثبت دستی</Button>
              </div>
            </section>
          </StaggerItem>
          <StaggerItem>
            <button type="button" onClick={onEditExamDate} title="تغییر تاریخ کنکور" className="w-full text-start flex items-center gap-3 px-2 py-1 text-sm">
              <img src={konkurCapImg} alt="" className="size-12 object-contain"/>
              <span className="flex-1"><strong className="text-[var(--accent-ink)]">{toPersianDigits(daysLeft)} روز</strong> تا {settings.examTitle}<small className="block text-[var(--ink-secondary)]">{examDateFormatted}</small></span>
              <SettingsIcon className="size-4"/>
            </button>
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
                    · {toPersianDigits(completedTasksCount)} از {toPersianDigits(todayPlanItems.length)} انجام‌شده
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
                        <div className="flex items-center gap-3 min-w-0">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.88 }}
                            onClick={() => handleTogglePlanItem(idx)}
                            className="w-7 h-7 flex items-center justify-center shrink-0 cursor-pointer"
                            aria-label={task.done ? 'لغو تکمیل' : 'علامت تکمیل'}
                          >
                            {task.done ? (
                              <CheckCircle2 className="w-5 h-5 text-[var(--accent-ink)]" />
                            ) : (
                              <Circle className="w-5 h-5 text-[var(--ink-muted)]" />
                            )}
                          </motion.button>
                          <div className="min-w-0">
                            <div
                              className={`text-[13px] font-semibold leading-snug break-words transition-colors ${
                                task.done
                                  ? 'line-through text-[var(--ink-muted)]'
                                  : 'text-[var(--ink-primary)]'
                              }`}
                            >
                              {task.text}
                            </div>
                          </div>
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

          {!!recent.length && <StaggerItem>
            <Card>
              <h2 className="font-bold mb-2">آخرین جلسه‌ها</h2>
              {recent.map(session=><div key={session.id} className="flex items-center justify-between py-2 gap-2 text-sm">
                <span className="truncate">{getSubject(session.subject).name} {session.chapter}<small className="block text-[var(--ink-muted)]">{formatPersianDate(session.day,'weekday')}</small></span>
                <strong className="shrink-0">{formatStudyDuration(Math.round(session.seconds/60),true)}</strong>
              </div>)}
            </Card>
          </StaggerItem>}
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
