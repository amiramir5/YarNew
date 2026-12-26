import React, { useMemo } from 'react';
import { useLiveTimerSeconds } from '../../lib/liveTimer';
import {
  BarChart3,
  CalendarDays,
  Check,
  ChevronLeft,
  ClipboardCheck,
  Clock,
  Flame,
  Pencil,
  Plus,
  Sparkles,
  Timer as TimerIcon,
  TrendingDown,
  TrendingUp,
  ChevronDown,
} from 'lucide-react';
import { AppSettings, DailyPlan, Exam, MistakeCard, Session, ViewId } from '../../types';
import {
  addDays,
  calcDaysLeft,
  fmtClock,
  formatPersianDate,
  getWeekDays,
  normalizeStudyDay,
  studyDayKey,
} from '../../lib/jalali';
import { getCoupleSettings, getStoredPartnerState, CoupleMemberState } from '../../lib/coupleSync';
import {
  countPlanStatuses,
  mergePlansForDay,
  nextPlanItemStatus,
  planItemStatus,
  withPlanItemStatus,
} from '../../lib/planMerge';
import { getSubject } from '../../lib/constants';
import { isArchivedCard } from '../../lib/recall';
import { companionCollection, companionStageAt } from '../../lib/studyCompanions';
import { Avatar } from '../common/Avatar';
import { StudyBrief } from '../common/StudyBrief';
import {DailyRhythm,useQuietHome} from '../common/DailyRhythm';
import { DentalSprite } from '../companions/DentalSprite';
import { getMoodAsset, getMoodOption, loadMoodRecords, MOOD_SLOTS } from '../../lib/mood';
import { formatStudyDuration, toPersianDigits } from '../../utils/persian';
import konkurCapImg from '../../assets/images/konkur_cap_books_3d_cutout_v2.png';

interface HomeViewProps {
  checklist: Record<string, boolean>;
  toggle: (key: string) => void;
  finish: () => void;
  sessions: Session[];
  exams?: Exam[];
  mistakes?: MistakeCard[];
  plans?: DailyPlan[];
  settings: AppSettings;
  streak?: number;
  liveTimerSeconds: number;
  timerDay: string;
  isTimerRunning: boolean;
  restStartedAt?: number | null;
  activeTimerSubject?: string;
  partnerState?: CoupleMemberState;
  onNavigate: (view: ViewId) => void;
  onEditExamDate: () => void;
  onOpenQuickSessionModal: () => void;
  onSavePlan?: (plan: DailyPlan) => void;
  moodRevision?: number;
  onOpenMood?: () => void;
}

const FULL_WEEKDAY: Record<string, string> = {
  ش: 'شنبه',
  ی: 'یکشنبه',
  د: 'دوشنبه',
  س: 'سه‌شنبه',
  چ: 'چهارشنبه',
  پ: 'پنجشنبه',
  ج: 'جمعه',
};

function formatDayMinutes(minutes: number): string {
  if (minutes <= 0) return '';
  if (minutes < 60) return `${toPersianDigits(minutes)} دقیقه`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${toPersianDigits(h)}:${toPersianDigits(String(m).padStart(2, '0'))}`;
}

const RING_RADIUS = 33;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export const HomeView: React.FC<HomeViewProps> = ({
  checklist,
  toggle,
  finish,
  sessions,
  exams = [],
  mistakes = [],
  plans = [],
  settings,
  streak = 0,
  liveTimerSeconds: committedLiveTimerSeconds = 0,
  timerDay,
  isTimerRunning,
  restStartedAt = null,
  partnerState: propPartnerState,
  onNavigate,
  onEditExamDate,
  onOpenQuickSessionModal,
  onSavePlan = () => {},
  moodRevision = 0,
  onOpenMood,
}) => {
  // Only this view subscribes to the per-second store so the rest of the app
  // doesn't re-render while the timer is ticking.
  const storeLiveTimerSeconds = useLiveTimerSeconds();
  const [quiet,toggleQuiet]=useQuietHome();
  const liveTimerSeconds = isTimerRunning
    ? Math.max(committedLiveTimerSeconds || 0, storeLiveTimerSeconds)
    : committedLiveTimerSeconds || 0;

  const today = studyDayKey();
  const daysLeft = Math.max(0, calcDaysLeft(settings.examDate));
  const coupleConfig = getCoupleSettings();
  const partnerLive = propPartnerState || getStoredPartnerState();
  const todayMoodRecords = useMemo(
    () => loadMoodRecords().filter((r) => r.day === today && r.mood !== null),
    [today, moodRevision]
  );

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
  const totalTodaySeconds = todayStaticSeconds + (timerDay === today ? liveTimerSeconds : 0);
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

  const todayPlan = useMemo(() => mergePlansForDay(plans, today), [plans, today]);
  const todayPlanItems = todayPlan?.items || [];
  const visiblePlanItems = todayPlanItems.slice(0, 4);
  const todayPlanCounts = countPlanStatuses(todayPlanItems);
  const completedTasksCount = todayPlanCounts.full;
  const nextTaskIdx = todayPlanItems.findIndex((it) => planItemStatus(it) !== 'full');

  // Same natural cycle as the planner and weekly sheet:
  // نخونده → ناقص → کامل → نخونده
  const handleTogglePlanItem = (idx: number) => {
    if (!todayPlan) return;
    const nextItems = todayPlan.items.map((it, i) => {
      if (i !== idx) return it;
      return withPlanItemStatus(it, nextPlanItemStatus(planItemStatus(it)));
    });
    onSavePlan({
      ...todayPlan,
      items: nextItems,
      updated_at: Date.now(),
    });
  };

  // ── Mistakes / Leitner due summary ────────────────────
  const validMistakes = useMemo(
    () => mistakes.filter((m) => !m.deleted_at && !isArchivedCard(m)),
    [mistakes]
  );
  const dueMistakesCount = useMemo(
    () => validMistakes.filter((m) => normalizeStudyDay(m.next_review) <= today).length,
    [validMistakes, today]
  );
  const laterMistakesCount = Math.max(0, validMistakes.length - dueMistakesCount);
  const dueSubjectChips = useMemo(() => {
    const counts = new Map<string, number>();
    validMistakes
      .filter((m) => normalizeStudyDay(m.next_review) <= today)
      .forEach((m) => {
        const name = getSubject(m.subject)?.name || m.subject;
        counts.set(name, (counts.get(name) || 0) + 1);
      });
    return Array.from(counts.entries())
      .slice(0, 3)
      .map(([name, count]) => ({ name, count }));
  }, [validMistakes, today]);

  // ── Weekly study summary (Saturday → Friday) ──────────
  const week = useMemo(() => {
    const days = getWeekDays(today);
    let totalSeconds = 0;
    let activeDays = 0;
    const perDay = days.map((wd) => {
      const seconds = validSessions
        .filter((s) => normalizeStudyDay(s.day) === wd.iso)
        .reduce((sum, s) => sum + (s.seconds || 0), 0);
      totalSeconds += seconds;
      if (seconds > 0) activeDays++;
      return {
        iso: wd.iso,
        weekdayName: wd.weekdayName,
        dayNum: wd.dayNum,
        minutes: Math.round(seconds / 60),
        isToday: wd.iso === today,
        isFuture: wd.iso > today,
      };
    });
    const maxMinutes = Math.max(1, ...perDay.map((d) => d.minutes));
    const firstDay = days[0]?.iso ?? today;
    const prevStart = addDays(firstDay, -7);
    const prevEnd = addDays(firstDay, -1);
    const prevSeconds = validSessions.reduce((sum, s) => {
      const key = normalizeStudyDay(s.day);
      return key >= prevStart && key <= prevEnd ? sum + (s.seconds || 0) : sum;
    }, 0);
    return {
      perDay,
      totalMinutes: Math.round(totalSeconds / 60),
      activeDays,
      maxMinutes,
      prevMinutes: Math.round(prevSeconds / 60),
    };
  }, [validSessions, today]);

  const weekDelta = week.totalMinutes - week.prevMinutes;

  const plotAriaLabel = useMemo(
    () =>
      'نمودار مطالعهٔ هفته: ' +
      week.perDay
        .map(
          (d) =>
            `${d.isToday ? 'امروز' : FULL_WEEKDAY[d.weekdayName] || d.weekdayName} ${
              d.minutes > 0 ? formatStudyDuration(d.minutes) : 'بدون مطالعه'
            }`
        )
        .join('، '),
    [week]
  );

  const validExamsCount = useMemo(
    () => exams.filter((e) => !e.deleted_at).length,
    [exams]
  );

  // ── Study companion state ─────────────────────────────
  const companionCol = companionCollection(settings.studyCompanionCollection);
  const companionStage = companionStageAt(totalTodaySeconds).id;
  const restingNow = Boolean(!isTimerRunning && restStartedAt && restStartedAt > 0);
  const buddyTitle = isTimerRunning
    ? 'هم‌پای تو'
    : restingNow
      ? 'در حال استراحت'
      : 'هنوز شروع نکردی';
  const buddySub = isTimerRunning
    ? 'داره با تو تمرکز می‌کنه'
    : restingNow
      ? 'با شروع تمرکز بیدار می‌شه'
      : 'با شروع تمرکز همراهت می‌شه';

  const roomSub = partnerLive.isStudying ? 'همراهت در حال مطالعه است'
    : partnerLive.online ? 'پارتنر آنلاین است' : 'پارتنر آفلاین است';

  const todayFormatted = formatPersianDate(today, 'weekday');
  const examDateFormatted = formatPersianDate(settings.examDate, 'long');
  const ctaLabel = isTimerRunning
    ? 'بازگشت به تایمر'
    : liveTimerSeconds
      ? 'بازگشت به جلسه'
      : 'باز کردن تایمر';

  const reviewTitle =
    dueMistakesCount > 0
      ? `${toPersianDigits(dueMistakesCount)} کارت آمادهٔ مرور`
      : laterMistakesCount > 0
        ? 'مرور امروز تمام شد'
        : 'هنوز کارتی برای مرور نیست';
  const reviewNote =
    laterMistakesCount > 0 && dueMistakesCount > 0
      ? `${toPersianDigits(laterMistakesCount)} کارت دیگر بعداً`
      : laterMistakesCount > 0
        ? `${toPersianDigits(laterMistakesCount)} کارت در انتظار مرور بعدی`
        : dueMistakesCount > 0
          ? 'همهٔ کارت‌های امروز'
          : 'کارت‌ها را در لایتنر ثبت کن';
  const reviewCta = dueMistakesCount > 0 ? 'شروع مرور' : 'رفتن به لایتنر';

  const quickLinks: Array<{
    id: ViewId;
    label: string;
    sub: string;
    icon: React.FC<{ 'aria-hidden'?: boolean | 'true' | 'false' }>;
    tone: string;
  }> = [
    {
      id: 'exams',
      label: 'آزمون‌ها',
      sub: validExamsCount > 0 ? `${toPersianDigits(validExamsCount)} کارنامه` : 'ثبت و کارنامه',
      icon: ClipboardCheck,
      tone: 'q-blue',
    },
    { id: 'sim', label: 'شبیه‌ساز', sub: 'شرایط کنکور', icon: TimerIcon, tone: 'q-violet' },
    { id: 'ai', label: 'دستیار', sub: 'تحلیل و مشاوره', icon: Sparkles, tone: 'q-warm' },
    { id: 'stats', label: 'آمار', sub: 'روند مطالعه', icon: BarChart3, tone: 'q-teal' },
  ];

  return (
    <div className={quiet?'home-v3 home-quiet':'home-v3'}>
      {/* ── Hero: countdown (light) + today progress ─────── */}
      <section className="hero" aria-label="کنکور و پیشرفت امروز">
        <div className="hero-count">
          <span className="hero-glow" aria-hidden="true"></span>
          <span className="hero-dots" aria-hidden="true"></span>
          <svg
            className="hero-sparkles"
            viewBox="0 0 260 252"
            preserveAspectRatio="xMinYMid meet"
            aria-hidden="true"
          >
            <path
              d="M196 34l2.6 5.4 5.4 2.6-5.4 2.6-2.6 5.4-2.6-5.4-5.4-2.6 5.4-2.6z"
              fill="var(--spark)"
            />
            <circle cx="224" cy="66" r="2" fill="var(--spark-soft)" />
            <circle cx="186" cy="220" r="1.7" fill="var(--spark-soft)" />
            <circle cx="22" cy="42" r="1.7" fill="var(--spark-soft)" />
            <circle cx="34" cy="214" r="1.4" fill="var(--spark-soft)" />
          </svg>
          <img className="hero-cap" src={konkurCapImg} alt="" draggable={false} />
          <div className="hero-content">
            <span className="date-pill">
              <CalendarDays aria-hidden="true" />
              {todayFormatted}
            </span>
            <div className="count-label">تا {settings.examTitle}</div>
            <div className="count-main">
              <span className="count-num">{toPersianDigits(daysLeft)}</span>
              <span className="count-unit">روز</span>
            </div>
            <div className="count-meta">
              <span className="count-date">
                <Clock aria-hidden="true" />
                {examDateFormatted}
              </span>
              <button
                type="button"
                className="edit-btn"
                onClick={onEditExamDate}
                title="تغییر تاریخ کنکور"
              >
                <Pencil aria-hidden="true" />
                تغییر
              </button>
            </div>
          </div>
        </div>

        <div className="hero-today">
          <div className="today-head">
            <div>
              <h1 className="today-title">پیشرفت امروز</h1>
            </div>
            <span className="streak">
              <Flame aria-hidden="true" />
              {streak > 0 ? `${toPersianDigits(streak)} روز پیوسته` : 'شروع تازه'}
            </span>
          </div>

          <div className="today-body">
            <div className="today-stats">
              <div className="tstat">
                <b>{toPersianDigits(currentMinutes)}</b>
                <span>از {toPersianDigits(targetMinutes)} دقیقه مطالعه</span>
              </div>
              <div className="tstat">
                <b>{toPersianDigits(todayTests)}</b>
                <span>تست امروز</span>
              </div>
            </div>
            <div
              className="goal-ring"
              role="img"
              aria-label={`پیشرفت امروز: ${toPersianDigits(goalPercent)} درصد از هدف`}
            >
              <svg viewBox="0 0 82 82" aria-hidden="true">
                <circle className="goal-ring-track" cx="41" cy="41" r={RING_RADIUS} fill="none" strokeWidth="7" />
                {goalPercent > 0 && (
                  <circle
                    className="goal-ring-progress"
                    cx="41"
                    cy="41"
                    r={RING_RADIUS}
                    fill="none"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={RING_CIRCUMFERENCE * (1 - goalPercent / 100)}
                  />
                )}
              </svg>
              <div className="goal-ring-center">
                <b>{toPersianDigits(goalPercent)}٪</b>
                <span>از هدف</span>
              </div>
            </div>
          </div>

          {onOpenMood && (
            <div className="hero-mood" aria-label="حال‌وهوای امروز">
              <div className="hero-mood-slots">
                {MOOD_SLOTS.map((slot) => {
                  const record = todayMoodRecords.find((r) => r.slot === slot.id);
                  const option = record?.mood ? getMoodOption(record.mood) : undefined;
                  return (
                    <span
                      key={slot.id}
                      className={`hero-mood-chip${option ? ' is-filled' : ''}`}
                      title={option ? `${slot.label}: ${option.label}` : `${slot.label} · ثبت نشده`}
                    >
                      {option ? (
                        <img
                          src={getMoodAsset(option.file)}
                          alt={`${slot.label}: ${option.label}`}
                          width={24}
                          height={24}
                          draggable={false}
                        />
                      ) : (
                        <span className="hero-mood-placeholder" aria-hidden="true" />
                      )}
                      <span className="hero-mood-slot-label">{slot.label}</span>
                    </span>
                  );
                })}
              </div>
              <button
                type="button"
                className="hero-mood-cta"
                onClick={onOpenMood}
              >
                {todayMoodRecords.length ? 'حال امروز' : 'حال امروزت چطوره؟'}
              </button>
            </div>
          )}

          {!isTimerRunning && liveTimerSeconds > 0 && (
            <div className="hv-notice">
              <span>زمان ثبت‌نشده {fmtClock(liveTimerSeconds)}</span>
              <button type="button" onClick={finish}>
                ثبت کن
              </button>
            </div>
          )}

          <button type="button" className="cta" onClick={() => onNavigate('timer')}>
            <TimerIcon aria-hidden="true" />
            {ctaLabel}
          </button>
          <button type="button" className="manual-btn" onClick={onOpenQuickSessionModal}>
            <Plus aria-hidden="true" />
            ثبت دستی مطالعهٔ گذشته
          </button>
        </div>
      <DailyRhythm sessions={validSessions} exams={exams} cards={mistakes} plans={plans} go={onNavigate} minutes={currentMinutes} tests={todayTests} target={targetMinutes} testGoal={settings.dailyGoalTests} quiet={quiet} toggle={toggleQuiet} task={todayPlanItems[nextTaskIdx]?.text} running={isTimerRunning}/>
      </section>

      {/* ── Board: plan + weekly (main column) / review + companion (side) ── */}
      <div className="board">
        <div className="col col-main">
          <section className="card plan-card" aria-label="برنامهٔ امروز">
            <div className="card-head">
              <div>
                <h2 className="card-title">برنامهٔ امروز</h2>
                {todayPlanItems.length > 0 && (
                  <p className="card-sub">
                    {toPersianDigits(completedTasksCount)} از {toPersianDigits(todayPlanItems.length)} کار کامل
                    {todayPlanCounts.partial > 0 ? ` · ${toPersianDigits(todayPlanCounts.partial)} ناقص` : ''}
                  </p>
                )}
              </div>
              {todayPlanItems.length>0&&<button type="button" className="card-link" onClick={() => onNavigate('plan')}>
                برنامهٔ کامل
                <ChevronLeft aria-hidden="true" />
              </button>}
            </div>

            {visiblePlanItems.length > 0 ? (
              <ul className="tasks">
                {visiblePlanItems.map((task, idx) => {
                  const status = planItemStatus(task);
                  const isDone = status === 'full';
                  const isPartial = status === 'partial';
                  const isNext = idx === nextTaskIdx;
                  const nextLabel =
                    status === 'unread' ? 'ناقص' : status === 'partial' ? 'کامل' : 'نخونده';
                  return (
                    <li
                      key={task.id || idx}
                      className={`task${isDone ? ' is-done' : ''}${isPartial ? ' is-partial' : ''}${isNext ? ' is-next' : ''}`}
                      onClick={() => handleTogglePlanItem(idx)}
                    >
                      <button
                        type="button"
                        className="task-check"
                        aria-label={`تغییر وضعیت به ${nextLabel}`}
                        title={`وضعیت: ${status === 'unread' ? 'نخونده' : status === 'partial' ? 'ناقص' : 'کامل'} — لمس برای «${nextLabel}»`}
                        aria-pressed={isDone}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleTogglePlanItem(idx);
                        }}
                      >
                        {isPartial ? (
                          <span className="task-partial-mark" aria-hidden="true">◐</span>
                        ) : (
                          <Check aria-hidden="true" />
                        )}
                      </button>
                      <span className="task-text">{task.text}</span>
                      {isNext && <span className="task-next">بعدی</span>}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="plan-empty">
                <b>برنامهٔ امروز خالی است</b>
              </div>
            )}

            {todayPlanItems.length > visiblePlanItems.length && (
              <p className="plan-more-note">
                {`و ${toPersianDigits(todayPlanItems.length - visiblePlanItems.length)} کار دیگر در برنامهٔ کامل`}
              </p>
            )}

            <button type="button" className="add-task" onClick={() => onNavigate('plan')}>
              <Plus aria-hidden="true" />
              افزودن کار به امروز
            </button>
          </section>

          <section className="card week-card" aria-label="مطالعهٔ این هفته">
            <div className="card-head">
              <div>
                <h2 className="card-title">مطالعهٔ این هفته</h2>
                <p className="card-sub">
                  {`شنبه تا جمعه · ${toPersianDigits(week.activeDays)} روز فعال`}
                </p>
              </div>
              <button type="button" className="card-link" onClick={() => onNavigate('stats')}>
                آمار هفتگی
                <ChevronLeft aria-hidden="true" />
              </button>
            </div>

            <div className="week-total-row">
              <div className="week-total">
                <b>{formatStudyDuration(week.totalMinutes)}</b>
                <span>مجموع این هفته</span>
              </div>
              {weekDelta > 0 ? (
                <span className="week-delta">
                  <TrendingUp aria-hidden="true" />
                  {`${formatStudyDuration(weekDelta)} بیشتر از هفتهٔ قبل`}
                </span>
              ) : weekDelta < 0 ? (
                <span className="week-delta is-down">
                  <TrendingDown aria-hidden="true" />
                  {`${formatStudyDuration(Math.abs(weekDelta))} کمتر از هفتهٔ قبل`}
                </span>
              ) : (
                <span className="week-delta is-flat">مثل هفتهٔ قبل</span>
              )}
            </div>

            <div className="plot" role="img" aria-label={plotAriaLabel}>
              {week.perDay.map((day) => {
                const heightPct =
                  day.minutes > 0
                    ? Math.max(10, Math.round((day.minutes / week.maxMinutes) * 100))
                    : 0;
                const value =
                  day.minutes > 0
                    ? formatDayMinutes(day.minutes)
                    : day.isFuture && !day.isToday
                      ? ''
                      : '۰';
                return (
                  <div
                    key={day.iso}
                    className={`day${day.isToday ? ' is-today' : ''}`}
                    title={`${day.isToday ? 'امروز' : FULL_WEEKDAY[day.weekdayName] || day.weekdayName} · ${
                      day.minutes > 0 ? formatStudyDuration(day.minutes) : 'بدون مطالعه'
                    }`}
                  >
                    <div className="track">
                      {day.minutes > 0 ? (
                        <span className="bar" style={{ height: `${heightPct}%` }} />
                      ) : (
                        <span className="bar-empty" />
                      )}
                    </div>
                    <span className={`day-val${value === '' ? ' is-empty' : ''}`}>
                      {value || '۰'}
                    </span>
                    <span className="day-name">{day.weekdayName}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        <div className="col col-side">
          <aside
            className={`card review-card${dueMistakesCount === 0 ? ' is-quiet' : ''}`}
            aria-label="مرور امروز"
          >
            <div className="review-top">
              <div className="review-copy">
                <div className="review-eyebrow">
                  <span className="review-dot" aria-hidden="true"></span>
                  لایتنر · مرور امروز
                </div>
                <h2 className="review-title">{reviewTitle}</h2>
                {dueSubjectChips.length > 0 && (
                  <div className="review-chips" aria-label="درس‌ها">
                    {dueSubjectChips.map((chip) => (
                      <span key={chip.name} className="chip">
                        {chip.name} {toPersianDigits(chip.count)}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              <div className="deck" aria-hidden="true">
                <span className="deck-d1"></span>
                <span className="deck-d2"></span>
                <span className="deck-front">؟</span>
              </div>
            </div>
            <div className="review-foot">
              {dueMistakesCount>0&&<button type="button" className="btn-warm" onClick={() => onNavigate('mistakes')}>
                {reviewCta}
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M19 12H5" />
                  <path d="m12 19-7-7 7-7" />
                </svg>
              </button>}
              <span className="review-note">{reviewNote}</span>
            </div>
          </aside>

          <div className="side-stack">
            <section className="card side-card" aria-label="همراه مطالعه و اتاق دونفره">
              <div className="buddy">
                <span className="buddy-art">
                  <DentalSprite collection={companionCol} stage={companionStage} alt="" />
                </span>
                <div className="buddy-text">
                  <div className="buddy-eyebrow">همراه مطالعه</div>
                  <div className="buddy-title">{buddyTitle}</div>
                  <div className="buddy-sub">{buddySub}</div>
                </div>
                <button
                  type="button"
                  className="buddy-go"
                  aria-label="اتاق دستاوردها"
                  onClick={() => onNavigate('companions')}
                >
                  <ChevronLeft aria-hidden="true" />
                </button>
              </div>
              <div className="side-div" aria-hidden="true"></div>
              <div className="room">
                <div className="avatars" aria-hidden="true">
                  <span className="av">
                    <DentalSprite collection={companionCol} stage={companionStage}/>
                  </span>
                  <span className={`av av-partner${partnerLive.online || partnerLive.isStudying ? ' is-online' : ''}`}>
                    <DentalSprite collection={propPartnerState?.companion??(companionCol==='girl'?'boy':'girl')} stage={companionStageAt(propPartnerState?.studyDay===today?propPartnerState.todaySeconds:0).id}/>
                  </span>
                </div>
                <div className="room-text">
                  <div className="room-title">اتاق مطالعهٔ دونفره</div>
                  <div className="room-sub">
                    <span
                      className={`offline-dot${partnerLive.online || partnerLive.isStudying ? ' is-online' : ''}`}
                      aria-hidden="true"
                    ></span>
                    {roomSub}
                  </div>
                </div>
                <button type="button" className="btn-soft" onClick={() => onNavigate('couple')}>
                  اتاق مطالعه
                </button>
              </div>
            </section>

            <details className="card quick-card yar-details" open={typeof window!=='undefined'&&window.innerWidth>=768}>
              <summary className="font-bold text-sm leading-10">
                دسترسی سریع
                <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
              </summary>
              <div className="quick-grid">
                {quickLinks.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      className={`q-tile ${item.tone}`}
                      onClick={() => onNavigate(item.id)}
                    >
                      <span className="q-ico">
                        <Icon aria-hidden="true" />
                      </span>
                      <span className="q-text">
                        <b>{item.label}</b>
                        <small>{item.sub}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            </details>
          </div>
        </div>
      </div>

      {/* Contextual "what should I do today?" guide */}
      <div className="hv-brief">
        <StudyBrief
          sessions={validSessions}
          cards={mistakes}
          checklist={checklist}
          toggle={toggle}
          go={onNavigate}
          task={todayPlanItems[nextTaskIdx]?.text}
        />
      </div>
    </div>
  );
};
