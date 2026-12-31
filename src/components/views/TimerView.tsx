import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useLiveTimerSeconds } from '../../lib/liveTimer';
import { createPortal } from 'react-dom';
import {
  Play,
  Pause,
  RotateCcw,
  CheckCircle2,
  Maximize2,
  Minimize2,
  Sun,
  PlusCircle,
  BookOpen,
  Clock,
  AlertCircle,
  Sparkles,
  Timer as TimerIcon,
  SlidersHorizontal,
  Gauge,
  ChevronUp,
  Pencil,
  Trash2,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  SUBJECTS,
  SUBJECT_BOOK_OPTIONS,
  getSubject,
  getTopicsForSubjectAndChapter,
  getChaptersForSubjectAndBook,
} from '../../lib/constants';
import { fmtClock, faNum, studyDayKey, formatSessionTimeRange, normalizeStudyDay, formatPersianDate } from '../../lib/jalali';
import { playSound, triggerHaptic } from '../../lib/audio';
import { AppSettings, DailyPlan, Exam, MistakeCard, Session, StudyPath, TimerPlanContext, ViewId } from '../../types';
import { findStudyPath, repeatPathContext } from '../../lib/studyPaths';
import { CoupleMemberState } from '../../lib/coupleSync';
import { requestAppWakeLock, releaseAppWakeLock } from '../../lib/wakeLock';
import {
  SEASON_ORDER,
  SEASON_THEMES,
  SeasonalScene,
  SeasonId,
  SeasonPreference,
  getDefaultJalaliSeason,
} from '../timer/SeasonalScene';
import { LiquidModeTabs } from '../timer/LiquidModeTabs';
import { StudyTimeline } from '../timer/StudyTimeline';
import { Card } from '../ui/Card';
import {
  AnimatedCollapse,
  EASE_SMOOTH,
  StaggerGroup,
  StaggerItem,
} from '../motion/MotionPrimitives';
import { useModalA11y } from '../../hooks/useModalA11y';
import { formatStudyDuration, toPersianDigits } from '../../utils/persian';
import {
  loadSavedTimerMode, loadSavedTargetMinutes, timerDisplaySeconds,
  TIMER_MODE_STORAGE_KEY, TIMER_TARGET_STORAGE_KEY, type TimerMode,
} from '../../lib/timerDisplay';

const SEASON_STORAGE_KEY = 'yarnew_timer_season_pref';

function loadSavedSeasonPref(fallback?: SeasonPreference): SeasonPreference {
  if (fallback && (fallback === 'auto' || fallback in SEASON_THEMES)) return fallback;
  try {
    const saved = window.localStorage.getItem(SEASON_STORAGE_KEY) as SeasonPreference | null;
    if (saved === 'auto' || (saved && saved in SEASON_THEMES)) return saved;
  } catch {
    // ignore
  }
  return 'auto';
}

interface TimerViewProps {
  elapsedSeconds: number;
  timerDay: string;
  isRunning: boolean;
  isPaused: boolean;
  activeSubject: string;
  taskTitle?:string;
  /** Structured context of the planned part / study path started from the planner. */
  planContext?: TimerPlanContext | null;
  studyPaths?: StudyPath[];
  activeBook?: string;
  activeChapter?: string;
  activeGoftar?: string;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  theme?: 'light' | 'dark' | 'system';
  sessions?: Session[];
  mistakes?: MistakeCard[];
  plans?: DailyPlan[];
  exams?: Exam[];
  settings?: AppSettings;
  partnerState?: CoupleMemberState;
  onNavigate?: (view: ViewId) => void;
  onSelectSubject: (subjId: string) => void;
  onRepeatSession: (subject: string, context: TimerPlanContext | null) => void;
  onSelectBook?: (book: string) => void;
  onSelectChapter?: (chapter: string) => void;
  onSelectGoftar?: (goftar: string) => void;
  onStart: () => void;
  onPause: () => void;
  onModeChange?: () => void;
  onResume: () => void;
  onReset: () => void;
  onFinish: () => void;
  onOpenManualModal: () => void;
  onEditSession?: (session: Session) => void;
  onDeleteSession?: (sessionId: string) => void;
  onSavePlan?: (plan: DailyPlan) => void;
}

const PRESET_DURATIONS = [25, 45, 50, 60, 90];

export const TimerView: React.FC<TimerViewProps> = ({
  elapsedSeconds: committedElapsedSeconds,
  timerDay,
  isRunning,
  isPaused,
  activeSubject,
  taskTitle,
  planContext = null,
  studyPaths = [],
  activeBook = 'all',
  activeChapter = '',
  activeGoftar = '',
  soundEnabled,
  vibrationEnabled,
  theme,
  sessions = [],
  settings,
  onSelectSubject,
  onRepeatSession,
  onSelectBook,
  onSelectChapter,
  onSelectGoftar,
  onStart,
  onPause,
  onModeChange,
  onResume,
  onReset,
  onFinish,
  onOpenManualModal,
  onEditSession,
  onDeleteSession,
}) => {
  const storeElapsedSeconds = useLiveTimerSeconds();
  const elapsedSeconds = isRunning
    ? Math.max(committedElapsedSeconds || 0, storeElapsedSeconds)
    : committedElapsedSeconds || 0;

  const [isZenMode, setIsZenMode] = useState(false);
  const [timerMode, setTimerMode] = useState<TimerMode>(() => loadSavedTimerMode());
  const [targetMinutes, setTargetMinutes] = useState<number>(() => loadSavedTargetMinutes());
  const [seasonPref, setSeasonPref] = useState<SeasonPreference>(() =>
    loadSavedSeasonPref(settings?.seasonPreference)
  );
  const [autoSeason, setAutoSeason] = useState<SeasonId>(() => getDefaultJalaliSeason());
  const [isStageScrolledOut, setIsStageScrolledOut] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const prefersReduced = useReducedMotion();

  const isDarkMode =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const [internalBook, setInternalBook] = useState<string>(activeBook);
  const selectedBook = activeBook || internalBook;
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'konkoor' | 'final' | 'all'>(()=>getSubject(activeSubject).category==='final'?'final':'konkoor');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const resetPanelRef = useModalA11y<HTMLDivElement>(confirmResetOpen, () => setConfirmResetOpen(false));
  const [targetReached, setTargetReached] = useState(false);
  const targetFiredRef = useRef(false);

  const currentSubj = getSubject(activeSubject);
  const bookOptions = SUBJECT_BOOK_OPTIONS[activeSubject] || [];
  const subjectChapters = getChaptersForSubjectAndBook(activeSubject, selectedBook);
  const subjectTopics = activeChapter ? getTopicsForSubjectAndChapter(activeSubject, activeChapter) : [];

  const displayedSubjects = SUBJECTS.filter((s) => {
    if (categoryFilter === 'konkoor') return s.category === 'konkoor';
    if (categoryFilter === 'final') return s.category === 'final';
    return true;
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(TIMER_MODE_STORAGE_KEY, timerMode);
    } catch {
      // ignore
    }
  }, [timerMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TIMER_TARGET_STORAGE_KEY, String(targetMinutes));
    } catch {
      // ignore
    }
  }, [targetMinutes]);

  const previousMode = useRef({ timerMode, targetMinutes });
  useEffect(() => {
    const old = previousMode.current;
    previousMode.current = { timerMode, targetMinutes };
    if ((isRunning || isPaused) && (old.timerMode !== timerMode || old.targetMinutes !== targetMinutes)) onModeChange?.();
  }, [timerMode, targetMinutes, isRunning, isPaused, onModeChange]);

  // A planned part prefills the timer's target duration. We deliberately do
  // not change the user's chosen mode (stopwatch stays calm and open-ended)
  // and never hard-stop the timer when the planned time is reached.
  const planPrefillSource = planContext
    ? `${planContext.itemId || ''}|${planContext.pathId || ''}|${planContext.text || ''}|${planContext.plannedMinutes || ''}`
    : '';
  const planPrefillRef = useRef('');
  useEffect(() => {
    if (isRunning || isPaused || !planContext || planPrefillRef.current === planPrefillSource) return;
    planPrefillRef.current = planPrefillSource;
    const mins = Number(planContext.plannedMinutes);
    if (!Number.isFinite(mins) || mins <= 0) return;
    setTargetMinutes(Math.max(5, Math.min(240, Math.round(mins))));
  }, [planContext, planPrefillSource]);

  // Automatically sync season with Jalali calendar
  useEffect(() => {
    const syncSeason = () => {
      const current = getDefaultJalaliSeason();
      setAutoSeason((prev) => (prev === current ? prev : current));
    };
    const interval = window.setInterval(syncSeason, 60_000);
    window.addEventListener('focus', syncSeason);
    document.addEventListener('visibilitychange', syncSeason);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', syncSeason);
      document.removeEventListener('visibilitychange', syncSeason);
    };
  }, []);

  // Show compact floating mini-timer bar when scrolling down toward session settings
  useEffect(() => {
    if (isZenMode) {
      setIsStageScrolledOut(false);
      return;
    }
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setIsStageScrolledOut(!entry.isIntersecting && entry.boundingClientRect.top < 72);
      },
      { rootMargin: '-68px 0px 0px 0px', threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isZenMode]);

  useEffect(() => {
    if (isRunning) {
      requestAppWakeLock().then((active) => setWakeLockActive(Boolean(active)));
    } else {
      releaseAppWakeLock();
      setWakeLockActive(false);
    }
  }, [isRunning]);

  const toggleWakeLock = async () => {
    if (wakeLockActive) {
      await releaseAppWakeLock();
      setWakeLockActive(false);
    } else {
      const active = await requestAppWakeLock();
      setWakeLockActive(Boolean(active));
    }
  };

  const handleSelectSeason = (pref: SeasonPreference) => {
    setSeasonPref(pref);
    try {
      window.localStorage.setItem(SEASON_STORAGE_KEY, pref);
    } catch {
      // ignore
    }
    playSound('click', soundEnabled);
  };

  const handleToggleZen = () => {
    if (!isZenMode) {
      if (document.documentElement.requestFullscreen) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      setIsZenMode(true);
    } else {
      if (document.exitFullscreen && document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      setIsZenMode(false);
    }
  };

  // The fullscreen portal sits above both the finish form and reset confirmation.
  const finishFromStage = () => {
    if (isZenMode) handleToggleZen();
    onFinish();
  };

  const season: SeasonId = seasonPref === 'auto' ? autoSeason : seasonPref;
  const seasonTheme = SEASON_THEMES[season];

  // Keep the seasonal artwork independent of the user's control palette.
  const seasonalCssVars = useMemo(() => {
    const ui = seasonTheme.uiTheme;
    return {
      '--season-aura': isDarkMode ? ui.auraDark : ui.auraLight,
    } as React.CSSProperties;
  }, [seasonTheme, isDarkMode]);

  const targetSeconds =
    timerMode === 'pomodoro' ? targetMinutes * 60 : timerMode === 'custom' ? targetMinutes * 60 : 3600;
  const displaySeconds = timerDisplaySeconds(elapsedSeconds, timerMode, targetMinutes);
  const progressFraction =
    timerMode === 'stopwatch'
      ? (elapsedSeconds % 3600) / 3600
      : targetSeconds > 0
      ? Math.min(1, elapsedSeconds / targetSeconds)
      : 0;

  const radius = 104;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressFraction);

  // Target-zero handling for Pomodoro/custom modes: announce completion, stop
  // the clock at the target, and offer the two next actions instead of silently
  // counting past the goal.
  useEffect(() => {
    if (timerMode === 'stopwatch' || targetSeconds <= 0) {
      targetFiredRef.current = false;
      setTargetReached(false);
      return;
    }
    if (elapsedSeconds < targetSeconds) {
      if (elapsedSeconds < Math.max(1, targetSeconds - 2)) {
        targetFiredRef.current = false;
        setTargetReached(false);
      }
      return;
    }
    if (targetFiredRef.current) return;
    targetFiredRef.current = true;
    setTargetReached(true);
  }, [elapsedSeconds, targetSeconds, timerMode, targetMinutes, isRunning, soundEnabled, vibrationEnabled, onPause]);

  const todayKey = studyDayKey();
  const latest=useMemo(()=>sessions.filter(s=>!s.deleted_at&&s.day<=todayKey&&s.seconds>0).sort((a,b)=>b.day.localeCompare(a.day)||b.created_at-a.created_at)[0],[sessions,todayKey]);
  const repeatContext = latest ? repeatPathContext(studyPaths, latest) : null;
  const todaySessions = useMemo(
    () => sessions.filter((s) => !s.deleted_at && normalizeStudyDay(s.day) === todayKey),
    [sessions, todayKey]
  );
  const [historyLimit,setHistoryLimit]=useState(0);
  const visibleSessions=useMemo(()=>historyLimit ? sessions.filter(s=>!s.deleted_at) : todaySessions,[sessions,todaySessions,historyLimit]);
  const todayTotalMinutes = useMemo(
    () => Math.round(todaySessions.reduce((sum, s) => sum + s.seconds, 0) / 60),
    [todaySessions]
  );

  const handlePlayPause = () => {
    if (isRunning) {
      playSound('click', soundEnabled);
      if (vibrationEnabled) triggerHaptic(15);
      onPause();
    } else if (isPaused) {
      playSound('start', soundEnabled);
      if (vibrationEnabled) triggerHaptic(25);
      onResume();
    } else {
      playSound('start', soundEnabled);
      if (vibrationEnabled) triggerHaptic(30);
      onStart();
    }
  };

  // Calm "planned part" strip shown inside the stage (and therefore in zen mode too).
  const planPath = findStudyPath(studyPaths, planContext?.pathId);
  const plannedTaskText = (planContext?.text || taskTitle || '').trim();
  const plannedPathName = planContext?.pathName || planPath?.name || '';
  const plannedSubject = getSubject(planContext?.subject || activeSubject);
  const plannedTargetAmount = Number(planContext?.targetAmount);
  const plannedTargetUnit = planContext?.targetUnit || 'عدد';
  const plannedMinutes = Number(planContext?.plannedMinutes);
  const hasPlannedContext = Boolean(
    plannedTaskText || plannedPathName || planContext
  );
  const pastPlannedTime = Number.isFinite(plannedMinutes) && plannedMinutes > 0 && elapsedSeconds > plannedMinutes * 60;

  const timerStage = (
    <div
      className={`focus-stage relative overflow-hidden bg-[#10152B] text-white flex flex-col justify-between transition-colors duration-500 ${
        isZenMode
          ? 'focus-zen w-full min-h-full rounded-none border-0 shadow-none px-4 sm:px-8 md:px-10 py-5 sm:py-8'
          : `rounded-3xl border ${seasonTheme.borderClass} p-3 sm:p-6`
      }`}
    >
      {/* Full-box Painted Seasonal Mountain Landscape + 60fps Particle Engine */}
      <SeasonalScene season={season} />

      {/* Top Controls + Single-Row 4-Season Switcher */}
      <div className={`focus-heading relative z-10 w-full space-y-3 ${isZenMode ? 'max-w-2xl mx-auto' : ''}`}>
        <div className="grid grid-cols-[44px_minmax(0,1fr)_44px] sm:grid-cols-[40px_minmax(0,1fr)_40px] items-center gap-2 w-full">
          <button
            type="button"
            onClick={toggleWakeLock}
            className={`w-[44px] h-[44px] sm:w-10 sm:h-10 shrink-0 rounded-xl backdrop-blur-md border flex items-center justify-center transition-all active:scale-95 cursor-pointer ${
              wakeLockActive
                ? 'bg-amber-400/25 border-amber-300/50 text-amber-100'
                : 'bg-black/28 hover:bg-black/45 border-white/14 text-white/95'
            }`}
            title={wakeLockActive ? 'صفحه روشن می‌ماند' : 'جلوگیری از خاموش شدن صفحه'}
            aria-label="بیدار نگه‌داشتن صفحه"
          >
            <Sun className="w-4 h-4" />
          </button>

          <div className="min-w-0 text-center flex flex-col items-center justify-center px-1">
            <div className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 max-w-full">
              <span className="text-[13.5px] sm:text-sm font-bold text-white drop-shadow-sm leading-tight">
                تمرکز روی هدف
              </span>
              <button
                type="button"
                aria-pressed={seasonPref === 'auto'}
                onClick={() => handleSelectSeason(seasonPref === 'auto' ? autoSeason : 'auto')}
                title={`تغییر خودکار فصل بر اساس تقویم شمسی (فصل فعلی: ${SEASON_THEMES[autoSeason].label})`}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-all active:scale-95 cursor-pointer border whitespace-nowrap ${
                  seasonPref === 'auto'
                    ? `${seasonTheme.chipActiveClass} shadow-xs`
                    : 'bg-black/28 border-white/14 text-white/75 hover:text-white hover:bg-black/40'
                }`}
              >
                <Sparkles className="w-2.5 h-2.5 shrink-0" />
                <span>خودکار</span>
              </button>
            </div>
            <div className={`text-[11px] font-medium mt-0.5 truncate max-w-full ${seasonTheme.accentTextClass}`}>
              {isRunning
                ? 'در حال مطالعه متمرکز'
                : isPaused
                ? 'تایمر متوقف شده'
                : seasonTheme.subtitle}
            </div>
          </div>

          <button
            type="button"
            onClick={handleToggleZen}
            className="w-[44px] h-[44px] sm:w-10 sm:h-10 shrink-0 rounded-xl bg-black/28 hover:bg-black/45 backdrop-blur-md border border-white/14 flex items-center justify-center text-white/95 transition-all active:scale-95 cursor-pointer"
            aria-label={isZenMode ? 'خروج از حالت تمام‌صفحه' : 'حالت تمرکز کامل (ذن)'}
          >
            {isZenMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Single-Row Glassmorphic 4-Season Switcher */}
        <div className="flex justify-center">
          <div
            role="radiogroup"
            aria-label="انتخاب فصل پس‌زمینه"
            className="inline-flex flex-nowrap items-center justify-center gap-1 p-1 rounded-2xl bg-black/32 backdrop-blur-md border border-white/12 max-w-full"
          >
            {SEASON_ORDER.map((id) => {
              const cfg = SEASON_THEMES[id];
              const Icon = cfg.icon;
              const isActive = season === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={isActive}
                  onClick={() => handleSelectSeason(id)}
                  className={`relative inline-flex items-center gap-1 px-2 sm:px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 transition-all active:scale-95 cursor-pointer border ${
                    isActive
                      ? cfg.chipActiveClass
                      : 'border-transparent text-white/75 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{cfg.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {hasPlannedContext && (
        <div className="timer-plan-strip relative z-10 mx-auto mt-3 w-full max-w-md rounded-2xl border border-white/15 bg-black/32 backdrop-blur-md px-3.5 py-3 text-white">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold text-white/60">
                {planContext?.itemId ? 'پارت برنامه' : plannedPathName ? 'مسیر مطالعه' : 'آخرین پارت'}{plannedPathName ? ` · ${plannedPathName}` : ''}
              </div>
              <div className="mt-0.5 text-[13px] font-extrabold leading-6 break-words">
                {plannedTaskText || 'ادامه مطالعه'}
              </div>
            </div>
            <span className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-white/10 px-2 py-1 text-[10px] font-bold text-white/85">
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: plannedSubject.color }} />
              {plannedSubject.name}
            </span>
          </div>
          {((Number.isFinite(plannedTargetAmount) && plannedTargetAmount > 0) ||
            (Number.isFinite(plannedMinutes) && plannedMinutes > 0)) && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10.5px] font-bold">
              {Number.isFinite(plannedTargetAmount) && plannedTargetAmount > 0 && (
                <span className="rounded-lg bg-white/10 px-2 py-1">
                  هدف: {faNum(plannedTargetAmount)} {plannedTargetUnit}
                </span>
              )}
              {Number.isFinite(plannedMinutes) && plannedMinutes > 0 && (
                <span className="rounded-lg bg-white/10 px-2 py-1">
                  زمان پیشنهادی: {faNum(plannedMinutes)} دقیقه
                </span>
              )}
            </div>
          )}
          {(Number.isFinite(plannedTargetAmount) && plannedTargetAmount > 0) ||
          (Number.isFinite(plannedMinutes) && plannedMinutes > 0) ? (
            <p className={`${pastPlannedTime ? '' : 'focus-hint'} mt-2 text-[10.5px] font-medium leading-5 text-white/80`}>
              {pastPlannedTime
                ? 'از زمان پیشنهادی گذشتی؛ هر وقت آماده بودی ثبتش کن. هیچ فشاری نیست.'
                : 'هرچقدر پیش بروی، در پایان ثبت می‌شود؛ لازم نیست تا آخرِ هدف بمانی.'}
            </p>
          ) : null}
        </div>
      )}

      {/* Circular Glowing Ring Timer */}
      <div className="focus-dial relative z-10 flex flex-col items-center justify-center my-4">
        <div className="relative size-[clamp(184px,54vw,228px)] flex items-center justify-center">
          <svg
            className="w-full h-full -rotate-90 drop-shadow-[0_6px_24px_rgba(0,0,0,0.38)]"
            viewBox="0 0 240 240"
          >
            <defs>
              <linearGradient id={`focusRingGrad-${season}`} x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={seasonTheme.ringStops[0]} />
                <stop offset="55%" stopColor={seasonTheme.ringStops[1]} />
                <stop offset="100%" stopColor={seasonTheme.ringStops[2]} />
              </linearGradient>
            </defs>
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill={seasonTheme.ringFill}
              stroke={seasonTheme.ringTrack}
              strokeWidth="7"
            />
            <circle
              cx="120"
              cy="120"
              r={radius}
              fill="none"
              stroke={`url(#focusRingGrad-${season})`}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              className="transition-all duration-500"
            />
          </svg>

          <div className="dial-face absolute inset-0 flex flex-col items-center justify-center text-center">
            <div role="timer" dir="ltr" className="font-extrabold tracking-[-0.03em] leading-none tabular-nums drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]" style={{fontSize: `min(40px, ${122 / fmtClock(displaySeconds).length}cqw)`}}>
              {fmtClock(displaySeconds)}
            </div>
            <div className={`text-xs mt-2 font-semibold drop-shadow-sm ${seasonTheme.accentTextClass}`}>
              {timerMode === 'stopwatch' ? 'زمان سپری‌شده' : 'زمان مطالعه'}
            </div>
          </div>
        </div>
      </div>

      {targetReached && (
        <div className="relative z-10 mx-auto w-full max-w-sm rounded-2xl bg-emerald-500/20 border border-emerald-300/45 backdrop-blur-md px-3.5 py-3 flex flex-col gap-2.5 text-white text-center">
          <div className="text-xs font-black flex items-center justify-center gap-1.5">
            <Sparkles className="w-4 h-4" />
            هدف {faNum(targetMinutes)} دقیقه‌ای کامل شد!
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                playSound('click', soundEnabled);
                finishFromStage();
              }}
              className="px-4 py-2 rounded-xl bg-white text-[#10152B] text-xs font-extrabold hover:bg-white/90 transition-colors cursor-pointer"
            >
              ثبت جلسه
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('click', soundEnabled);
                setTargetReached(false);
                finishFromStage();
              }}
              className="px-4 py-2 rounded-xl bg-black/30 border border-white/25 text-xs font-bold hover:bg-black/45 transition-colors cursor-pointer"
            >
              ثبت و استراحت
            </button>
          </div>
        </div>
      )}

      {/* Tactile Controls + Subject Strip */}
      <div className="focus-actions relative z-10 space-y-4">
        <div className="flex items-end justify-center gap-4">
          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => {
                if (elapsedSeconds > 0) {
                  if (isZenMode) handleToggleZen();
                  setConfirmResetOpen(true);
                }
              }}
              disabled={elapsedSeconds === 0 && !isRunning}
              className="w-12 h-12 rounded-full bg-black/30 hover:bg-black/45 backdrop-blur-md border border-white/18 disabled:opacity-40 flex items-center justify-center text-white transition-all active:scale-95 cursor-pointer"
              aria-label="بازنشانی تایمر"
              title="بازنشانی تایمر"
            >
              <RotateCcw className="w-5 h-5" />
            </button>
            <span className="text-xs font-bold text-white">بازنشانی</span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={handlePlayPause}
              className={`w-16 h-16 rounded-full ${seasonTheme.playButtonClass} shadow-[0_10px_24px_rgba(0,0,0,0.35)] flex items-center justify-center transition-all active:scale-95 cursor-pointer`}
              aria-label={isRunning ? 'توقف موقت' : 'شروع یا ادامه'}
            >
              {isRunning ? (
                <Pause className="w-7 h-7 fill-current" />
              ) : (
                <Play className="w-7 h-7 fill-current mr-[-2px]" />
              )}
            </button>
            <span className="text-xs font-bold text-white">
              {isRunning ? 'توقف موقت' : isPaused ? 'ادامه' : 'شروع'}
            </span>
          </div>

          <div className="flex flex-col items-center gap-1">
            <button
              type="button"
              onClick={() => {
                playSound('click', soundEnabled);
                finishFromStage();
              }}
              disabled={elapsedSeconds === 0}
              className={`w-12 h-12 rounded-full bg-black/30 ${seasonTheme.finishHoverClass} backdrop-blur-md border border-white/18 disabled:opacity-40 flex items-center justify-center text-white transition-all active:scale-95 cursor-pointer`}
              aria-label="پایان و ثبت جلسه"
              title="پایان و ثبت جلسه"
            >
              <CheckCircle2 className="w-5 h-5" />
            </button>
            <span className="text-xs font-bold text-white">پایان و ثبت</span>
          </div>
        </div>

        {/* Bottom Subject Status Bar */}
        <div className="mx-auto max-w-sm rounded-2xl bg-black/32 backdrop-blur-md border border-white/15 px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: currentSubj.color }}
            />
            <span className="font-bold truncate">{currentSubj.name}</span>
            {activeChapter && (
              <>
                <span className="text-white/60">·</span>
                <span className="text-white/85 truncate">{activeChapter}</span>
              </>
            )}
          </div>
          <span className={`font-bold tabular-nums shrink-0 ${seasonTheme.badgeTextClass}`}>
            {formatStudyDuration(Math.floor((todaySessions.filter(s=>s.subject===activeSubject).reduce((sum,s)=>sum+s.seconds,0)+(timerDay === todayKey ? elapsedSeconds : 0))/60), true)}
          </span>
        </div>
      </div>
    </div>
  );

  if (isZenMode && typeof document !== 'undefined') {
    return createPortal(
      <motion.div
        dir="rtl"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: EASE_SMOOTH }}
        className="fixed inset-0 z-[9999] w-screen h-dvh m-0 p-0 rounded-none border-0 overflow-y-auto overscroll-contain"
      >
        {timerStage}
      </motion.div>,
      document.body
    );
  }

  return (
    <StaggerGroup
      style={seasonalCssVars}
      className="relative -mx-3.5 -mt-4 px-3.5 pt-3.5 sm:-mx-6 sm:-mt-6 sm:px-6 sm:pt-4 lg:-mx-8 lg:-mt-8 lg:px-8 lg:pt-5 pb-6 space-y-4 lg:space-y-5 bg-[radial-gradient(ellipse_85%_45%_at_50%_0%,var(--season-aura),transparent_72%)] transition-colors duration-500"
    >
      {/* Centered Liquid-Transfer Mode Switcher (AI Studio exact match) */}
      <StaggerItem className="flex justify-center">
        <LiquidModeTabs
          value={timerMode}
          onChange={(m) => {
            setTimerMode(m);
            if (m === 'pomodoro') setTargetMinutes(25);
            if (m === 'custom') setTargetMinutes(50);
          }}
          liquidBackground="var(--accent)"
          options={[
            { id: 'pomodoro', label: 'پومودورو', icon: TimerIcon },
            { id: 'custom', label: 'زمان دلخواه', icon: SlidersHorizontal },
            { id: 'stopwatch', label: 'کرنومتر', icon: Gauge },
          ]}
        />
      </StaggerItem>

      {/* Compact Floating Mini-Timer Bar when scrolled down */}
      <AnimatePresence>
        {isStageScrolledOut && (
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -8 }}
            transition={{ duration: 0.18, ease: EASE_SMOOTH }}
            className="fixed top-[68px] inset-x-3.5 sm:inset-x-auto sm:left-6 sm:w-[372px] z-30 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-md border border-[var(--border-strong)] shadow-lg overflow-hidden"
          >
            <div className="px-3.5 py-2.5 flex items-center justify-between gap-2.5">
              <button
                type="button"
                onClick={() =>
                  stageRef.current?.scrollIntoView({
                    behavior: prefersReduced ? 'auto' : 'smooth',
                    block: 'start',
                  })
                }
                className="flex items-center gap-2.5 min-w-0 text-right cursor-pointer group"
                title="بازگشت به اتاق تمرکز"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: currentSubj.color }}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink-primary)] truncate">
                    {currentSubj.name}
                  </div>
                  <div className="text-[10.5px] text-[var(--ink-muted)] truncate">
                    {activeChapter || 'بدون فصل انتخاب‌شده'}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <span className="text-sm font-extrabold text-[var(--accent-ink)] tabular-nums">
                  {fmtClock(displaySeconds)}
                </span>
                <button
                  type="button"
                  onClick={handlePlayPause}
                  className="w-8 h-8 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                  aria-label={isRunning ? 'توقف موقت' : 'شروع یا ادامه'}
                >
                  {isRunning ? (
                    <Pause className="w-3.5 h-3.5 fill-current" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-current mr-[-1px]" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    stageRef.current?.scrollIntoView({
                      behavior: prefersReduced ? 'auto' : 'smooth',
                      block: 'start',
                    })
                  }
                  className="w-8 h-8 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--accent-ink)] flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                  aria-label="بازگشت به تایمر"
                >
                  <ChevronUp className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="h-[2.5px] w-full bg-[var(--border-hairline)]">
              <div
                className="h-full transition-all duration-300"
                style={{
                  width: `${Math.round(progressFraction * 100)}%`,
                  background: `linear-gradient(to left, ${seasonTheme.ringStops[0]}, ${seasonTheme.ringStops[2]})`,
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Left/Primary Visual Stage */}
        <StaggerItem className="lg:col-span-7">
          <div ref={stageRef} className="scroll-mt-20">
            {timerStage}
          </div>
        </StaggerItem>

        {/* Right Settings & History Column */}
        <div className="lg:col-span-5 space-y-4">
          {/* Session Settings Card */}
          <StaggerItem className="scroll-mt-20">
            <Card padding="md" className="space-y-4 transition-colors duration-300">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
                    <BookOpen className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-[13px] font-extrabold text-[var(--ink-primary)]">
                    تنظیمات جلسه
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11px] font-bold text-[var(--accent-ink)] tabular-nums">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: currentSubj.color }}
                  />
                  <span>{currentSubj.short || currentSubj.name}</span>
                  {timerMode !== 'stopwatch' && (
                    <>
                      <span className="opacity-45">·</span>
                      <span>{toPersianDigits(targetMinutes)} د</span>
                    </>
                  )}
                </span>
              </div>

              {/* Konkoor / Final Filter + Subject Pills */}
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <div className="inline-flex items-center gap-1 bg-[var(--bg-subtle)] p-0.5 rounded-xl border border-[var(--border-hairline)]">
                  {(['konkoor', 'final', 'all'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategoryFilter(cat)}
                      aria-pressed={categoryFilter === cat}
                      className={`px-2 py-1 rounded-lg font-bold cursor-pointer transition-colors ${
                        categoryFilter === cat
                          ? 'bg-[var(--bg-surface)] text-[var(--accent-ink)] shadow-xs'
                          : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                      }`}
                    >
                      {cat === 'konkoor' ? 'کنکوری' : cat === 'final' ? 'نهایی' : 'همه'}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={onOpenManualModal}
                  className="inline-flex items-center gap-1 font-bold text-[var(--accent-ink)] hover:underline cursor-pointer"
                >
                  <PlusCircle className="w-3.5 h-3.5" />
                  <span>ثبت دستی</span>
                </button>
              </div>

              {latest&&!isRunning&&!isPaused&&<button type="button" className="study-action last-session" onClick={()=>{
                const topic=latest.goftar||'', chapter=latest.chapter||'';
                setCategoryFilter('all');onRepeatSession(latest.subject, repeatContext);onSelectBook?.(latest.book||'all');
                onSelectChapter?.(chapter===topic?'':topic&&chapter.endsWith(`(${topic})`)?chapter.slice(0,-topic.length-2).trim():chapter);
                onSelectGoftar?.(topic);
              }}><RotateCcw size={17} aria-hidden/><b>آخرین پارت</b><span className="truncate">
                {[repeatContext?.pathName || getSubject(latest.subject).short, latest.chapter || (repeatContext?.pathId && latest.pathPosition)].filter(Boolean).join(' · ')}
              </span></button>}
              {/* Subject Segmented Pills with spring selection */}
              <div className="flex flex-wrap gap-1.5">
                {displayedSubjects.map((sub) => {
                  const active = activeSubject === sub.id;
                  return (
                    <motion.button
                      key={sub.id}
                      aria-pressed={active}
                      type="button"
                      whileTap={prefersReduced ? undefined : { scale: 0.96 }}
                      onClick={() => {
                        onSelectSubject(sub.id);
                        onSelectBook?.('all');
                        onSelectChapter?.('');
                        onSelectGoftar?.('');
                        playSound('click', soundEnabled);
                      }}
                      className={`relative px-2.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap cursor-pointer border text-center flex items-center justify-center gap-1.5 overflow-hidden ${
                        active
                          ? 'text-[var(--accent-on-solid)] border-transparent shadow-[0_4px_12px_-3px_var(--accent-shadow)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] border-[var(--border-hairline)] hover:border-[var(--accent)]/45'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="timer-subject-pill"
                          transition={
                            prefersReduced
                              ? { duration: 0.1 }
                              : { type: 'spring', stiffness: 420, damping: 32, mass: 0.8 }
                          }
                          className="absolute inset-0 rounded-xl"
                          style={{ background: 'var(--accent)' }}
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`relative z-10 w-1.5 h-1.5 rounded-full shrink-0 ${
                          active ? 'bg-white/90' : ''
                        }`}
                        style={active ? undefined : { backgroundColor: sub.color }}
                      />
                      <span className="relative z-10 truncate">{sub.short || sub.name}</span>
                    </motion.button>
                  );
                })}
              </div>

              {/* Book / Chapter / Lesson Selectors */}
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={activeSubject}
                  initial={prefersReduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -3 }}
                  transition={{ duration: 0.16, ease: EASE_SMOOTH }}
                  className="grid grid-cols-1 gap-2.5"
                >
                  {bookOptions.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[var(--ink-muted)] block">
                        پایه / کتاب
                      </label>
                      <select
                        aria-label="پایه" value={selectedBook}
                        onChange={(e) => {
                          setInternalBook(e.target.value);
                          onSelectBook?.(e.target.value);
                          onSelectChapter?.('');
                          onSelectGoftar?.('');
                        }}
                        className="w-full h-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)] transition-colors appearance-none px-3"
                      >
                        <option value="all">همه پایه‌ها</option>
                        {bookOptions
                          .filter((b) => b.id !== 'all')
                          .map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.title}
                            </option>
                          ))}
                      </select>
                    </div>
                  )}

                  {subjectChapters.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[var(--ink-muted)] block">
                        فصل
                      </label>
                      <select
                        aria-label="فصل" value={activeChapter}
                        onChange={(e) => {
                          onSelectChapter?.(e.target.value);
                          onSelectGoftar?.('');
                        }}
                        className="w-full h-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)] transition-colors appearance-none px-3"
                      >
                        <option value="">انتخاب فصل (اختیاری)</option>
                        {subjectChapters.map((ch) => (
                          <option key={ch} value={ch}>
                            {ch}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {subjectTopics.length > 0 && (
                    <div className="space-y-1">
                      <label className="text-[11px] font-semibold text-[var(--ink-muted)] block">
                        مبحث / گفتار (اختیاری)
                      </label>
                      <select
                        aria-label="گفتار یا مبحث" value={activeGoftar}
                        onChange={(e) => onSelectGoftar?.(e.target.value)}
                        className="w-full h-10 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs font-medium text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)] transition-colors appearance-none px-3"
                      >
                        <option value="">کل فصل — بدون گفتار / مبحث</option>
                        {subjectTopics.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Animated Duration Presets Strip */}
              <AnimatedCollapse open={timerMode !== 'stopwatch'}>
                <div className="pt-0.5 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-[var(--ink-muted)]">
                      مدت زمان (دقیقه)
                    </span>
                    <span className="font-bold text-[var(--accent-ink)] tabular-nums">
                      {toPersianDigits(targetMinutes)} دقیقه
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
                    {PRESET_DURATIONS.map((mins) => {
                      const active = targetMinutes === mins;
                      return (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setTargetMinutes(mins)}
                          className={`relative h-8 rounded-lg text-xs font-bold tabular-nums cursor-pointer transition-colors flex items-center justify-center ${
                            active
                              ? 'text-[var(--accent-on-solid)]'
                              : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                          }`}
                        >
                          {active && (
                            <motion.span
                              layoutId="timer-duration-pill"
                              transition={
                                prefersReduced
                                  ? { duration: 0.1 }
                                  : { type: 'spring', stiffness: 440, damping: 34 }
                              }
                              className="absolute inset-0 rounded-lg shadow-xs"
                              style={{ background: 'var(--accent)' }}
                              aria-hidden="true"
                            />
                          )}
                          <span className="relative z-10">{toPersianDigits(mins)}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </AnimatedCollapse>
            </Card>
          </StaggerItem>

          {/* Today's Sessions Card */}
          <StaggerItem>
            <Card padding="md" className="space-y-3 transition-colors duration-300">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="w-7 h-7 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
                    <Clock className="w-3.5 h-3.5" />
                  </span>
                  <h3 className="text-[13px] font-extrabold text-[var(--ink-primary)]">
                    {historyLimit?'سوابق مطالعه':'جلسات امروز'}
                  </h3>
                </div>
                <span className="px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[11px] font-bold text-[var(--accent-ink)] tabular-nums">
                  {historyLimit?`${faNum(visibleSessions.length)} جلسه`:todaySessions.length > 0
                    ? `${toPersianDigits(todaySessions.length)} جلسه · ${formatStudyDuration(todayTotalMinutes, true)}`
                    : `${toPersianDigits(0)} جلسه`}
                </span>
              </div>

              <button type="button" className="text-xs py-3 font-bold text-[var(--accent-ink)]" onClick={()=>setHistoryLimit(historyLimit?0:30)}>{historyLimit?'فقط امروز':'همهٔ جلسات و ویرایش'}</button>
              {visibleSessions.length > 0 ? (
                historyLimit > 0 ? (
                <div className="space-y-2 lg:max-h-96 lg:overflow-y-auto">
                  {[...visibleSessions]
                    .sort((a, b) => normalizeStudyDay(b.day).localeCompare(normalizeStudyDay(a.day)) || (b.created_at || 0) - (a.created_at || 0))
                    .slice(0, historyLimit || todaySessions.length)
                    .map((s) => {
                      const sub = getSubject(s.subject);
                      const totalTests = (s.correct || 0) + (s.wrong || 0) + (s.blank || 0);
                      const timeRange = formatSessionTimeRange(s.created_at, s.seconds, s.first_started_at);
                      return (
                        <div
                          key={s.id}
                          className="grid grid-cols-[1fr_auto] gap-1.5 p-3 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] text-xs"
                        >
                          <strong className="text-sm text-[var(--ink-primary)]">{sub.name}</strong>
                          <bdi dir="ltr" className="text-end text-base font-bold tabular-nums text-[var(--accent-ink)]">{fmtClock(s.seconds)}</bdi>
                          {totalTests > 0 && (
                            <div className="col-span-2 leading-6 [overflow-wrap:anywhere]">
                              {faNum(totalTests)} تست
                            </div>
                          )}
                          <span className="self-center tabular-nums">
                            {historyLimit ? formatPersianDate(normalizeStudyDay(s.day),'short') : timeRange || 'امروز'}
                          </span>
                          <div className="flex gap-1 justify-end [&_button]:size-11 [&_svg]:mx-auto">
                            {onEditSession && (
                              <button
                                type="button"
                                onClick={() => onEditSession(s)}
                                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-[var(--accent-ink)] hover:bg-[var(--accent-soft)] transition-colors"
                                title="ویرایش جلسه"
                                aria-label={`ویرایش جلسه ${sub.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {onDeleteSession && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (window.confirm('این جلسه حذف شود؟ امکان بازیابی از پشتیبان وجود دارد.')) {
                                    onDeleteSession(s.id);
                                  }
                                }}
                                className="p-1.5 rounded-lg text-[var(--ink-muted)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                                title="حذف جلسه"
                                aria-label={`حذف جلسه ${sub.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  {historyLimit>0 && historyLimit<visibleSessions.length && <button type="button" className="p-3 text-xs" onClick={()=>setHistoryLimit(n=>n+30)}>جلسات قدیمی‌تر</button>}
                </div>
                ) : (
                  <StudyTimeline
                    sessions={todaySessions}
                    now={Date.now()}
                    ongoing={!isRunning}
                    onEditSession={onEditSession}
                    onDeleteSession={onDeleteSession}
                  />
                )
              ) : (
                <div className="py-5 text-center text-xs text-[var(--ink-muted)]">
                  {historyLimit?'هنوز جلسه‌ای ثبت نشده است.':'هنوز جلسه‌ای برای امروز ثبت نشده است.'}
                </div>
              )}
            </Card>
          </StaggerItem>
        </div>
      </div>

      {/* Confirm Reset Modal */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="timer-reset-title"
          className="rn-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
        >
          <div
            ref={resetPanelRef}
            tabIndex={-1}
            className="rn-modal-panel w-full max-w-sm rounded-3xl yar-surface p-5 space-y-4 shadow-2xl outline-none"
          >
            <div className="flex items-center gap-2.5 text-[var(--danger)]">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <h4 id="timer-reset-title" className="text-sm font-black">بازنشانی تایمر</h4>
            </div>
            <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
              زمان سپری‌شده ({fmtClock(elapsedSeconds)}) بدون ثبت در کارنامه پاک شود؟
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 rounded-xl yar-inset text-xs font-bold text-[var(--ink-primary)] cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                  onReset();
                }}
                className="px-4 py-2 rounded-xl bg-[var(--danger)] text-white text-xs font-bold cursor-pointer"
              >
                بازنشانی
              </button>
            </div>
          </div>
        </div>
      )}
    </StaggerGroup>
  );
};
