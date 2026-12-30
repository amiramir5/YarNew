import React, { useState, useEffect, useRef, useMemo, lazy, Suspense } from 'react';
import { MotionConfig } from 'motion/react';
import { toggleDayOff } from './lib/calendarDays';
import { applyAccentThemeTokens } from './tokens/accentThemes';
import { PageTransition } from './components/motion/MotionPrimitives';
import { FocusSounds } from './components/FocusSounds';
import {
  AppSettings,
  Exam,
  MistakeCard,
  ProgressEntry,
  QuickNote,
  QuizQuestion,
  Session,
  DailyPlan,
  PlanTaskStatus,
  StudyPath,
  TimerPlanContext,
  ViewId,
} from './types';
import {
  loadSessions,
  saveSessions,
  loadExams,
  saveExams,
  loadMistakes,
  prepareCardImages,
  saveMistakes,
  loadPlans,
  savePlans,
  loadNotes,
  saveNotes,
  loadProgress,
  saveProgress,
  loadSettings,
  getUserScopedKey,
  STORAGE_KEYS,
  saveSettings,
  loadChecklist,
  loadChecklistUpdatedAt,
  loadSettingsUpdatedAt,
  saveChecklist,
  loadTimerState,
  type StoredTimerState,
  loadRestState,
  saveRestState,
  sanitizeRestReasons,
  exportAllDataJson,
  getActiveUserEmail,
  uid,
  runNightlyAutoBackup,
  buildBackupPayload,
  STORAGE_ERROR_EVENT,
} from './lib/storage';
import {
  computeStreak,
  studyDayKey,
  addDays,
  normalizeStudyDay,
  fmtClock,
} from './lib/jalali';
import { SESSION_TYPES, getSubject } from './lib/constants';
import {taskSubject} from './lib/rhythm';
import { isArchivedCard, reviewCard, type Grade } from './lib/recall';
import { loadSavedTimerMode, loadSavedTargetMinutes } from './lib/timerDisplay';
import { playSound, triggerHaptic } from './lib/audio';
import {
  pushSessionToCloud,
  pushExamToCloud,
  pushMistakeToCloud,
  pushPlanToCloud,
  pushNoteToCloud,
  pushProgressToCloud,
  pushChecklistToCloud,
  pushSettingsToCloud,
  fetchCloudData,
  fetchCloudSettingsWithMeta,
  mergeWithLastWriteWins,
  selectLocalRecordsToPush,
  flushOutboxQueue,
  loadOutbox,
  syncAllLocalDataToCloud,
  pushAutoBackupToCloud,
} from './lib/cloudSync';
import {
  broadcastMyState,
  fetchRemotePartnerState,
  subscribeToPartnerRealtime,
  derivePartnerLive,
  mergePartnerSnapshot,
  getStoredPartnerState,
  CoupleMemberState,
} from './lib/coupleSync';
import { requestAppWakeLock, releaseAppWakeLock } from './lib/wakeLock';
import { reconcileStartupData } from './lib/startupRecovery';
import { mergePlansForDay, planItemStatus, startPlanItem, withPlanItemStatus } from './lib/planMerge';
import { applyStudyPathPosition, mergeStudyPaths, normalizeStudyPaths } from './lib/studyPaths';
import { restoreDeletedMistakeCard } from './lib/leitnerProtection';
import { studyTotals } from './lib/studyReport';
import { createLocalSnapshot } from './lib/autoBackup';
import { idbPut, idbDelete, IDB_STORES } from './lib/indexedDb';
import {
  checkAuthUrl,
  isPasswordRecoveryRequested,
  consumePasswordRecoveryRequested,
} from './lib/auth';

import { getSupabaseClient } from './lib/supabase';
import { Header } from './components/Header';
import { BottomNav } from './components/BottomNav';
import { CommandPalette } from './components/CommandPalette';
import { AuthModal } from './components/common/AuthModal';
import { ProactiveFloatingWidget } from './components/common/ProactiveFloatingWidget';
import { ToastContainer, ToastItem } from './components/common/ToastContainer';

// Views
import { HomeView } from './components/views/HomeView';
import { companionAchievement, studyMilestones } from './lib/studyCompanions';
import { sessionProgress } from './lib/studyWorkflow';
import { timerFields } from './lib/smartStudy';

// Non-home views are split into separate chunks so the first screen does not
// wait for charts, simulator and settings code to download.
const TimerView = lazy(() => import('./components/views/TimerView').then((m) => ({ default: m.TimerView })));
const CompanionsView = lazy(() => import('./components/views/CompanionsView').then((m) => ({ default: m.CompanionsView })));
const ExamsView = lazy(() => import('./components/views/ExamsView').then((m) => ({ default: m.ExamsView })));
const MistakesView = lazy(() => import('./components/views/MistakesView').then((m) => ({ default: m.MistakesView })));
const SimulatorView = lazy(() => import('./components/views/SimulatorView').then((m) => ({ default: m.SimulatorView })));
const PlanView = lazy(() => import('./components/views/PlanView').then((m) => ({ default: m.PlanView })));
const StatsView = lazy(() => import('./components/views/StatsView').then((m) => ({ default: m.StatsView })));
const MonthlyView = lazy(() => import('./components/views/MonthlyView').then((m) => ({ default: m.MonthlyView })));
const CoupleView = lazy(() => import('./components/views/CoupleView').then((m) => ({ default: m.CoupleView })));
const AIView = lazy(() => import('./components/views/AIView').then((m) => ({ default: m.AIView })));
const SettingsView = lazy(() => import('./components/views/SettingsView').then((m) => ({ default: m.SettingsView })));
const DiagView = lazy(() => import('./components/views/DiagView').then((m) => ({ default: m.DiagView })));

// Modals
import { TimeWheelModal } from './components/common/TimeWheelModal';
import {StorageHelp} from './components/common/StorageHelp';
import { JalaliDatePickerModal } from './components/common/JalaliDatePickerModal';
import { ImageLightbox } from './components/common/ImageLightbox';
import { StaleTimerModal } from './components/common/StaleTimerModal';
const AIQuizModal = lazy(() => import('./components/common/AIQuizModal').then(m => ({default:m.AIQuizModal})));
import { ManualSessionModal } from './components/common/ManualSessionModal';
import { FinishSessionModal } from './components/common/FinishSessionModal';
import { SleepPrompt } from './components/common/SleepPrompt';
import { markSleepAsked, sleepDue } from './lib/checkins';
import { todayIso } from './lib/jalali';
import { RestReasonModal } from './components/common/RestReasonModal';
import { MoodCheckInModal } from './components/common/MoodCheckInModal';
import {
  dismissMoodSlot,
  loadMoodRecords,
  mergeMoodRecords,
  saveMoodRecords,
  getDueMoodSlot,
  getMoodSlotForDate,
  saveMoodAnswer,
  type MoodId,
  type MoodSlot,
} from './lib/mood';
import { timerElapsedMs } from './lib/timerElapsed';
import { reconcileTimers, restoreTimerMode, saveTimerChange } from './lib/timerSync';
import { shouldAskRestReason } from './lib/studyTimeline';
import { getLiveTimerSeconds, setLiveTimerSeconds, useLiveTimerSeconds } from './lib/liveTimer';

/**
 * Watches the live timer store for the study-target milestone without
 * re-rendering the whole app each second. Renders nothing.
 */
function TimerTargetWatcher({
  running,
  startedAt,
  baseElapsedSeconds,
  onReach,
}: {
  running: boolean;
  startedAt: number | null;
  baseElapsedSeconds: number;
  onReach: () => void;
}) {
  const liveSeconds = useLiveTimerSeconds();
  const firedKeyRef = useRef<string>('');
  const elapsed = running ? Math.max(baseElapsedSeconds, liveSeconds) : baseElapsedSeconds;

  useEffect(() => {
    if (!running || !startedAt) {
      firedKeyRef.current = '';
      return;
    }
    if (loadSavedTimerMode() === 'stopwatch') return;
    if (elapsed < loadSavedTargetMinutes() * 60) return;
    const key = `${startedAt}`;
    if (firedKeyRef.current === key) return;
    firedKeyRef.current = key;
    onReach();
  }, [running, startedAt, elapsed, onReach]);

  return null;
}

/**
 * Upsert one plan into the local list while folding any legacy duplicate
 * records for the same study day into it. Returns the full next list and the
 * records that must be pushed to the cloud (saved plan + tombstones).
 */
function upsertPlanWithDuplicates(
  prevPlans: DailyPlan[],
  plan: DailyPlan,
  now: number
): { updated: DailyPlan[]; toPush: DailyPlan[] } {
  const isoDay = normalizeStudyDay(plan.day) || plan.day;
  const incoming: DailyPlan = { ...plan, day: isoDay, updated_at: now };

  const sameDayDuplicates = prevPlans.filter(
    (p) =>
      p &&
      !p.deleted_at &&
      p.id !== incoming.id &&
      normalizeStudyDay(p.day) === isoDay
  );
  let toSave: DailyPlan = incoming;
  const tombstones: DailyPlan[] = [];
  if (sameDayDuplicates.length > 0) {
    const merged = prevPlans.some((p) => p.id === incoming.id)
      ? incoming
      : mergePlansForDay([incoming, ...sameDayDuplicates], isoDay);
    if (merged) {
      toSave = {
        ...merged,
        id: incoming.id,
        created_at: incoming.created_at ?? merged.created_at,
        updated_at: now,
      };
    }
    sameDayDuplicates.forEach((dup) => {
      tombstones.push({ ...dup, deleted_at: now, updated_at: now });
    });
  }

  const tombstoneById = new Map(tombstones.map((t) => [t.id, t]));
  const idx = prevPlans.findIndex((p) => p.id === toSave.id);
  const updated =
    idx >= 0
      ? prevPlans.map((p) => (p.id === toSave.id ? toSave : tombstoneById.get(p.id) || p))
      : [toSave, ...prevPlans.map((p) => tombstoneById.get(p.id) || p)];
  return { updated, toPush: [toSave, ...tombstones] };
}

export default function App() {
  // App Core State
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [sessions, setSessions] = useState<Session[]>(() => loadSessions());
  const [exams, setExams] = useState<Exam[]>(() => loadExams());
  const [mistakes, setMistakes] = useState<MistakeCard[]>(() => loadMistakes());
  const [plans, setPlans] = useState<DailyPlan[]>(() => loadPlans());
  const draftOwner = getActiveUserEmail();
  const plannerDrafts = useMemo(() => new Map<string, unknown>(), [draftOwner]);
  const [notes, setNotes] = useState<QuickNote[]>(() => loadNotes());
  const [progressList, setProgressList] = useState<ProgressEntry[]>(() => loadProgress());
  const [checklist, setChecklist] = useState<Record<string, boolean>>(() => loadChecklist());
  const daysOff = useMemo(() => settings.daysOff || [], [settings.daysOff]);
  const skippedChapters = useMemo(() => settings.skippedChapters || [], [settings.skippedChapters]);
  const studyPaths = useMemo(() => normalizeStudyPaths(settings.studyPaths), [settings.studyPaths]);
  const [recoverySettled, setRecoverySettled] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [storageHelp,setStorageHelp]=useState(false);
  const lastStorageErrorRef = useRef<{ message: string; at: number }>({ message: '', at: 0 });

  // Startup IndexedDB reconciliation runs in the background. The UI renders
  // immediately from localStorage and is never blocked by a locked database,
  // a hung request, or a slow browser. Recovered rows are merged into whatever
  // is already in memory instead of replacing edits made while this ran.
  useEffect(() => {
    let isMounted = true;
    const timeoutId = window.setTimeout(() => {
      if (isMounted) setRecoverySettled(true);
    }, 5000);

    reconcileStartupData()
      .then((res) => {
        if (!isMounted) return;
        if (res.recoveredFromIdb) {
          setSessions((prev) => mergeWithLastWriteWins(prev, loadSessions()));
          setExams((prev) => mergeWithLastWriteWins(prev, loadExams()));
          setMistakes((prev) => mergeWithLastWriteWins(prev, loadMistakes()));
          setPlans((prev) => mergeWithLastWriteWins(prev, loadPlans()));
          setNotes((prev) => mergeWithLastWriteWins(prev, loadNotes()));
          setProgressList((prev) => mergeWithLastWriteWins(prev, loadProgress()));
          setChecklist((prev) => ({ ...loadChecklist(), ...prev }));
          setSettings(loadSettings());
        }
      })
      .catch((err) => {
        console.warn('[StartupRecovery] Notice:', err);
      })
      .finally(() => {
        window.clearTimeout(timeoutId);
        if (isMounted) setRecoverySettled(true);
      });
    return () => {
      isMounted = false;
      window.clearTimeout(timeoutId);
    };
  }, []);

  // Storage failures are reported from the storage layer as a global event so
  // every save path (sessions, plans, settings, backups…) can surface the same
  // honest message without each caller having to duplicate quota handling.
  useEffect(() => {
    const handleStorageError = (event: Event) => {
      const detail = (event as CustomEvent<{ isQuota?: boolean; isBackup?: boolean; isIndexedDb?:boolean; isQueue?:boolean }>).detail || {};
      const message = (detail.isQuota?'فضای ذخیرهٔ مرورگر کافی نیست. ':'') + (detail.isBackup
        ? 'پشتیبان محلی ساخته نشد. این هشدار مربوط به نسخهٔ پشتیبان است.'
        : detail.isQueue?'صف ارسال به ابر ذخیره نشد. از اطلاعاتت فایل بگیر.'
        : detail.isIndexedDb?'ذخیره در پایگاه محلی مرورگر ناموفق بود. اطلاعاتت را بررسی کن.'
        :'این تغییر ذخیره نشد. بعد از بررسی فضا، دوباره ثبتش کن.');
      const now = Date.now();
      if (now - lastStorageErrorRef.current.at < (detail.isBackup?3600000:4000) && lastStorageErrorRef.current.message === message) {
        return;
      }
      lastStorageErrorRef.current = { message, at: now };
      const id = `storage-${now}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.filter(t=>t.message!==message).slice(-2), { id, message, type: detail.isBackup ? 'warning' : 'error', onHelp:()=>setStorageHelp(true) }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((toast) => toast.id !== id));
      }, 7000);
    };
    window.addEventListener(STORAGE_ERROR_EVENT, handleStorageError as EventListener);
    return () => window.removeEventListener(STORAGE_ERROR_EVENT, handleStorageError as EventListener);
  }, []);

  const pushToast = (
    message: string,
    type: ToastItem['type'] = 'info',
    ttlMs = 6000
  ) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, type }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((toast) => toast.id !== id));
    }, ttlMs);
  };

  useEffect(()=>{
    const notify=(event:Event)=>pushToast((event as CustomEvent<string>).detail);
    window.addEventListener('yar-update-message',notify);
    return ()=>window.removeEventListener('yar-update-message',notify);
  },[]);

  const [activeView, setActiveView] = useState<ViewId>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'leitner') return 'mistakes';
      if (tab === 'daily') return 'plan';
      if (tab === 'weekly') return 'stats';
      const validTabs: ViewId[] = [
        'home',
        'timer',
        'companions',
        'exams',
        'mistakes',
        'sim',
        'plan',
        'stats',
        'monthly',
        'ai',
        'couple',
        'settings',
        'diag',
      ];
      if (tab && validTabs.includes(tab as ViewId)) {
        return tab as ViewId;
      }
    }
    return 'home';
  });

  // Keep URL query parameter synchronized with active view (supports PWA shortcuts and browser history)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (activeView === 'home') {
      url.searchParams.delete('tab');
    } else {
      url.searchParams.set('tab', activeView);
    }
    window.history.replaceState({}, '', url.toString());

    const handlePopState = () => {
      const p = new URLSearchParams(window.location.search);
      const currentTab = p.get('tab') as ViewId;
      if (currentTab) setActiveView(currentTab);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [activeView]);

  // Study Timer Core State (Resilient to tab switch, page reload, and lock screen)
  const [activeSubject, setActiveSubject] = useState<string>('bio');
  const [timerTask,setTimerTask]=useState('');
  const [timerPlanContext,setTimerPlanContext]=useState<TimerPlanContext | null>(() => loadTimerState()?.planContext || null);
  useEffect(()=>{
    const clear=()=>{setTimerTask('');setTimerPlanContext(null);};
    window.addEventListener('konkoor_profile_switched',clear);
    return ()=>window.removeEventListener('konkoor_profile_switched',clear);
  },[]);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [isTimerPaused, setIsTimerPaused] = useState<boolean>(false);
  const [timerStartedAt, setTimerStartedAt] = useState<number | null>(null);
  const [accumulatedMs, setAccumulatedMs] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [timerDay, setTimerDay] = useState<string>(() => studyDayKey());
  // Rest tracking starts only after real study (a saved/edited session or a
  // paused timer), so a brand-new account never sees a fake rest countdown.
  const [restStartedAt, setRestStartedAt] = useState<number | null>(() => {
    const saved = loadRestState();
    return saved && saved.day === studyDayKey() ? saved.startedAt : null;
  });
  const [restPrompt, setRestPrompt] = useState<{ action: 'start' | 'resume'; startedAt: number } | null>(null);

  const persistRestStart = (startedAt: number, subject = activeSubject) => {
    if (!Number.isFinite(startedAt) || startedAt <= 0) return;
    setRestStartedAt(startedAt);
    saveRestState({ startedAt, day: studyDayKey(), subject });
  };

  const clearRest = () => {
    setRestStartedAt(null);
    saveRestState(null);
  };

  // A running timer that survived a reload/close is only restored automatically
  // for a short gap. Anything longer is an abandoned timer: the user must decide
  // what happens to that wall-clock time instead of silently losing it.
  const STALE_TIMER_PROMPT_MS = 3 * 60 * 60 * 1000;
  const STALE_TIMER_SEVERE_MS = 16 * 60 * 60 * 1000;
  const timerPersistenceSkipRef = useRef(1);
  const timerOwnerRef = useRef(getActiveUserEmail());
  const [timerModeRevision, setTimerModeRevision] = useState(0);
  const [staleTimer, setStaleTimer] = useState<{
    startedAt: number;
    accumulatedMs: number;
    elapsedSecs: number;
    savedElapsedSecs: number;
    subject: string;
    day: string;
    severe: boolean;
  } | null>(null);

  // Global Partner Live State & Realtime
  const [partnerLiveState, setPartnerLiveState] = useState<CoupleMemberState>(() => getStoredPartnerState());
  const [partnerClockNow, setPartnerClockNow] = useState(() => Date.now());

  // Mood check-in prompts (morning/noon/night, emoji-only)
  const [moodPrompt, setMoodPrompt] = useState<{ day: string; slot: MoodSlot } | null>(null);
  const [moodRevision, setMoodRevision] = useState(0);

  // Modals state
  const [cmdOpen, setCmdOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup' | 'reset' | 'update_password'>('signin');
  const [authInitialError, setAuthInitialError] = useState('');
  const [timeWheelOpen, setTimeWheelOpen] = useState(false);
  const [timeWheelCurrent, setTimeWheelCurrent] = useState('05:00');
  const [timeWheelDay, setTimeWheelDay] = useState(studyDayKey);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [datePickerTarget, setDatePickerTarget] = useState<'exam' | 'session'>('exam');
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [manualSessionOpen, setManualSessionOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<Session | null>(null);
  const [finishSessionOpen, setFinishSessionOpen] = useState(false);
  const [finishWindow, setFinishWindow] = useState<{ start?: number; end: number }>();
  const [activeChapter, setActiveChapter] = useState('');
  const [activeGoftar, setActiveGoftar] = useState('');
  const [activeBook, setActiveBook] = useState('all');
  const persistTimer = (state: StoredTimerState | null) => {
    const owner = timerOwnerRef.current;
    if (getActiveUserEmail() !== owner) return;
    if (saveTimerChange(state && { ...state, book: activeBook, chapter: activeChapter, goftar: activeGoftar }) && owner) {
      // The account-scoped journal retries on focus, reconnect and every pull.
      void pushSettingsToCloud(loadSettings(owner), { updatedAt: loadSettingsUpdatedAt(owner), skipQueue: true });
    }
  };

  // AI Quiz Runner Modal state
  const [quizModalOpen, setQuizModalOpen] = useState(false);
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [quizSubject, setQuizSubject] = useState('bio');
  const [quizTopic, setQuizTopic] = useState('');

  // Handle Supabase password recovery events & URL auth parameters reliably
  useEffect(() => {
    const handlePasswordRecovery = () => {
      setAuthModalMode('update_password');
      setAuthInitialError('');
      setAuthModalOpen(true);
    };

    window.addEventListener('ky_password_recovery_requested', handlePasswordRecovery);

    // Initial check on mount: captures recovery event fired before listener mount or recovery/error tokens in URL
    const authUrlStatus = checkAuthUrl();
    if (authUrlStatus.isRecovery || isPasswordRecoveryRequested()) {
      consumePasswordRecoveryRequested();
      setAuthModalMode('update_password');
      if (authUrlStatus.error) {
        setAuthInitialError(authUrlStatus.error);
      }
      setAuthModalOpen(true);
    } else if (authUrlStatus.error) {
      setAuthModalMode('signin');
      setAuthInitialError(authUrlStatus.error);
      setAuthModalOpen(true);
    }

    return () => {
      window.removeEventListener('ky_password_recovery_requested', handlePasswordRecovery);
    };
  }, []);

  // Sync theme to root html element and body with live System preference listener
  useEffect(() => {
    const applyTheme = () => {
      const isSystemDark =
        typeof window !== 'undefined' &&
        window.matchMedia &&
        window.matchMedia('(prefers-color-scheme: dark)').matches;
      const shouldBeDark =
        settings.theme === 'dark' || (settings.theme === 'system' && isSystemDark);

      if (shouldBeDark) {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark');
        document.documentElement.setAttribute('data-theme', 'dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark');
        document.documentElement.setAttribute('data-theme', 'light');
      }

      applyAccentThemeTokens(settings.accentTheme ?? 'royal-blue', shouldBeDark ? 'dark' : 'light', settings.customAccent);
    };

    applyTheme();

    if (settings.theme === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      const listener = () => applyTheme();
      mediaQuery.addEventListener('change', listener);
      return () => mediaQuery.removeEventListener('change', listener);
    }
  }, [settings.theme, settings.accentTheme, settings.customAccent]);

  // Restore saved timer state on mount
  useEffect(() => {
    const today = studyDayKey();
    const saved = loadTimerState();
    const storedRest = loadRestState();
    const localSessions = loadSessions();
    const latestTodayEnd = localSessions.reduce((latest, session) => {
      if (!session || session.deleted_at) return latest;
      if (normalizeStudyDay(session.day) !== today) return latest;
      const endedAt = Number(session.created_at);
      return Number.isFinite(endedAt) && endedAt > latest ? endedAt : latest;
    }, 0);

    const settleIdleRest = () => {
      const storedToday = storedRest && storedRest.day === today ? storedRest.startedAt : 0;
      const restStart = Math.max(storedToday, latestTodayEnd);
      if (restStart > 0) {
        setRestStartedAt(restStart);
        if (storedToday !== restStart) {
          saveRestState({ startedAt: restStart, day: today });
        }
      } else {
        setRestStartedAt(null);
        if (storedRest) saveRestState(null);
      }
    };

    if (saved) {
      if (saved.session_id && localSessions.some(session => session.id === saved.session_id)) {
        persistTimer(null);
        setTimerPlanContext(null);
        settleIdleRest();
        return;
      }
      setActiveSubject(saved.subject || 'bio');
      restoreTimerMode(saved);
      setActiveBook(saved.book || 'all');
      setActiveChapter(saved.chapter || '');
      setActiveGoftar(saved.goftar || '');
      setTimerTask(saved.planContext?.text || '');
      setTimerPlanContext(saved.planContext || null);
      setAccumulatedMs(saved.accumulated_ms || 0);
      if (saved.day) {
        setTimerDay(saved.day);
      }

      const savedElapsedSecs = Math.floor((saved.accumulated_ms || 0) / 1000);
      if (saved.status === 'running' && saved.started_at) {
        const timeSinceStarted = Math.max(0, Date.now() - saved.started_at);
        const limit = loadSavedTimerMode() === 'stopwatch' ? Infinity : loadSavedTargetMinutes() * 60000;
        const fullElapsedSecs = Math.floor(timerElapsedMs(saved.accumulated_ms, saved.started_at, Date.now(), limit) / 1000);

        if (timeSinceStarted > STALE_TIMER_PROMPT_MS) {
          // Never truncate wall-clock time silently. Park the timer on the
          // persisted amount and ask the user how much of it is real study time.
          setTimerStartedAt(null);
          setIsTimerRunning(false);
          setIsTimerPaused(savedElapsedSecs > 0);
          setElapsedSeconds(savedElapsedSecs);
          setRestStartedAt(null);
          saveRestState(null);
          setStaleTimer({
            startedAt: saved.started_at,
            accumulatedMs: saved.accumulated_ms || 0,
            elapsedSecs: fullElapsedSecs,
            savedElapsedSecs,
            subject: saved.subject || 'bio',
            day: saved.day || studyDayKey(),
            severe: timeSinceStarted > STALE_TIMER_SEVERE_MS,
          });
          // Preserve the original running record if the prompt is interrupted.
        } else {
          setTimerStartedAt(saved.started_at);
          setIsTimerRunning(true);
          setIsTimerPaused(false);
          setElapsedSeconds(fullElapsedSecs);
          setRestStartedAt(null);
          saveRestState(null);
        }
      } else if (saved.status === 'paused') {
        setIsTimerRunning(false);
        setIsTimerPaused(true);
        setElapsedSeconds(savedElapsedSecs);
        const storedToday = storedRest && storedRest.day === today ? storedRest.startedAt : 0;
        const savedPausedAt = Number(saved.paused_at) > 0 ? Number(saved.paused_at) : 0;
        const restStart = savedPausedAt || storedToday || latestTodayEnd || Date.now();
        setRestStartedAt(restStart);
        saveRestState({ startedAt: restStart, day: today, subject: saved.subject || 'bio' });
      } else {
        settleIdleRest();
      }
    } else {
      settleIdleRest();
    }
  }, []);

  // Refs for resilient background & realtime sync
  const isTimerRunningRef = useRef(isTimerRunning);
  const elapsedSecondsRef = useRef(elapsedSeconds);
  const sessionsRef = useRef(sessions);
  const timerStartedAtRef = useRef(timerStartedAt);
  const accumulatedMsRef = useRef(accumulatedMs);

  // Critical fix: heartbeats read these refs — they were NEVER synced to live state,
  // so the partner always received todaySeconds: 0 and a frozen session from launch time.
  useEffect(() => {
    isTimerRunningRef.current = isTimerRunning;
    // Per-second ticks update elapsedSecondsRef directly; this effect only runs
    // when committed timer state changes (restore, pause, reset, finish…).
    elapsedSecondsRef.current = elapsedSeconds;
    sessionsRef.current = sessions;
    timerStartedAtRef.current = timerStartedAt;
    accumulatedMsRef.current = accumulatedMs;
  }, [isTimerRunning, elapsedSeconds, activeSubject, sessions, timerStartedAt, accumulatedMs]);

  // Keep the public live-timer store in sync with committed timer values
  // (restore, pause, reset, finish, stale resolution, cross-tab storage events).
  useEffect(() => {
    setLiveTimerSeconds(elapsedSeconds);
  }, [elapsedSeconds]);

  const requestWakeLock = async () => {
    await requestAppWakeLock();
  };

  const releaseWakeLock = () => {
    releaseAppWakeLock();
  };

  // Initial Cloud Sync — robust against restored auth session arriving after mount.
  // The old version ran once with no account loaded and silently skipped the pull forever.
  const initialSyncRanRef = useRef(false);
  const refreshCounterRef = useRef(0);
  useEffect(() => {
    let cancelled = false;
    let attempts = 0;
    const tryInitialSync = () => {
      if (cancelled || initialSyncRanRef.current) return;
      const email = getActiveUserEmail();
      if (email) {
        initialSyncRanRef.current = true;
        handleRefreshData(email);
        flushOutboxQueue();
      } else if (++attempts <= 5) {
        // Auth session restore can take a moment — retry, then fall back to anonymous flow
        setTimeout(tryInitialSync, 1200);
      }
    };
    tryInitialSync();
    return () => {
      cancelled = true;
    };
  }, []);

  // Nightly automatic backup: one rolling snapshot per study-day (localStorage,
  // 7-day window) + a cloud copy queued through the outbox so it survives
  // daylong outages. Runs on mount and re-checks hourly / on window focus.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let busy = false;
    const tick = async () => {
      if (busy) return;
      busy = true;
      try {
        const owner=getActiveUserEmail();
        const meta = runNightlyAutoBackup(owner);
        if (meta) {
          await createLocalSnapshot('nightly').catch(() => {});
          if(!owner||owner!==getActiveUserEmail())return;
          // Re-build the payload (keys stripped) and ship it via the outbox
          const payload = buildBackupPayload(true, false);
          if (payload) {
            await pushAutoBackupToCloud({
              id: `backup-${meta.day}`,
              data: payload,
              takenAt: meta.takenAt,
              deviceId: payload?.data?.settings?.deviceId,
            });
          }
        }
      } catch (err) {
        console.warn('[AutoBackup] failed:', err);
      } finally {
        busy = false;
      }
    };
    tick();
    const interval = window.setInterval(tick, 60 * 60 * 1000);
    const onFocus = () => tick();
    window.addEventListener('focus', onFocus);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // Partner Live State Sync & Realtime Subscription
  useEffect(() => {
    let isMounted = true;
    const applyRemote = (remote: CoupleMemberState | null) => {
      if (!remote || !isMounted) return;
      setPartnerLiveState((prev) => mergePartnerSnapshot(prev, remote));
    };
    const pollRemote = () => {
      if (!isMounted || (typeof document !== 'undefined' && document.hidden)) return;
      fetchRemotePartnerState().then(applyRemote);
    };

    // 1. Initial remote fetch from Supabase
    pollRemote();

    // 2. Realtime channel subscription (broadcast & postgres changes)
    const unsubscribe = subscribeToPartnerRealtime(applyRemote);

    // 3. Fallback active polling every 10 seconds only when tab is visible
    const pollInterval = setInterval(pollRemote, 10000);

    return () => {
      isMounted = false;
      unsubscribe();
      clearInterval(pollInterval);
    };
  }, []);

  // Local clock: partner live time is derived from the snapshot anchor by
  // wall clock, so new updates reconcile without drift or overshoot. Tick
  // only while the partner is studying/online so an idle partner never makes
  // the whole app re-render every second.
  useEffect(() => {
    if (!partnerLiveState.isStudying && !partnerLiveState.online) return;
    setPartnerClockNow(Date.now());
    const tick = setInterval(
      () => setPartnerClockNow(Date.now()),
      partnerLiveState.isStudying ? 1000 : 5000
    );
    return () => clearInterval(tick);
  }, [partnerLiveState.isStudying, partnerLiveState.online]);

  const partnerLiveNow = derivePartnerLive(partnerLiveState, partnerClockNow);

  // Background, Visibility & Lockscreen lifecycle handlers
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        // Immediate sync on returning from lock screen / background
        if (isTimerRunningRef.current && timerStartedAtRef.current) {
          const now = Date.now();
          const limit = loadSavedTimerMode() === 'stopwatch' ? Infinity : loadSavedTargetMinutes() * 60000;
          const totalMs = Math.max(elapsedSecondsRef.current * 1000, timerElapsedMs(accumulatedMsRef.current, timerStartedAtRef.current, now, limit));
          const nextElapsed = Math.floor(totalMs / 1000);
          elapsedSecondsRef.current = nextElapsed;
          setElapsedSeconds(nextElapsed);
          setLiveTimerSeconds(nextElapsed);
          requestWakeLock();
        }
        broadcastMyState({ online: true });
        fetchRemotePartnerState().then((remote) => {
          if (remote) setPartnerLiveState((prev) => mergePartnerSnapshot(prev, remote));
        });
        flushOutboxQueue();
      } else {
        broadcastMyState({ online: false });
      }
    };

    const handlePageHide = () => {
      broadcastMyState({ online: false });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, []);

  // Listen to profile switch (Amir <-> Armita) to reload user data seamlessly
  useEffect(() => {
    const handleProfileSwitch = () => {
      // A fresh mount restores the new account's timer and settings together;
      // carrying React timer state across namespaces can overwrite its timer.
      window.location.reload();
    };

    window.addEventListener('konkoor_profile_switched', handleProfileSwitch);
    return () => window.removeEventListener('konkoor_profile_switched', handleProfileSwitch);
  }, []);

  // Helper to calculate current user's today study statistics
  const getTodayOwnStats = (elapsed = 0) => studyTotals(sessions, studyDayKey(), timerDay, elapsed);

  // Timer Tick Interval
  useEffect(() => {
    let interval: any = null;
    if (isTimerRunning && timerStartedAt) {
      requestWakeLock();
      interval = setInterval(() => {
        const limit = loadSavedTimerMode() === 'stopwatch' ? Infinity : loadSavedTargetMinutes() * 60000;
        const totalMs = Math.max(elapsedSecondsRef.current * 1000, timerElapsedMs(accumulatedMs, timerStartedAt, Date.now(), limit));
        const nextElapsed = Math.floor(totalMs / 1000);
        // Tick into the lightweight external store only. This deliberately does
        // NOT call setElapsedSeconds: re-rendering the whole app every second made
        // chart data arrays rebuild and Recharts/CSS animations replay ("jumping").
        // Only live-clock consumers subscribe via useLiveTimerSeconds().
        elapsedSecondsRef.current = nextElapsed;
        setLiveTimerSeconds(nextElapsed);
      }, 1000);
    } else {
      releaseWakeLock();
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [isTimerRunning, timerStartedAt, accumulatedMs]);

  // Publish complete segments on restore, subject changes and reconnects,
  // including the pause while the finish dialog is open. The receiver ticks locally.
  const publishTimer = (persistToDb = true) => {
    if (getActiveUserEmail() !== timerOwnerRef.current || staleTimer) return;
    const running = isTimerRunning && !!timerStartedAt;
    const limit = loadSavedTimerMode() === 'stopwatch' ? Infinity : loadSavedTargetMinutes() * 60000;
    const elapsed = running
      ? Math.floor(timerElapsedMs(accumulatedMs, timerStartedAt!, Date.now(), limit) / 1000)
      : isTimerPaused ? Math.floor(accumulatedMs / 1000) : 0;
    const {totalSecs, totalTests} = studyTotals(sessionsRef.current, studyDayKey(), timerDay, elapsed);
    void broadcastMyState({
      isStudying: running, online: !document.hidden,
      subject: activeSubject, subjectName: getSubject(activeSubject).name,
      // The database stores accumulated time in whole seconds. Move the
      // fraction into the segment start to keep resumed clocks in phase.
      timerStartedAt: running ? timerStartedAt! - (accumulatedMs % 1000) : null,
      accumulatedSeconds: running || isTimerPaused ? Math.floor(accumulatedMs / 1000) : 0,
      sessionElapsedSeconds: elapsed, todaySeconds: totalSecs, todayTests: totalTests,
    }, {persistToDb});
  };

  useEffect(() => {
    if (isTimerRunning || isTimerPaused) publishTimer();
    const onReconnect = () => publishTimer();
    window.addEventListener('online', onReconnect);
    const interval = isTimerRunning ? window.setInterval(() => publishTimer(false), 3500) : null;
    return () => {
      if (interval) window.clearInterval(interval);
      window.removeEventListener('online', onReconnect);
    };
  }, [isTimerRunning, isTimerPaused, timerStartedAt, accumulatedMs, timerDay, activeSubject, staleTimer]);

  // Persist timer state to storage whenever it changes
  useEffect(() => {
    if (getActiveUserEmail() !== timerOwnerRef.current) return;
    // The first run happens with the pre-restore idle values; writing them would
    // erase the saved timer before the restore effect's state lands.
    if (timerPersistenceSkipRef.current > 0) {
      timerPersistenceSkipRef.current -= 1;
      return;
    }
    if(staleTimer) return;
    const currentStatus = isTimerRunning ? 'running' : isTimerPaused ? 'paused' : 'idle';
    // Only an explicit finish/reset may clear a timer. Mount and sign-in
    // can render idle while a saved or remote timer is being restored.
    if (currentStatus !== 'idle' && loadTimerState()) {
      persistTimer({
        subject: activeSubject,
        status: currentStatus,
        started_at: timerStartedAt,
        accumulated_ms: accumulatedMs,
        day: timerDay || studyDayKey(),
        paused_at: currentStatus === 'paused' ? (restStartedAt ?? Date.now()) : null,
        planContext: timerPlanContext,
      });
    }
  }, [isTimerRunning, isTimerPaused, timerStartedAt, accumulatedMs, activeSubject, timerDay, restStartedAt, timerPlanContext, activeBook, activeChapter, activeGoftar]);

  useEffect(() => {
    const receive = (event: Event) => {
      if (getActiveUserEmail() !== timerOwnerRef.current) {
        window.location.reload();
        return;
      }
      if (event.type === 'storage' && (event as StorageEvent).key !== getUserScopedKey(STORAGE_KEYS.TIMER_STATE)) return;
      const saved = loadTimerState();
      restoreTimerMode(saved);
      setTimerModeRevision(n => n + 1);
      setRestPrompt(null);
      setTimerTask(saved?.planContext?.text || '');
      setActiveBook(saved?.book || 'all');
      setActiveChapter(saved?.chapter || '');
      setActiveGoftar(saved?.goftar || '');
      timerPersistenceSkipRef.current = 1;
      setStaleTimer(null);
      setFinishSessionOpen(false);
      setIsTimerRunning(saved?.status === 'running');
      setIsTimerPaused(saved?.status === 'paused');
      setTimerStartedAt(saved?.started_at || null);
      setAccumulatedMs(saved?.accumulated_ms || 0);
      setTimerPlanContext(saved?.planContext || null);
      if (saved) {
        setActiveSubject(saved.subject);
        setTimerDay(saved.day);
      }
      const now = Date.now();
      const seconds = saved ? Math.floor(timerElapsedMs(saved.accumulated_ms, saved.started_at || now, now,
        loadSavedTimerMode() === 'stopwatch' ? Infinity : loadSavedTargetMinutes() * 60000) / 1000) : 0;
      setElapsedSeconds(seconds);
      setLiveTimerSeconds(seconds);
      if (saved?.started_at && now - saved.started_at > STALE_TIMER_PROMPT_MS) {
        const savedElapsedSecs = Math.floor(saved.accumulated_ms / 1000);
        setIsTimerRunning(false);
        setIsTimerPaused(savedElapsedSecs > 0);
        setTimerStartedAt(null);
        setElapsedSeconds(savedElapsedSecs);
        setStaleTimer({ startedAt: saved.started_at, accumulatedMs: saved.accumulated_ms,
          elapsedSecs: seconds, savedElapsedSecs, subject: saved.subject, day: saved.day,
          severe: now - saved.started_at > STALE_TIMER_SEVERE_MS });
      }
      const refreshed = loadSessions();
      sessionsRef.current = refreshed;
      setSessions(refreshed);
      const today = studyDayKey();
      if (saved?.status === 'running') {
        setRestStartedAt(null);
        saveRestState(null);
      } else if (saved?.status === 'paused') {
        const restAt = Number(saved.paused_at) > 0 ? Number(saved.paused_at) : Date.now();
        setRestStartedAt(restAt);
        saveRestState({ startedAt: restAt, day: today, subject: saved.subject || 'bio' });
      } else {
        const stored = loadRestState();
        const storedToday = stored && stored.day === today ? stored.startedAt : 0;
        const latestEnd = refreshed.reduce((latest, session) => {
          if (!session || session.deleted_at || normalizeStudyDay(session.day) !== today) return latest;
          const endedAt = Number(session.created_at);
          return Number.isFinite(endedAt) && endedAt > latest ? endedAt : latest;
        }, 0);
        const restAt = Math.max(storedToday, latestEnd);
        setRestStartedAt(restAt > 0 ? restAt : null);
        if (restAt > 0) saveRestState({ startedAt: restAt, day: today });
        else if (stored) saveRestState(null);
      }
    };
    window.addEventListener('storage', receive);
    window.addEventListener('yar-timer-received', receive);
    return () => {
      window.removeEventListener('storage', receive);
      window.removeEventListener('yar-timer-received', receive);
    };
  }, []);

  // Timer control handlers with immediate Supabase broadcast & DB milestone persistence
  const timerAccountReady = () => {
    const email = getActiveUserEmail();
    if (email === timerOwnerRef.current) return true;
    if (email) window.location.reload();
    else {
      setAuthModalMode('signin');
      setAuthInitialError('برای ادامهٔ پارت، دوباره وارد همان حساب شو.');
      setAuthModalOpen(true);
    }
    return false;
  };

  const startTimerNow = () => {
    if (!timerAccountReady()) return;
    if (isTimerRunning) return; // already running — don't restart clock
    if (timerPlanContext?.itemId && timerPlanContext.planDay) {
      markPlanItemStarted(timerPlanContext.planDay, timerPlanContext.itemId);
    }
    clearRest();
    const now = Date.now();
    const day = studyDayKey();
    setTimerDay(day);
    setTimerStartedAt(now);
    setIsTimerRunning(true);
    setIsTimerPaused(false);
    persistTimer({
      subject: activeSubject,
      status: 'running',
      started_at: now,
      accumulated_ms: accumulatedMs,
      day,
      planContext: timerPlanContext,
    });

  };

  const handleStartTimer = () => {
    if (isTimerRunning) return;
    if (restStartedAt && shouldAskRestReason(restStartedAt)) {
      setRestPrompt({ action: 'start', startedAt: restStartedAt });
      return;
    }
    startTimerNow();
  };

  const handlePauseTimer = () => {
    if (!timerStartedAt || !timerAccountReady()) return;
    const now = Date.now();
    const limit = loadSavedTimerMode()==='stopwatch' ? Infinity : loadSavedTargetMinutes()*60000;
    const newAccum = Math.max(elapsedSecondsRef.current * 1000, timerElapsedMs(accumulatedMs, timerStartedAt, now, limit));
    const newElapsed = Math.floor(newAccum / 1000);
    setAccumulatedMs(newAccum);
    setTimerStartedAt(null);
    setIsTimerRunning(false);
    setIsTimerPaused(true);
    setElapsedSeconds(newElapsed);
    persistTimer({
      subject: activeSubject,
      status: 'paused',
      started_at: null,
      accumulated_ms: newAccum,
      day: timerDay || studyDayKey(),
      paused_at: now,
      planContext: timerPlanContext,
    });
    persistRestStart(now, activeSubject);

  };

  const resumeTimerNow = () => {
    if (!timerAccountReady()) return;
    if (isTimerRunning) return; // guard against double-tap resuming twice
    clearRest();
    const now = Date.now();
    setTimerStartedAt(now);
    setIsTimerRunning(true);
    setIsTimerPaused(false);
    persistTimer({
      subject: activeSubject,
      status: 'running',
      started_at: now,
      accumulated_ms: accumulatedMs,
      day: timerDay || studyDayKey(),
      planContext: timerPlanContext,
    });

  };

  const handleResumeTimer = () => {
    if (isTimerRunning) return;
    if (restStartedAt && shouldAskRestReason(restStartedAt)) {
      setRestPrompt({ action: 'resume', startedAt: restStartedAt });
      return;
    }
    resumeTimerNow();
  };

  const handleRestPromptClose = () => setRestPrompt(null);

  const handleRestReasonSelected = (reason: string) => {
    void reason;
    const prompt = restPrompt;
    if (!prompt) return;
    clearRest();
    setRestPrompt(null);
    if (prompt.action === 'resume') resumeTimerNow();
    else startTimerNow();
  };

  const handleRestSkip = () => {
    const prompt = restPrompt;
    if (!prompt) return;
    clearRest();
    setRestPrompt(null);
    if (prompt.action === 'resume') resumeTimerNow();
    else startTimerNow();
  };

  const handleTargetReached = () => {
    handlePauseTimer();
    playSound('finish', settings.soundEnabled);
    if (settings.vibrationEnabled) triggerHaptic([120, 60, 120]);
    pushToast('زمان مطالعه به پایان رسید. جلسه را ثبت کن یا استراحت کن.', 'info');
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      navigator.serviceWorker
        ?.getRegistration()
        .then((reg) => reg?.showNotification('زمان مطالعه به پایان رسید'))
        .catch(() => pushToast('اعلان دستگاه ارسال نشد.', 'info'));
    }
  };

  const handleResetTimer = (skipStaleBroadcast = false) => {
    if (!timerAccountReady()) return;
    setTimerTask('');
    setTimerPlanContext(null);
    const hadStudyTime = isTimerRunning || isTimerPaused || elapsedSeconds > 0;
    setIsTimerRunning(false);
    setIsTimerPaused(false);
    setTimerStartedAt(null);
    setAccumulatedMs(0);
    setElapsedSeconds(0);
    setTimerDay(studyDayKey());
    persistTimer(null);
    if (!skipStaleBroadcast && hadStudyTime) {
      persistRestStart(Date.now(), activeSubject);
    }
    // Save/finish flows broadcast the *correct* totals themselves; here only the plain reset broadcasts
    if (!skipStaleBroadcast) {
      const stats = getTodayOwnStats();
      broadcastMyState(
        {
          isStudying: false,
          subject: activeSubject,
          subjectName: getSubject(activeSubject).name,
          timerStartedAt: null,
          accumulatedSeconds: 0,
          sessionElapsedSeconds: 0,
          todaySeconds: stats.totalSecs,
          todayTests: stats.totalTests,
        },
        { persistToDb: true }
      );
    }
  };

  const [selectedMinutes,setSelectedMinutes]=useState('');
  const handleStaleTimerChoice = (mode: 'record' | 'continue' | 'keep') => {
    if (!timerAccountReady()) return;
    const info = staleTimer;
    if (!info) return;
    const seconds=selectedMinutes ? Math.round(Number(selectedMinutes)*60) : info.elapsedSecs;
    if(mode==='record' && (!Number.isFinite(seconds)||seconds<=0||seconds>info.elapsedSecs)) {
      pushToast('مدت را بین صفر و کل زمان تایمر وارد کن.', 'info');return;
    }
    if(mode!=='record') setStaleTimer(null);

    if (mode === 'continue') {
      clearRest();
      setActiveSubject(info.subject);
      setTimerDay(info.day);
      setAccumulatedMs(info.accumulatedMs);
      setTimerStartedAt(info.startedAt);
      setIsTimerRunning(true);
      setIsTimerPaused(false);
      setElapsedSeconds(info.elapsedSecs);
      persistTimer({
        subject: info.subject,
        status: 'running',
        started_at: info.startedAt,
        accumulated_ms: info.accumulatedMs,
        day: info.day,
        planContext: timerPlanContext,
      });
      pushToast('شمارش تایمر از همان زمان قبلی ادامه پیدا کرد.', 'info');
      return;
    }

    if (mode === 'record') {
      const now = Date.now();
      const session: Session = {
        id: loadTimerState()?.session_id || uid(),
        created_at: now,
        updated_at: now,
        deleted_at: null,
        device_id: 'client',
        subject: info.subject,
        seconds,
        correct: 0,
        wrong: 0,
        blank: 0,
        note: 'ثبت خودکار زمان تایمر رهاشده',
        day: normalizeStudyDay(info.day) || studyDayKey(),
        type: SESSION_TYPES[0],
      };
      if (handleAddSession(session) === false) return;
      setStaleTimer(null);
      handleResetTimer(true);
      pushToast(
        `زمان انتخابی (${fmtClock(seconds)}) ثبت شد.`,
        'success'
      );
      return;
    }

    // keep: retain only the time that was already persisted before the reload.
    if (info.savedElapsedSecs <= 0) {
      handleResetTimer(true);
      pushToast('تایمر رهاشده پاک شد؛ زمانی برای ثبت وجود نداشت.', 'info');
    } else {
      const pausedAt = Date.now();
      setElapsedSeconds(info.savedElapsedSecs);
      setAccumulatedMs(info.savedElapsedSecs * 1000);
      setIsTimerPaused(true);
      setIsTimerRunning(false);
      setTimerStartedAt(null);
      persistTimer({
        subject: info.subject,
        status: 'paused',
        started_at: null,
        accumulated_ms: info.savedElapsedSecs * 1000,
        day: info.day,
        paused_at: pausedAt,
        planContext: timerPlanContext,
      });
      persistRestStart(pausedAt, info.subject);
      pushToast(
        `فقط ${fmtClock(info.savedElapsedSecs)} که قبلاً ذخیره شده بود نگه داشته شد.`,
        'info'
      );
    }
  };

  const handleFinishTimer = () => {
    if (!timerAccountReady()) return;
    const curNow = Date.now();
    const limit = loadSavedTimerMode() === 'stopwatch' ? Infinity : loadSavedTargetMinutes() * 60000;
    const liveElapsed = isTimerRunning && timerStartedAt
      ? Math.max(elapsedSeconds, getLiveTimerSeconds(), Math.floor(timerElapsedMs(accumulatedMs, timerStartedAt, curNow, limit) / 1000))
      : Math.max(elapsedSeconds, getLiveTimerSeconds());

    // A very short tap must not silently throw the elapsed time away: open the
    // finish form (duration is editable there) so the student can correct it.
    // Only a truly empty timer falls back to manual entry.
    if (liveElapsed <= 0) {
      pushToast(
        'زمانی برای ثبت تایمر وجود ندارد. اگر مطالعه‌ات را ثبت نکرده‌ای، از «ثبت دستی جلسه» استفاده کن.',
        'info'
      );
      setEditingSession(null);
      setManualSessionOpen(true);
      return;
    }
    if (liveElapsed < 5) {
      pushToast(
        'زمان تایمر کمتر از ۵ ثانیه است؛ در فرم پایان جلسه مدت واقعی را اصلاح کن تا ثبت شود.',
        'warning'
      );
    }
    // Use the same persisted pause and realtime notification as the pause button.
    setFinishWindow({ start: loadTimerState()?.first_started_at, end: curNow });
    if (isTimerRunning) handlePauseTimer();
    setFinishSessionOpen(true);
  };

  const handleSaveFinishedSession = async (newSession: Session) => {
    if (!timerAccountReady()) return;
    const updated = [newSession, ...loadSessions().filter(session => session.id !== newSession.id)];
    if (!saveSessions(updated).ok) return;
    sessionsRef.current = updated;
    setSessions(updated);
    pushSessionToCloud(newSession);

    const now = Date.now();

    // Keep the independent study path's saved position up to date (the user can
    // opt out when reviewing so the main position never rewinds).
    if (newSession.pathId && newSession.pathPosition && newSession.updatePathPosition !== false) {
      const applied = applyStudyPathPosition(settings.studyPaths, newSession.pathId, newSession.pathPosition, now);
      if (applied.updated) handleSaveStudyPaths(applied.paths);
    }

    // Review suggestions are derived from completed work; only explicit acceptance adds a part.
    let nextPlans = plans;
    const plansToPush: DailyPlan[] = [];
    let plansChanged = false;

    if (newSession.planItemId && newSession.planOutcome && newSession.planOutcome !== 'keep') {
      const day = normalizeStudyDay(newSession.planDay || newSession.day) || studyDayKey();
      const current = nextPlans.find(p=>!p.deleted_at && p.items.some(i=>i.id===newSession.planItemId));
      const daily = mergePlansForDay(nextPlans, current?.day || day);
      if (daily) {
        let changed = false;
        const items = daily.items.map((it) => {
          if (it.id !== newSession.planItemId || (it.subject && it.subject !== newSession.subject)) return it;
          changed = true;
          let nextItem = withPlanItemStatus(it, newSession.planOutcome as PlanTaskStatus, newSession.day);
          if (newSession.planOutcome === 'partial' || newSession.planAchievedAmount) {
            const achieved = Number(newSession.planAchievedAmount);
            if (Number.isFinite(achieved) && achieved > 0) {
              nextItem = {
                ...nextItem,
                progressAmount: (it.progressAmount || 0) + achieved,
                startedAt: nextItem.startedAt || newSession.created_at,
              };
            } else if (!nextItem.startedAt) {
              nextItem = { ...nextItem, startedAt: newSession.created_at };
            }
          }
          return nextItem;
        });
        if (changed) {
          const res = upsertPlanWithDuplicates(nextPlans, { ...daily, items, updated_at: now }, now);
          nextPlans = res.updated;
          plansToPush.push(...res.toPush);
          plansChanged = true;
        }
      }
    }

    if (plansChanged && savePlans(nextPlans).ok) {
      setPlans(nextPlans);
      plansToPush.forEach((p) => pushPlanToCloud(p));
    }

    const progressEntry = sessionProgress(newSession);
    if (progressEntry && !progressList.some(p => p.id === progressEntry.id)) {
      handleAddProgress(progressEntry);
    }

    setActiveChapter('');
    setActiveGoftar('');
    const restAt = Number(newSession.created_at) > 0 ? Number(newSession.created_at) : Date.now();
    persistRestStart(restAt, newSession.subject || activeSubject);
    // Skip reset's stale broadcast (its totals don't include the just-saved session);
    // a single ordered authoritative broadcast below closes the race that regressed partner totals.
    handleResetTimer(true);
    setFinishSessionOpen(false);
    setActiveView('home');

    // Broadcast new updated today totals after finishing session
    const todayKey = studyDayKey();
    const {totalSecs: newTotalSecs, totalTests: newTotalTests} = studyTotals(updated, todayKey, timerDay, 0);

    await broadcastMyState(
      {
        isStudying: false,
        subject: activeSubject,
        subjectName: getSubject(activeSubject).name,
        timerStartedAt: null,
        accumulatedSeconds: 0,
        sessionElapsedSeconds: 0,
        todaySeconds: newTotalSecs,
        todayTests: newTotalTests,
      },
      { persistToDb: true }
    );
  };

  // Data Actions
  const broadcastSessionChange = (updated: Session[], subject: string) => {
    sessionsRef.current = updated;
    const active = isTimerRunning || isTimerPaused;
    const elapsed = isTimerRunning ? Math.max(elapsedSeconds, getLiveTimerSeconds()) : isTimerPaused ? elapsedSeconds : 0;
    const {totalSecs, totalTests} = studyTotals(updated, studyDayKey(), timerDay, elapsed);
    const currentSubject = active ? activeSubject : subject;
    void broadcastMyState({
      isStudying: isTimerRunning,
      subject: currentSubject,
      subjectName: getSubject(currentSubject).name,
      timerStartedAt: isTimerRunning && timerStartedAt ? timerStartedAt - (accumulatedMs % 1000) : null,
      accumulatedSeconds: active ? Math.floor(accumulatedMs / 1000) : 0,
      sessionElapsedSeconds: elapsed,
      todaySeconds: totalSecs,
      todayTests: totalTests,
    }, {persistToDb: true});
  };

  const handleAddSession = (session: Session) => {
    const exists = sessions.some((s) => s.id === session.id);
    const updated = exists
      ? sessions.map((s) => (s.id === session.id ? session : s))
      : [session, ...sessions];
    if (!saveSessions(updated).ok) return false;
    setSessions(updated);
    pushSessionToCloud(session);
    if (!exists) recordStudyFollowUp(session);
    if (!exists && !isTimerRunning && normalizeStudyDay(session.day) === studyDayKey()) {
      const restAt = Number(session.created_at) > 0 ? Number(session.created_at) : Date.now();
      if (!restStartedAt || restAt >= restStartedAt) {
        persistRestStart(restAt, session.subject || activeSubject);
      }
    }

    broadcastSessionChange(updated, session.subject);
  };

  const handleDeleteSession = (sessionId: string) => {
    const now = Date.now();
    const target = sessions.find((s) => s.id === sessionId);
    if (!target || target.deleted_at) return;
    const deleted: Session = { ...target, deleted_at: now, updated_at: now };
    const updated = sessions.map((s) => (s.id === sessionId ? deleted : s));
    if (!saveSessions(updated).ok) return;
    setSessions(updated);
    pushSessionToCloud(deleted);

    broadcastSessionChange(updated, deleted.subject);
  };

  const handleAddExam = (exam: Exam) => {
    const updated = [exam, ...exams.filter(e=>e.id!==exam.id)];
    if (!saveExams(updated).ok) return false;
    setExams(updated);
    pushExamToCloud(exam);
    return true;
  };

  const handleDeleteExam = (id: string) => {
    const now = Date.now();
    const target = exams.find((e) => e.id === id);
    const updated = exams.map((e) => (e.id === id ? { ...e, deleted_at: now, updated_at: now } : e));
    if (!saveExams(updated).ok) return;
    setExams(updated);
    if (target) {
      pushExamToCloud({ ...target, deleted_at: now, updated_at: now });
    }

  };

  const handleAddMistake = (card: MistakeCard) => {
    const updated = [card, ...mistakes];
    if (!saveMistakes(updated).ok) return false;
    setMistakes(updated);
    pushMistakeToCloud(card);
    return true;
  };

  const handleReviewResult = (cardId: string, remembered: Grade) => {
    const today = studyDayKey();
    const ts=Date.now();
    let updatedCard: MistakeCard | null = null;
    const updated = mistakes.map((card) => {
      if (card.id !== cardId || card.deleted_at || isArchivedCard(card)) return card;
      const {box: nextBox, interval: intervalDays, day: nextReview} = reviewCard(card.box, remembered, today);

      const history = card.history || [];
      updatedCard = {
        ...card,
        box: nextBox,
        next_review: nextReview,
        updated_at: ts,
        history: [
          ...history,
          { ts, right: !!remembered, hard: remembered === 'hard', box: nextBox, interval: intervalDays },
        ],
      };
      return updatedCard;
    });

    if (!updatedCard || !saveMistakes(updated).ok) return false;
    setMistakes(updated);
    pushMistakeToCloud(updatedCard);
    idbPut(IDB_STORES.MISTAKES, updatedCard).catch(() => {});
    return ts;
  };

  const undoReview = (previous:MistakeCard,ts:number) => {
    const current=mistakes.find(c=>c.id===previous.id);
    if(!current||current.deleted_at||current.updated_at!==ts||current.history?.at(-1)?.ts!==ts||current.history.length!==(previous.history?.length||0)+1)return false;
    const restored={...current,box:previous.box,next_review:previous.next_review,history:current.history.slice(0,-1),updated_at:Math.max(Date.now(),ts+1)};
    const updated=mistakes.map(c=>c.id===previous.id?restored:c);
    if(!saveMistakes(updated).ok)return false;
    setMistakes(updated);
    pushMistakeToCloud(restored);
    idbPut(IDB_STORES.MISTAKES,restored).catch(()=>{});
    return true;
  };

  const handleRestoreArchivedMistake = (cardId: string) => {
    const today = studyDayKey();
    const now = Date.now();
    let restoredCard: MistakeCard | null = null;
    const updated = mistakes.map((card) => {
      if (card.id !== cardId || card.deleted_at || !isArchivedCard(card)) return card;
      restoredCard = { ...card, box: 1, next_review: today, updated_at: now };
      return restoredCard;
    });
    if (!restoredCard) return;
    if (!saveMistakes(updated).ok) return;
    setMistakes(updated);
    pushMistakeToCloud(restoredCard);
    idbPut(IDB_STORES.MISTAKES, restoredCard).catch(() => {});
  };

  const handleDeleteMistake = (cardId: string) => {
    const now = Date.now();
    const target = mistakes.find((m) => m.id === cardId);
    const updated = mistakes.map((m) =>
      m.id === cardId ? { ...m, deleted_at: now, updated_at: now } : m
    );
    if (!saveMistakes(updated).ok) return;
    setMistakes(updated);
    if (target) {
      pushMistakeToCloud({ ...target, deleted_at: now, updated_at: now });
    }

  };

  const handleUpdateMistake = (card: MistakeCard) => {
    const current = mistakes.find(m => m.id === card.id);
    if (!current || current.deleted_at) return false;
    const { question, cause, source, importance, chapter } = card;
    const withTs = { ...current, question, cause, source, importance, chapter, updated_at: Date.now() };
    const updated = mistakes.map((m) => (m.id === card.id ? withTs : m));
    if (!saveMistakes(updated).ok) return false;
    setMistakes(updated);
    pushMistakeToCloud(withTs);
    idbPut(IDB_STORES.MISTAKES, withTs).catch(() => {});
    return true;
  };

  const handleRestoreMistake = (cardId: string) => {
    const { updatedCards, restoredCard } = restoreDeletedMistakeCard(cardId, mistakes);
    if (!saveMistakes(updatedCards).ok) return;
    setMistakes(updatedCards);
    if (restoredCard) {
      pushMistakeToCloud(restoredCard);
      idbPut(IDB_STORES.MISTAKES, restoredCard).catch(() => {});
    }
  };

  const handlePermanentDeleteMistake = (cardId: string) => {
    const updated = mistakes.filter((m) => m.id !== cardId);
    if (!saveMistakes(updated).ok) return;
    setMistakes(updated);
    idbDelete(IDB_STORES.MISTAKES, cardId).catch(() => {});
  };

  const handleSavePlan = (plan: DailyPlan) => {
    // Consolidate legacy duplicate records for the same study day instead of
    // letting another copy shadow the tasks that were just edited. Every unique
    // item is folded into the saved plan; the duplicates are soft-deleted
    // (tombstones are kept so the deletion can sync to other devices).
    const { updated, toPush } = upsertPlanWithDuplicates(plans, plan, Date.now());
    if (!savePlans(updated).ok) return false;
    setPlans(updated);
    toPush.forEach((p) => pushPlanToCloud(p));
    return true;
  };

  const handleSavePlans = (incoming: DailyPlan[]) => {
    if (!incoming.length) return;
    const byId = new Map(plans.map((p) => [p.id, p]));
    incoming.forEach((p) => byId.set(p.id, p));
    const updated = Array.from(byId.values());
    if (!savePlans(updated).ok) return;
    setPlans(updated);
    incoming.forEach((p) => pushPlanToCloud(p));
  };

  // Starting a planned part flips it from unread to partial immediately and
  // remembers when it was started, without touching an already-started item.
  const markPlanItemStarted = (day: string, itemId: string) => {
    const normalizedDay = normalizeStudyDay(day) || day;
    const daily = mergePlansForDay(plans, normalizedDay);
    if (!daily) return;
    let changed = false;
    const items = daily.items.map((it) => {
      if (it.id !== itemId || (it.subject && it.subject !== activeSubject)) return it;
      const next = startPlanItem(it);
      if (next !== it) changed = true;
      return next;
    });
    if (!changed) return;
    handleSavePlan({ ...daily, items, updated_at: Date.now() });
  };

  const handleStartPlanTask = (context: TimerPlanContext) => {
    const subject = context.subject || taskSubject(context.text || '') || activeSubject;
    const busy = isTimerRunning || isTimerPaused || elapsedSeconds > 0;
    if (!busy) {
      setTimerTask(context.text || '');
      setActiveSubject(subject);
      const fields = timerFields(subject, context.text || '', context.pathName);
      setActiveBook(fields.book);
      setActiveChapter(fields.chapter);
      setActiveGoftar(fields.goftar);
      setTimerPlanContext(context);
    } else {
      pushToast('اول پارت فعلی را تمام کن. تایمر همان پارت باز است.');
    }
    setActiveView('timer');
  };

  const handleToggleDayOff = (day: string) => {
    const normalized = normalizeStudyDay(day);
    if (!normalized) return;
    const next = toggleDayOff(settings.daysOff, normalized);
    handleUpdateSettings({ ...settings, daysOff: next });
  };

  const handleToggleSkippedChapter = (chapter: string) => {
    const value = String(chapter || '').trim();
    if (!value) return;
    const current = Array.isArray(settings.skippedChapters) ? settings.skippedChapters : [];
    const exists = current.includes(value);
    const next = exists ? current.filter((item) => item !== value) : [...current, value];
    handleUpdateSettings({ ...settings, skippedChapters: next });
  };

  const handleAddProgress = (entry: ProgressEntry) => {
    const updated = [entry, ...progressList];
    if (!saveProgress(updated).ok) return;
    setProgressList(updated);
    pushProgressToCloud(entry);
  };

  const recordStudyFollowUp = (session: Session) => {
    const entry = sessionProgress(session);
    if (entry && !progressList.some(p => p.id === entry.id)) handleAddProgress(entry);
  };

  const handleDeleteProgress = (id: string) => {
    const now = Date.now();
    const updated = progressList.map((p) => (p.id === id ? { ...p, deleted_at: now, updated_at: now } : p));
    if (!saveProgress(updated).ok) return;
    setProgressList(updated);
    const target = updated.find(p=>p.id===id);
    if(target) pushProgressToCloud(target);
  };

  const handleAddNote = (note: QuickNote) => {
    const updated = [note, ...notes];
    if (!saveNotes(updated).ok) return;
    setNotes(updated);
    pushNoteToCloud(note);
  };

  const handleDeleteNote = (id: string) => {
    const now = Date.now();
    const updated = notes.map((n) => (n.id === id ? { ...n, deleted_at: now, updated_at: now } : n));
    if (!saveNotes(updated).ok) return;
    setNotes(updated);
    const target = updated.find(n=>n.id===id);
    if(target) pushNoteToCloud(target);
  };

  const handleToggleChecklistItem = (key: string) => {
    const updated = { ...checklist, [key]: !checklist[key] };
    if(key.endsWith('|study')){
      const suffix='|'+key.slice(0,-6);
      for(const k of Object.keys(updated)) if(k.startsWith('review|')&&k.endsWith(suffix)) updated[k]=false;
      if(updated[key]) updated[`review|${studyDayKey()}${suffix}`]=true;
    }
    const now = Date.now();
    if (!saveChecklist(updated, undefined, now).ok) return;
    setChecklist(updated);
    pushChecklistToCloud(studyDayKey(), updated, { updatedAt: now });
  };

  const handleUpdateSettings = (newSettings: AppSettings) => {
    const now = Date.now();
    const normalizedSettings: AppSettings = {
      ...newSettings,
      restReasons: sanitizeRestReasons(newSettings.restReasons),
      studyPaths: mergeStudyPaths(loadSettings().studyPaths, newSettings.studyPaths),
    };
    if (!saveSettings(normalizedSettings, undefined, now).ok) return;
    setSettings(normalizedSettings);
    pushSettingsToCloud(normalizedSettings, { updatedAt: now });
  };

  const handleSaveStudyPaths = (paths: StudyPath[]) => {
    const current = loadSettings();
    const updatedAt = loadSettingsUpdatedAt();
    const next = { ...current, studyPaths: mergeStudyPaths(current.studyPaths, paths) };
    if (!saveSettings(next, undefined, updatedAt).ok) return;
    setSettings(next);
    void pushSettingsToCloud(next, { updatedAt });
  };

  useEffect(() => {
    const saved = settings.studyCompanionAchievements?.steadyWeekEarnedOn || null;
    const earnedOn = companionAchievement(sessions,studyDayKey(),saved || undefined).earnedOn;
    const previous=settings.studyCompanionAchievements?.milestones || {};
    const milestones={...previous};
    for(const step of studyMilestones(sessions,studyDayKey(),previous))if(step.earnedOn)milestones[step.id]=step.earnedOn;
    if (saved === earnedOn && JSON.stringify(previous)===JSON.stringify(milestones)) return;
    if (!earnedOn && !Object.keys(milestones).length) return;
    // Persist once in the existing account-scoped settings/backup/cloud path.
    handleUpdateSettings({
      ...settings,
      studyCompanionAchievements: { ...settings.studyCompanionAchievements, steadyWeekEarnedOn: earnedOn || undefined, milestones },
    });
  }, [sessions, settings]);

  const handleWipeCategory = (cat: 'sessions' | 'exams' | 'mistakes' | 'plans') => {
    const now = Date.now();
    if (cat === 'sessions') {
      const updated = sessions.map((s) => ({ ...s, deleted_at: now, updated_at: now }));
      if(!saveSessions(updated).ok) return;
      setSessions(updated);
      updated.forEach((s) => pushSessionToCloud(s));
    } else if (cat === 'exams') {
      const updated = exams.map((e) => ({ ...e, deleted_at: now, updated_at: now }));
      if(!saveExams(updated).ok) return;
      setExams(updated);
      updated.forEach((e) => pushExamToCloud(e));
    } else if (cat === 'mistakes') {
      const updated = mistakes.map((m) => ({ ...m, deleted_at: now, updated_at: now }));
      if(!saveMistakes(updated).ok) return;
      setMistakes(updated);
      updated.forEach((m) => pushMistakeToCloud(m));
    } else if (cat === 'plans') {
      const updated = plans.map((p) => ({ ...p, deleted_at: now, updated_at: now }));
      if(!savePlans(updated).ok) return;
      setPlans(updated);
      updated.forEach((p) => pushPlanToCloud(p));
    }
  };

  const handleRefreshData = (targetEmail?: string) => {
    const email = targetEmail || getActiveUserEmail();
    if (email !== timerOwnerRef.current) {
      window.location.reload();
      return;
    }
    const reqId = ++refreshCounterRef.current;
    setSessions(loadSessions(email));
    setExams(loadExams(email));
    setMistakes(loadMistakes(email));
    void prepareCardImages(email).then(() => {
      if (reqId !== refreshCounterRef.current || email !== getActiveUserEmail()) return;
      const hydrated = new Map(loadMistakes(email).map(card => [card.id, card]));
      setMistakes(prev => prev.map(card => card.image_data?.startsWith('yar-image:')
        ? {...card, image_data: hydrated.get(card.id)?.image_data || card.image_data} : card));
    });
    setPlans(loadPlans(email));
    setNotes(loadNotes(email));
    setProgressList(loadProgress(email));
    setChecklist(loadChecklist(email));
    setSettings(loadSettings(email));

    // Pull and merge records from Supabase for this account with LWW (never overwrite local data)
    if (email) {
      fetchCloudData(email).then((remote) => {
        if (!remote) return;
        // T-07 guard: discard stale response if account switched while request was in-flight
        if (reqId !== refreshCounterRef.current || getActiveUserEmail() !== email) {
          console.info('[Sync] Discarding stale cloud sync response for switched profile:', email);
          return;
        }
        const mergeAndPushBack = <T extends { id: string; created_at: number; updated_at?: number; deleted_at?: number | null }>(
          local: T[],
          remote: T[],
          save: (rows: T[], email?: string) => { ok: boolean },
          apply: (rows: T[]) => void,
          push: (item: T) => Promise<boolean>
        ) => {
          const merged = mergeWithLastWriteWins(local, remote);
          if (save(merged, email).ok) apply(merged);
          // Local-only, locally newer, or locally richer records must still
          // reach the cloud after a pull (guest adoption, restore, failed push).
          selectLocalRecordsToPush(local, remote).forEach((item) => { void push(item); });
        };

        if (remote.sessions !== undefined) {
          mergeAndPushBack(loadSessions(email), remote.sessions || [], saveSessions, setSessions, pushSessionToCloud);
        }
        if (remote.exams !== undefined) {
          mergeAndPushBack(loadExams(email), remote.exams || [], saveExams, setExams, pushExamToCloud);
        }
        if (remote.mistakes !== undefined) {
          mergeAndPushBack(loadMistakes(email), remote.mistakes || [], saveMistakes, setMistakes, pushMistakeToCloud);
        }
        if (remote.plans !== undefined) {
          mergeAndPushBack(loadPlans(email), remote.plans || [], savePlans, setPlans, pushPlanToCloud);
        }
        if (remote.notes !== undefined) {
          mergeAndPushBack(loadNotes(email), remote.notes || [], saveNotes, setNotes, pushNoteToCloud);
        }
        if (remote.progress !== undefined) {
          mergeAndPushBack(loadProgress(email), remote.progress || [], saveProgress, setProgressList, pushProgressToCloud);
        }
        if (remote.checklist !== undefined) {
          const remoteChecklistAt = Number(remote.checklistUpdatedAt) || 0;
          const localChecklistAt = loadChecklistUpdatedAt(email);
          const localChecklist = loadChecklist(email);
          const remoteChecklist = remote.checklist || {};
          if (Object.keys(remoteChecklist).length === 0) {
            // Cloud has no checklist row yet: upload a non-empty local copy.
            if (Object.keys(localChecklist).length > 0) {
              void pushChecklistToCloud(studyDayKey(), localChecklist, {
                updatedAt: localChecklistAt || Date.now(),
              });
            }
          } else if (remoteChecklistAt >= localChecklistAt) {
            const merged = { ...localChecklist, ...remoteChecklist };
            if (saveChecklist(merged, email, remoteChecklistAt).ok) setChecklist(merged);
          } else if (Object.keys(localChecklist).length > 0) {
            void pushChecklistToCloud(studyDayKey(), localChecklist, {
              updatedAt: localChecklistAt || Date.now(),
            });
          }
        }
      });

      // Also pull and merge user settings from cloud (last-write-wins by timestamp)
      fetchCloudSettingsWithMeta().then((cloud) => {
        if (reqId !== refreshCounterRef.current || getActiveUserEmail() !== email) return;
        const cur = loadSettings(email);
        const localAt = loadSettingsUpdatedAt(email);
        if (cloud === undefined) return; // Failed read, not an empty account.
        const timersNeedPush = reconcileTimers(cloud?.timers || [], new Set(loadSessions(email).map(s => s.id)));
        const localMoods = loadMoodRecords();
        if (!cloud) {
          // No cloud row yet: migrate locally saved settings with their real timestamp.
          if (timersNeedPush || localAt > 0 || cur.studyPaths?.length || localMoods.length) void pushSettingsToCloud(cur, { updatedAt: localAt });
          return;
        }
        const moods = mergeMoodRecords(localMoods, cloud.moods);
        if (JSON.stringify(localMoods) !== JSON.stringify(moods)) {
          saveMoodRecords(moods);
          setMoodRevision(value => value + 1);
          setMoodPrompt(p => p && moods.some(m => m.day === p.day && m.slot === p.slot) ? null : p);
        }
        const cloudSettings = cloud.settings;
        // Study paths are stored inside the settings JSON, so merge them
        // per-path instead of letting last-write-wins drop paths created on
        // another device. If the cloud copy was missing any path/position,
        // push the merged list back.
        const mergedPaths = mergeStudyPaths(cur.studyPaths, cloudSettings.studyPaths);
        const cloudPaths = normalizeStudyPaths(cloudSettings.studyPaths);
        const pathsNeedPush = JSON.stringify(mergedPaths) !== JSON.stringify(cloudPaths);
        const merged: AppSettings = localAt > cloud.updatedAt ? { ...cur, studyPaths: mergedPaths } : {
          ...cur,
          ...cloudSettings,
          deviceId: cur.deviceId,
          accentTheme: cloudSettings.accentTheme || cur.accentTheme,
          avatarId: cloudSettings.avatarId || cur.avatarId,
          restReasons: sanitizeRestReasons(cloudSettings.restReasons ?? cur.restReasons),
          studyPaths: mergedPaths,
          ai: {
            ...cur.ai,
            ...cloudSettings.ai,
            geminiKey: cur.ai.geminiKey,
            openrouterKey: cur.ai.openrouterKey,
            groqKey: cur.ai.groqKey,
            customKey: cur.ai.customKey,
          },
        };
        const updatedAt = Math.max(localAt, cloud.updatedAt);
        if (saveSettings(merged, email, updatedAt).ok) setSettings(merged);
        if (timersNeedPush || pathsNeedPush || localAt > cloud.updatedAt || JSON.stringify(moods) !== JSON.stringify(cloud.moods)) {
          void pushSettingsToCloud({ ...merged, moodRecords: moods }, { updatedAt });
        }
      });
    }
  };

  // Keep the device that is currently visible in sync: immediate pull on
  // visibility/focus/online plus a lightweight periodic pull so changes made
  // on another device appear automatically without reloading or re-login.
  const lastCloudPullRef = useRef(0);
  const CLOUD_PULL_INTERVAL_MS = 8_000;
  useEffect(() => {
    const maybePull = (force = false) => {
      const email = getActiveUserEmail();
      if (!email) return;
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible' && !force) return;
      const now = Date.now();
      if (!force && now - lastCloudPullRef.current < CLOUD_PULL_INTERVAL_MS) return;
      lastCloudPullRef.current = now;
      // Retry queued work even when the browser never fired an `online` event
      // (for example a brief server/network failure while navigator stayed online).
      if (loadOutbox(email).length > 0 && (typeof navigator === 'undefined' || navigator.onLine)) {
        void flushOutboxQueue();
      }
      handleRefreshData(email);
    };
    const handleVisible = () => {
      if (document.visibilityState === 'visible') maybePull(true);
    };
    const handleFocus = () => maybePull(true);
    const handleOnline = () => {
      maybePull(true);
      flushOutboxQueue();
    };
    document.addEventListener('visibilitychange', handleVisible);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('pageshow', handleFocus);
    window.addEventListener('online', handleOnline);
    const pollId = window.setInterval(() => {
      if (document.visibilityState === 'visible') maybePull(false);
    }, CLOUD_PULL_INTERVAL_MS);
    return () => {
      window.clearInterval(pollId);
      document.removeEventListener('visibilitychange', handleVisible);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('pageshow', handleFocus);
      window.removeEventListener('online', handleOnline);
    };
  }, []);

  // Launch AI Quiz Runner
  const handleLaunchQuizModal = (questions: QuizQuestion[], subj: string, topic: string) => {
    setQuizQuestions(questions);
    setQuizSubject(subj);
    setQuizTopic(topic);
    setQuizModalOpen(true);
  };

  const handleSaveQuizResult = (session: Session, exam: Exam) => {
    handleAddSession(session);
    handleAddExam(exam);
  };

  // Streak calculation
  const streak = computeStreak(sessions, daysOff);
  const dueMistakesCount = mistakes.filter(
    (m) => !m.deleted_at && !isArchivedCard(m) && normalizeStudyDay(m.next_review) <= studyDayKey()
  ).length;

  const todayPlan = mergePlansForDay(plans, studyDayKey());
  const [sleepDay, setSleepDay] = useState('');
  const lastSleepPrompt = useRef('');
  const entryDay = useRef(todayIso());
  useEffect(() => {
    const entered = () => { if (!document.hidden) entryDay.current = todayIso(); };
    document.addEventListener('visibilitychange', entered);
    window.addEventListener('pageshow', entered);
    return () => { document.removeEventListener('visibilitychange', entered); window.removeEventListener('pageshow', entered); };
  }, []);
  const saveWakeTime = (day: string, wake_time: string) => {
    const now = Date.now();
    const plan = mergePlansForDay(plans, day) || {id:uid(), day, items:[], created_at:now, device_id:'client', deleted_at:null};
    return handleSavePlan({...plan, wake_time, updated_at:now});
  };

  // Mood check-in scheduler: once per morning/noon/night slot, never during
  // active study or while another modal is open. Morning waits for wake time.
  useEffect(() => {
    if (!recoverySettled) return;
    const blocked =
      timeWheelOpen || Boolean(restPrompt) || Boolean(staleTimer) || finishSessionOpen ||
      manualSessionOpen || Boolean(editingSession) || authModalOpen || quizModalOpen ||
      cmdOpen || datePickerOpen || Boolean(lightboxSrc);
    if (blocked || isTimerRunning || moodPrompt || sleepDay) return;
    const check = () => {
      if (typeof document !== 'undefined' && document.hidden) return;
      if (isTimerRunning || moodPrompt) return;
      const day = todayIso();
      if (entryDay.current === day && lastSleepPrompt.current !== day && sleepDue(day)) {
        lastSleepPrompt.current = day;
        markSleepAsked(day);
        setSleepDay(day);
        return;
      }
      const due = getDueMoodSlot(new Date(), todayPlan?.wake_time);
      if (due) setMoodPrompt(due);
    };
    const initial = window.setTimeout(check, 900);
    const interval = window.setInterval(check, 30000);
    const onVisible = () => {
      if (!document.hidden) check();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearTimeout(initial);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [
    recoverySettled, timeWheelOpen, restPrompt, staleTimer, finishSessionOpen,
    manualSessionOpen, editingSession, authModalOpen, quizModalOpen, cmdOpen,
    datePickerOpen, lightboxSrc, isTimerRunning, moodPrompt, sleepDay, todayPlan?.wake_time,
  ]);

  const openMoodCheckIn = () => {
    const now = new Date();
    const due = getDueMoodSlot(now, todayPlan?.wake_time);
    if (due) {
      setMoodPrompt(due);
      return;
    }
    setMoodPrompt({ day: studyDayKey(now), slot: getMoodSlotForDate(now) });
  };

  const handleMoodSelect = (mood: MoodId) => {
    const prompt = moodPrompt;
    if (!prompt) return;
    saveMoodAnswer(prompt.day, prompt.slot, mood);
    if (getActiveUserEmail()) void pushSettingsToCloud(loadSettings(), { updatedAt: loadSettingsUpdatedAt() });
    setMoodPrompt(null);
    setMoodRevision((value) => value + 1);
    pushToast('حال‌وهوات ثبت شد؛ توی پیشنهادهای هوش مصنوعی لحاظش می‌کنم.', 'success');
  };

  const handleMoodDismiss = () => {
    const prompt = moodPrompt;
    if (!prompt) return;
    dismissMoodSlot(prompt.day, prompt.slot);
    if (getActiveUserEmail()) void pushSettingsToCloud(loadSettings(), { updatedAt: loadSettingsUpdatedAt() });
    setMoodPrompt(null);
    setMoodRevision((value) => value + 1);
  };

  const dueTasksCount = todayPlan ? todayPlan.items.filter((it) => planItemStatus(it) !== 'full').length : 0;

  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);

  return (
    <MotionConfig reducedMotion="user">
    <div className="rn-app min-h-screen flex flex-col font-sans transition-colors duration-200 bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((prev) => prev.filter((toast) => toast.id !== id))}
      />
      {/* Top Header */}
      <Header
        onStorage={()=>setStorageHelp(true)}
        settings={settings}
        onSelectTheme={theme => handleUpdateSettings({...settings,theme})}
        streak={streak}
        activeView={activeView}
        onNavigate={setActiveView}
        onToggleTheme={() => {
          const nextTheme =
            settings.theme === 'light'
              ? 'dark'
              : settings.theme === 'dark'
              ? 'system'
              : 'light';
          handleUpdateSettings({
            ...settings,
            theme: nextTheme,
          });
        }}
        onToggleSound={() =>
          handleUpdateSettings({
            ...settings,
            soundEnabled: !settings.soundEnabled,
          })
        }
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenAuth={() => {
          setAuthModalMode('signin');
          setAuthInitialError('');
          setAuthModalOpen(true);
        }}
      />

      {storageHelp&&<StorageHelp key={getActiveUserEmail()} onClose={()=>setStorageHelp(false)} onRefresh={()=>handleRefreshData()} onSignIn={()=>{setStorageHelp(false);setAuthModalMode('signin');setAuthInitialError('');setAuthModalOpen(true)}}/>}


      <div className="rn-frame">
        {/* Main Content Area */}
        <main data-view={activeView} className="rn-main">
          <FocusSounds inRoom={activeView === 'couple'} />
          <PageTransition pageKey={activeView}>
          <Suspense fallback={
            <div className="rn-view-loader min-h-[45vh] flex flex-col items-center justify-center gap-3" role="status" aria-live="polite">
              <span className="rn-loader-mark" aria-hidden="true">
                <span className="rn-loader-cloud" />
              </span>
              <span className="text-xs font-semibold text-[var(--muted)]">در حال آماده‌سازی بخش…</span>
            </div>
          }>
              <TimerTargetWatcher
                running={isTimerRunning}
                startedAt={timerStartedAt}
                baseElapsedSeconds={elapsedSeconds}
                onReach={handleTargetReached}
              />
          {activeView === 'home' && (
            <HomeView
              timerDay={timerDay}
              checklist={checklist} toggle={handleToggleChecklistItem} finish={handleFinishTimer}
              sessions={sessions}
              exams={exams}
              mistakes={mistakes}
              plans={plans}
              settings={settings}
              streak={streak}
              liveTimerSeconds={elapsedSeconds}
              isTimerRunning={isTimerRunning}
              restStartedAt={restStartedAt}
              activeTimerSubject={activeSubject}
              partnerState={partnerLiveNow}
              moodRevision={moodRevision}
              onOpenMood={openMoodCheckIn}
              onNavigate={setActiveView}
              onOpenQuickSessionModal={() => setManualSessionOpen(true)}
              onEditExamDate={() => {
                setDatePickerTarget('exam');
                setDatePickerOpen(true);
              }}
              onSavePlan={handleSavePlan}
            />
          )}

          {activeView === 'timer' && (
            <TimerView
              key={timerModeRevision}
              taskTitle={timerTask}
              planContext={timerPlanContext}
              studyPaths={studyPaths}
              timerDay={timerDay}
              elapsedSeconds={elapsedSeconds}
              isRunning={isTimerRunning}
              isPaused={isTimerPaused}
              activeSubject={activeSubject}
              activeBook={activeBook}
              activeChapter={activeChapter}
              activeGoftar={activeGoftar}
              soundEnabled={settings.soundEnabled}
              vibrationEnabled={settings.vibrationEnabled}
              theme={settings.theme}
              sessions={sessions}
              mistakes={mistakes}
              plans={plans}
              exams={exams}
              settings={settings}
              partnerState={partnerLiveNow}
              onNavigate={setActiveView}
              onSelectSubject={subject=>{if(subject!==activeSubject){setTimerTask('');setTimerPlanContext(null);}setActiveSubject(subject)}}
              onRepeatSession={(subject, context) => {
                setTimerTask('');
                setTimerPlanContext(context);
                setActiveSubject(subject);
              }}
              onSelectBook={setActiveBook}
              onSelectChapter={setActiveChapter}
              onSelectGoftar={setActiveGoftar}
              onStart={handleStartTimer}
              onPause={handlePauseTimer}
              onModeChange={() => { const current = loadTimerState(); if (current) persistTimer(current); }}
              onResume={handleResumeTimer}
              onReset={handleResetTimer}
              onFinish={handleFinishTimer}
              onOpenManualModal={() => { setEditingSession(null); setManualSessionOpen(true); }}
              onEditSession={(session) => { setEditingSession(session); setManualSessionOpen(true); }}
              onDeleteSession={handleDeleteSession}
              onSavePlan={handleSavePlan}
            />
          )}

          {activeView === 'companions' && (
            <CompanionsView
              sessions={sessions}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              onHome={() => setActiveView('home')}
            />
          )}

          {activeView === 'exams' && (
            <ExamsView
              cards={mistakes}
              saveCards={batch=>{
                const updated=[...batch,...mistakes];
                if(!saveMistakes(updated).ok) return false;
                setMistakes(updated);
                batch.forEach(card=>pushMistakeToCloud(card));
                return true;
              }}
              exams={exams}
              onAddExam={handleAddExam}
              onDeleteExam={handleDeleteExam}
              onLaunchQuizModal={handleLaunchQuizModal}
            />
          )}

          {activeView === 'mistakes' && (
            <MistakesView
              mistakes={mistakes}
              checklist={checklist}
              onAddMistake={handleAddMistake}
              onReviewResult={handleReviewResult}
              onUndoReview={undoReview}
              onDeleteMistake={handleDeleteMistake}
              onUpdateMistake={handleUpdateMistake}
              onRestoreMistake={handleRestoreMistake}
              onRestoreArchivedMistake={handleRestoreArchivedMistake}
              onPermanentDeleteMistake={handlePermanentDeleteMistake}
              onToggleChecklistItem={handleToggleChecklistItem}
              onOpenLightbox={setLightboxSrc}
            />
          )}

          {activeView === 'sim' && (
            <SimulatorView
              onSaveExam={(exam, session) => {
                return handleAddExam(exam) && handleAddSession(session) !== false;
              }}
              soundEnabled={settings.soundEnabled}
              vibrationEnabled={settings.vibrationEnabled}
            />
          )}

          {activeView === 'plan' && (
            <PlanView
              key={draftOwner || 'guest'}
              drafts={plannerDrafts}
              reviewFlags={checklist}
              toggleReview={handleToggleChecklistItem}
              onTask={handleStartPlanTask}
              plans={plans}
              progressList={progressList}
              notes={notes}
              sessions={sessions}
              studyPaths={studyPaths}
              daysOff={daysOff}
              skippedChapters={skippedChapters}
              onSavePlan={handleSavePlan}
              onSavePlans={handleSavePlans}
              onSaveStudyPaths={handleSaveStudyPaths}
              onToggleDayOff={handleToggleDayOff}
              onToggleSkippedChapter={handleToggleSkippedChapter}
              onAddProgress={handleAddProgress}
              onDeleteProgress={handleDeleteProgress}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onOpenTimeWheelModal={(cur, day) => {
                setTimeWheelDay(day);
                setTimeWheelCurrent(cur || '05:00');
                setTimeWheelOpen(true);
              }}
              onAiSuggestPlan={() => setActiveView('ai')}
              soundEnabled={settings.soundEnabled}
            />
          )}

          {activeView === 'stats' && (
            <StatsView
              dailyGoalMinutes={settings.dailyGoalMinutes || 360}
              sessions={sessions}
              exams={exams}
              streak={streak}
              daysOff={daysOff}
              onToggleDayOff={handleToggleDayOff}
            />
          )}

          {activeView === 'monthly' && (
            <MonthlyView sessions={sessions} exams={exams} />
          )}

          {activeView === 'couple' && (
            <CoupleView
              publishTimer={publishTimer}
              timerDay={timerDay}
              sessions={sessions}
              liveTimerSeconds={elapsedSeconds}
              settings={settings}
              onUpdateSettings={handleUpdateSettings}
              activeTimerSubject={activeSubject}
              isTimerRunning={isTimerRunning}
              isTimerPaused={isTimerPaused}
              onStartTimer={handleStartTimer}
              onPauseTimer={handlePauseTimer}
              onResumeTimer={handleResumeTimer}
              onFinishTimer={handleFinishTimer}
            />
          )}

          {activeView === 'ai' && (
            <AIView
              timerDetail={[activeChapter,activeGoftar].filter(Boolean).join('، ')}
              timerDay={timerDay}
              sessions={sessions}
              mistakes={mistakes}
              progressList={progressList}
              soundEnabled={settings.soundEnabled}
              settings={settings}
              plans={plans}
              exams={exams}
              liveTimerSeconds={elapsedSeconds}
              isTimerRunning={isTimerRunning}
              activeTimerSubject={activeSubject}
              onSavePlan={handleSavePlan}
              onUpdateSettings={handleUpdateSettings}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              storageHelpOpen={storageHelp}
              onStorage={()=>setStorageHelp(true)}
              settings={settings}
              sessions={sessions}
              exams={exams}
              mistakes={mistakes}
              onUpdateSettings={handleUpdateSettings}
              onDataImported={handleRefreshData}
              onWipeCategory={handleWipeCategory}
              onOpenDatePicker={() => {
                setDatePickerTarget('exam');
                setDatePickerOpen(true);
              }}
            />
          )}

          {activeView === 'diag' && (
            <DiagView
              settings={settings}
              sessions={sessions}
              exams={exams}
              mistakes={mistakes}
              onRefresh={handleRefreshData}
            />
          )}
          </Suspense>
          </PageTransition>
        </main>
      </div>

      {/* Omnipresent Proactive AI Counselor Widget */}
      {settings.ai.proactiveEnabled !== false && activeView !== 'ai' && (
        <ProactiveFloatingWidget
          sessions={sessions}
          mistakes={mistakes}
          settings={settings}
          isTimerRunning={isTimerRunning}
          activeSubject={activeSubject}
          onNavigate={setActiveView}
          onUpdateSettings={handleUpdateSettings}
          activeView={activeView}
        />
      )}

      {/* Mobile Bottom Bar */}
      <BottomNav
        activeView={activeView}
        onNavigate={setActiveView}
        dueMistakesCount={dueMistakesCount}
        dueTasksCount={dueTasksCount}
        isTimerRunning={isTimerRunning}
      />

      {/* Modals */}
      <CommandPalette
        isOpen={cmdOpen}
        onOpen={() => setCmdOpen(true)}
        onClose={() => setCmdOpen(false)}
        onNavigate={(view) => {
          setActiveView(view);
          setCmdOpen(false);
        }}
        onToggleTheme={() => {
          const nextTheme =
            settings.theme === 'light'
              ? 'dark'
              : settings.theme === 'dark'
              ? 'system'
              : 'light';
          handleUpdateSettings({
            ...settings,
            theme: nextTheme,
          });
        }}
        onToggleSound={() =>
          handleUpdateSettings({
            ...settings,
            soundEnabled: !settings.soundEnabled,
          })
        }
        onExport={exportAllDataJson}
        onOpenManualSession={() => {
          setEditingSession(null);
          setManualSessionOpen(true);
        }}
        onOpenAuth={() => setAuthModalOpen(true)}
      />

      {sleepDay && <SleepPrompt day={sleepDay} close={()=>setSleepDay('')} onWake={wake=>saveWakeTime(sleepDay,wake)}/>}
      <TimeWheelModal
        isOpen={timeWheelOpen}
        initialTime={timeWheelCurrent}
        onClose={() => setTimeWheelOpen(false)}
        onSave={(timeStr) => { saveWakeTime(timeWheelDay,timeStr); }}
      />

      <JalaliDatePickerModal
        isOpen={datePickerOpen}
        initialIso={settings.examDate}
        onClose={() => setDatePickerOpen(false)}
        onSelect={(iso) => {
          if (datePickerTarget === 'exam') {
            handleUpdateSettings({
              ...settings,
              examDate: iso,
            });
          }
        }}
        title={datePickerTarget === 'exam' ? 'تعیین تاریخ کنکور سراسری' : 'انتخاب تاریخ'}
      />

      <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />

      {quizModalOpen && <Suspense fallback={<p role="status">در حال آماده‌سازی آزمون…</p>}><AIQuizModal
        isOpen={quizModalOpen}
        onClose={() => setQuizModalOpen(false)}
        questions={quizQuestions}
        subject={quizSubject}
        topicTitle={quizTopic}
        soundEnabled={settings.soundEnabled}
        onSaveResult={handleSaveQuizResult}
      /></Suspense>}

      <StaleTimerModal
        info={staleTimer}
        selectedMinutes={selectedMinutes}
        onSelectedMinutesChange={setSelectedMinutes}
        onChoose={handleStaleTimerChoice}
        onClose={() => handleStaleTimerChoice('keep')}
      />

      <ManualSessionModal
        isOpen={manualSessionOpen}
        onClose={() => {
          setManualSessionOpen(false);
          setEditingSession(null);
        }}
        onSave={(session) => {
          return handleAddSession(session) !== false;
        }}
        defaultSubject={activeSubject}
        editingSession={editingSession}
      />

      <FinishSessionModal
        key={draftOwner || 'guest'}
        finishWindow={finishWindow}
        isOpen={finishSessionOpen}
        onClose={() => setFinishSessionOpen(false)}
        onSave={handleSaveFinishedSession}
        elapsedSeconds={elapsedSeconds}
        initialSubject={activeSubject}
        initialBook={activeBook}
        initialChapter={activeChapter}
        initialGoftar={activeGoftar}
        initialDay={timerDay}
        initialSessionId={loadTimerState()?.session_id}
        studyPaths={studyPaths}
        planContext={timerPlanContext}
      />

      <RestReasonModal
        isOpen={Boolean(restPrompt)}
        options={sanitizeRestReasons(settings.restReasons)}
        restStartedAt={restPrompt?.startedAt ?? restStartedAt}
        onSelect={handleRestReasonSelected}
        onSkip={handleRestSkip}
        onClose={handleRestPromptClose}
      />

      <MoodCheckInModal
        isOpen={Boolean(moodPrompt)}
        slot={moodPrompt?.slot ?? null}
        onSelect={handleMoodSelect}
        onSkip={handleMoodDismiss}
        onClose={handleMoodDismiss}
      />

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authModalMode}
        initialErrorMessage={authInitialError}
        onClose={() => {
          setAuthModalOpen(false);
          setAuthInitialError('');
        }}
        onLoginSuccess={async () => {
          try {
            const client = getSupabaseClient();
            if (client) {
              const { data } = await client.auth.getSession();
              const uid = data?.session?.user?.id;
              if (uid) {
                // Finish migrating/queueing local data before a possible reload;
                // reloading first used to interrupt the initial upload.
                await syncAllLocalDataToCloud(uid);
                await flushOutboxQueue();
              }
            }
          } catch (err) {
            console.warn('[Auth] Post-login sync notice:', err);
          }
          const activeEmail = getActiveUserEmail();
          if (activeEmail !== timerOwnerRef.current) {
            window.location.reload();
            return;
          }
          handleRefreshData(activeEmail);
        }}
      />
    </div>
    </MotionConfig>
  );
}
