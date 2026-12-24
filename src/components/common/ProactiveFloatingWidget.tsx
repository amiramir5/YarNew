import React, { useState, useMemo, useEffect, useRef } from 'react';
import {getUserScopedKey} from '../../lib/storage';
import {
  X,
  ArrowRight,
  Sparkles,
  BookOpen,
  Layers,
  Volume2,
  VolumeX,
  Settings2,
  Compass,
  CheckCircle2,
  Flame,
  Send,
} from 'lucide-react';
import { Session, AppSettings, MistakeCard, ViewId } from '../../types';
import { studyDayKey, faNum, calcKonkoorPercent, normalizeStudyDay } from '../../lib/jalali';
import { getSubject } from '../../lib/constants';
import { isArchivedCard } from '../../lib/recall';
import { consultPoofyLive } from '../../lib/ai';
import { buildScheduleStudyContext } from '../../lib/studySnapshot';
import { loadMoodRecords } from '../../lib/mood';
import { PoofyMascot, PoofyMood } from './PoofyMascot';
import { useModalA11y } from '../../hooks/useModalA11y';

interface ProactiveFloatingWidgetProps {
  sessions: Session[];
  mistakes: MistakeCard[];
  settings: AppSettings;
  isTimerRunning: boolean;
  activeSubject: string;
  onNavigate: (view: ViewId) => void;
  onUpdateSettings?: (settings: AppSettings) => void;
  /** Current app view — the floating Poofy hides itself on the timer tab (only one Poofy at a time). */
  activeView?: ViewId;
}

export const ProactiveFloatingWidget: React.FC<ProactiveFloatingWidgetProps> = ({
  sessions,
  mistakes,
  settings,
  isTimerRunning,
  activeSubject,
  onNavigate,
  onUpdateSettings,
  activeView,
}) => {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const drawerPanelRef = useModalA11y<HTMLDivElement>(isDrawerOpen, () => setIsDrawerOpen(false));
  const [isHovered, setIsHovered] = useState(false);
  const [milestoneToast, setMilestoneToast] = useState<{
    id: string;
    text: string;
    mood: PoofyMood;
  } | null>(null);

  const today = studyDayKey();
  const todaySessions = useMemo(() => sessions.filter((s) => !s.deleted_at && normalizeStudyDay(s.day) === today), [sessions, today]);
  const todayMinutes = useMemo(
    () => Math.round(todaySessions.reduce((acc, s) => acc + (s.seconds || 0), 0) / 60),
    [todaySessions]
  );

  // Subject breakdown today
  const todaySubjectMinutes = useMemo(() => {
    const map: Record<string, number> = {};
    todaySessions.forEach((s) => {
      map[s.subject] = (map[s.subject] || 0) + Math.round((s.seconds || 0) / 60);
    });
    return map;
  }, [todaySessions]);

  // Due mistakes count
  const dueMistakesCount = useMemo(
    () =>
      mistakes.filter(
        (m) => !m.deleted_at && !isArchivedCard(m) && normalizeStudyDay(m.next_review) <= today
      ).length,
    [mistakes, today]
  );

  // Grade bias calculation (last 20 sessions)
  const gradeStats = useMemo(() => {
    let g12 = 0;
    let base = 0;
    sessions.slice(-20).forEach((s) => {
      const ch = s.chapter || '';
      if (ch.includes('دوازدهم') || s.book?.includes('دوازدهم')) g12 += s.seconds || 0;
      else if (ch.includes('دهم') || ch.includes('یازدهم') || s.book?.includes('دهم') || s.book?.includes('یازدهم')) {
        base += s.seconds || 0;
      }
    });
    return { g12, base };
  }, [sessions]);

  // Mode and position from settings
  const poofyMode = settings.ai.poofyMode || 'dynamic';
  const poofyPosition = settings.ai.poofyPosition || 'left';

  // ── Poofy live brain ────────────────────────────────────────────────────────
  // Poofy's thought is no longer only local "if/else" rules: whenever the user
  // has an AI key, a very short live thought is generated from their real state
  // (Gemini with OpenRouter rotation/failover). Rules stay as offline fallback.
  const [liveThought, setLiveThought] = useState<string | null>(null);
  const [quickAsk, setQuickAsk] = useState('');
  const [quickAnswer, setQuickAnswer] = useState<string | null>(null);
  const [isAskingPoofy, setIsAskingPoofy] = useState(false);

  const latestTodaySession = useMemo(() => {
    if (!todaySessions.length) return null;
    return [...todaySessions].sort((a, b) => (b.updated_at || b.created_at || 0) - (a.updated_at || a.created_at || 0))[0];
  }, [todaySessions]);

  const todayTestStats = useMemo(() => {
    let c = 0, w = 0, b = 0;
    todaySessions.forEach((s) => {
      c += s.correct || 0;
      w += s.wrong || 0;
      b += s.blank || 0;
    });
    const total = c + w + b;
    return { total, percent: total >= 15 ? calcKonkoorPercent(c, w, b) : null };
  }, [todaySessions]);

  const neglectedCoreSubjects = useMemo(() => {
    const active = sessions.filter((s) => !s.deleted_at);
    if (active.length < 4) return [];
    const recentSubjs = new Set(active.slice(-10).map((s) => s.subject));
    return ['bio', 'chem', 'phy', 'math'].filter((id) => !recentSubjs.has(id));
  }, [sessions]);

  // Dynamic intelligent Konkoor-aware thought of Poofy
  const thought = useMemo<{
    key: string;
    text: string;
    detail: string;
    mood: PoofyMood;
    actionLabel?: string;
    actionView?: ViewId;
  }>(() => {
    if (isTimerRunning) {
      const subj = getSubject(activeSubject);
      return {
        key: `timer_${activeSubject}`,
        text: `در حال مطالعه ${subj.name}! حواست به قیدهای دقیق کتاب باشه 🎯`,
        detail: `آفرین قهرمان! داری روی درس ${subj.name} با تمرکز کار می‌کنی. هر زمان پارت تموم شد ثبتش کن تا تو نمودارها لحاظ بشه.`,
        mood: 'focus',
      };
    }

    // 1. Goal reached celebration
    if (todayMinutes >= (settings.dailyGoalMinutes || 600)) {
      return {
        key: 'goal_reached',
        text: `ایول! هدف امروز تیک خورد! فوق‌العاده بودی 🌟`,
        detail: `مجموعاً ${faNum(todayMinutes)} دقیقه مطالعه مفید ثبت کردی و به تارگت روزانه رسیدی. حالا وقت استراحته یا یک مرور فوق سبک!`,
        mood: 'happy',
        actionLabel: 'مشاهده آمار کامل',
        actionView: 'stats',
      };
    }

    // 2. Latest session was pure reading without tests -> suggest educational tests on that exact topic
    if (
      latestTodaySession &&
      latestTodaySession.type === 'آموزش' &&
      (latestTodaySession.correct || 0) + (latestTodaySession.wrong || 0) + (latestTodaySession.blank || 0) === 0 &&
      (latestTodaySession.seconds || 0) >= 2400
    ) {
      const s = getSubject(latestTodaySession.subject);
      const topicHint = latestTodaySession.goftar || latestTodaySession.chapter || s.name;
      return {
        key: `followup_${latestTodaySession.id}`,
        text: `پارت ${s.name} تموم شد؛ وقت ۱۵ تا ۲۰ تست آموزشی روی «${topicHint}» هست 🎯`,
        detail: `مطالعه تشریحی بدون تست تثبیتی سریع فراموش می‌شه. یک پارت کوتاه تست آموزشی بدون استرس زمان روی همین مبحث بزن.`,
        mood: 'curious',
        actionLabel: 'شروع تست آموزشی در تایمر',
        actionView: 'timer',
      };
    }

    // 3. Low test accuracy today -> stop rushing & review mistakes
    if (todayTestStats.percent !== null && todayTestStats.percent < 45) {
      return {
        key: `low_acc_${todayTestStats.total}`,
        text: `دقت تست‌های امروز (${faNum(Math.round(todayTestStats.percent))}٪) پایینه؛ الان وقت تحلیل و رفع اشکاله 🔍`,
        detail: `به جای حل تست بیشتر با درصد پایین، غلط‌ها و نزده‌ها رو دقیق تحلیل کن و نکاتشون رو وارد جعبه لایتنر کن.`,
        mood: 'worried',
        actionLabel: 'ثبت در دفترچه اشتباهات',
        actionView: 'mistakes',
      };
    }

    // 4. Due cards in Leitner
    if (dueMistakesCount >= 3) {
      return {
        key: `leitner_${dueMistakesCount}`,
        text: `${faNum(dueMistakesCount)} تست منتظر مرور لایتنره! نذار فراموش بشن ⚡`,
        detail: `تست‌های اشتباه خورده قبلی موعد امروزشون فرا رسیده. فقط ۱۰ دقیقه وقت بذار و مرورشون کن تا توی حافظه بلندمدت حک بشن.`,
        mood: 'curious',
        actionLabel: 'ورود به لایتنر',
        actionView: 'mistakes',
      };
    }

    // 5. Neglected core Konkoor subjects
    if (neglectedCoreSubjects.length > 0) {
      const firstNeg = getSubject(neglectedCoreSubjects[0]).name;
      return {
        key: `neglected_${neglectedCoreSubjects[0]}`,
        text: `چند پارت اخیر سراغ «${firstNeg}» نرفتی؛ فاصله بیشتر از ۳ روز تراز رو می‌ریزه!`,
        detail: `در ریتم کنکور تجربی، رها کردن حتی یک درس اختصاصی باعث افت تسلط می‌شه. پارت بعدی رو به ${firstNeg} اختصاص بده.`,
        mood: 'worried',
        actionLabel: `شروع ${firstNeg} در تایمر`,
        actionView: 'timer',
      };
    }

    // 6. Single subject skew warning
    const subjKeys = Object.keys(todaySubjectMinutes);
    if (todayMinutes >= 90 && subjKeys.length === 1) {
      const s = getSubject(subjKeys[0]);
      return {
        key: `single_subj_${subjKeys[0]}`,
        text: `امروز تا الان فقط ${s.name} خوندی! برای تنوع ذهن، پارت بعد رو تغییر بده 💡`,
        detail: `بیش از ۹۰ دقیقه متوالی فقط ${s.name} ثبت شده. برای یادگیری پایدار و جلوگیری از فرسودگی، پارت بعدی رو به یک درس دیگه اختصاص بده.`,
        mood: 'worried',
        actionLabel: 'تغییر درس در تایمر',
        actionView: 'timer',
      };
    }

    // 7. Late-night sleep hygiene
    const hour = new Date().getHours();
    if (hour >= 22 && todayMinutes > 0) {
      return {
        key: 'night_wrapup',
        text: `شب شده؛ به جای مبحث سنگین جدید، ۲۰ دقیقه مرور سبک لایتنر انجام بده و بخواب 🌙`,
        detail: `کم‌خوابی شبانه تثبیت حافظه هیپوکامپ و تمرکز فردا رو خراب می‌کنه. با یک مرور آروم روزت رو ببند.`,
        mood: 'idle',
        actionLabel: 'مرور سریع لایتنر',
        actionView: 'mistakes',
      };
    }

    // 8. Grade 12 bias vs Base grades
    if (gradeStats.g12 > 0 && gradeStats.base === 0 && sessions.length >= 6) {
      return {
        key: 'grade_bias',
        text: `پایه‌های دهم و یازدهم فراموش نشه! بخش مهمی از کنکور از پایه‌ست 📚`,
        detail: `بررسی کردم دیدم جلسات اخیر همگی سال دوازدهم بودن. حتماً در برنامه روزانه‌ات یک پارت مرور تستی برای دهم یا یازدهم قرار بده.`,
        mood: 'worried',
        actionLabel: 'برنامه‌ریزی متوازن',
        actionView: 'ai',
      };
    }

    // 9. No study session yet
    if (todayMinutes === 0) {
      return {
        key: 'start_day',
        text: `سلام رفیق! برای اولین پارت مطالعه آماده‌ای؟ بریم شروع کنیم 🚀`,
        detail: `شروع کردن مهم‌ترین قدمه! همین الان یک تایمر سبک راه بنداز و اولین پارت روزت رو ثبت کن.`,
        mood: 'idle',
        actionLabel: 'روشن کردن تایمر',
        actionView: 'timer',
      };
    }

    return {
      key: 'general_progress',
      text: `تا الان ${faNum(todayMinutes)} دقیقه مطالعه ثبت شده؛ پرانرژی ادامه بده! ☕`,
      detail: `روندت رو به پیشرفته! برای تراز عالی آزمون‌های آزمایشی، تعادل تستی، تشریحی نهایی و مرور لایتنر رو حفظ کن.`,
      mood: 'happy',
      actionLabel: 'مشاهده آمار',
      actionView: 'stats',
    };
  }, [
    isTimerRunning,
    activeSubject,
    todaySubjectMinutes,
    todayMinutes,
    gradeStats,
    sessions.length,
    dueMistakesCount,
    settings.dailyGoalMinutes,
    latestTodaySession,
    todayTestStats,
    neglectedCoreSubjects,
  ]);

  const displayedThought = useMemo(() => {
    if (!liveThought) return thought;
    return {
      ...thought,
      text: liveThought,
      detail: 'پوفی همین حالا لاگ‌های واقعی و روند مطالعه‌ات را با هوش مصنوعی بررسی کرده ✨',
    };
  }, [thought, liveThought]);

  // Live AI thought fetch — throttled to once per 10 minutes (session-cached)
  // so quotas stay safe; silently falls back to the rule engine above.
  useEffect(() => {
    if (poofyMode === 'hidden' || isTimerRunning) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

    let cancelled = false;
    const buildContext = () => buildScheduleStudyContext({ sessions, mistakes, settings, moodRecords: loadMoodRecords() });

    const fetchLive = async () => {
      try {
        const cacheKey = 'ky_poofy_live_v1';
        const cached = JSON.parse(sessionStorage.getItem(cacheKey) || 'null') as
          | { t: number; text: string }
          | null;
        if (cached?.text && Date.now() - cached.t < 10 * 60 * 1000) {
          if (!cancelled) setLiveThought(cached.text);
          return;
        }
        const text = await consultPoofyLive(buildContext());
        const clean = (text || '').trim().replace(/^["«»]+|["«»]+$/g, '');
        if (!cancelled && clean) {
          setLiveThought(clean);
          try {
            sessionStorage.setItem(cacheKey, JSON.stringify({ t: Date.now(), text: clean }));
          } catch {}
        }
      } catch {
        // No AI key / offline / quota — the rule-based thought from above stays.
      }
    };

    fetchLive();
    const interval = setInterval(fetchLive, 10 * 60 * 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poofyMode, isTimerRunning, todayMinutes, dueMistakesCount]);
  // ───────────────────────────────────────────────────────────────────────────

  // Gentle milestone celebration (auto-dismissing toast after 5s, NEVER looping on normal ticks)
  useEffect(() => {
    if (poofyMode === 'quiet' || poofyMode === 'hidden' || isTimerRunning) return;

    // Check if daily goal reached milestone should fire once today
    if (todayMinutes >= (settings.dailyGoalMinutes || 600)) {
      try {
        const milestoneKey = getUserScopedKey('ky_milestone_goal');
        if (localStorage.getItem(milestoneKey) !== today) {
          localStorage.setItem(milestoneKey, today);
          setMilestoneToast({
            id: milestoneKey,
            text: 'ایول قهرمان! تارگت مطالعه امروز تکمیل شد 🌟',
            mood: 'happy',
          });
          const timer = setTimeout(() => setMilestoneToast(null), 5000);
          return () => clearTimeout(timer);
        }
      } catch {}
    }
  }, [todayMinutes, settings.dailyGoalMinutes, today, poofyMode, isTimerRunning]);

  const handleUpdateMode = (mode: 'dynamic' | 'quiet' | 'hidden') => {
    if (!onUpdateSettings) return;
    onUpdateSettings({
      ...settings,
      ai: {
        ...settings.ai,
        poofyMode: mode,
      },
    });
  };

  const handleUpdatePosition = (pos: 'left' | 'right') => {
    if (!onUpdateSettings) return;
    onUpdateSettings({
      ...settings,
      ai: {
        ...settings.ai,
        poofyPosition: pos,
      },
    });
  };

  const drag = useRef({x:0,moved:false});
  // If user disabled Poofy, or a view already shows its own Poofy inline
  // (timer tab has Poofy inside the timer circle) — exactly ONE Poofy on screen.
  if (poofyMode === 'hidden' || activeView === 'timer') {
    return null;
  }

  // Positioning classes
  const poofySide: 'left' | 'right' = poofyPosition === 'right' ? 'right' : 'left';
  const positionClass =
    poofySide === 'right' ? 'right-3 lg:right-5' : 'left-3 lg:left-5';

  // Floating Micro-Toast (Gentle auto-toast for milestones or user curiosity)
  const showToast = milestoneToast && !isDrawerOpen;

  return (
    <div
      data-poofy-side={poofySide}
      className={`poofy-dock fixed lg:bottom-5 z-40 flex flex-col ${positionClass} select-none font-sans pointer-events-none`}
    >
      {/* 1. Milestone Gentle Toast (Auto-dismisses in 5s, non-intrusive) */}
      {showToast && (
        <div className="poofy-toast mb-2 max-w-[260px] sm:max-w-xs p-3 rounded-2xl bg-[var(--bg-surface)]/95 backdrop-blur-md text-slate-800 dark:text-slate-100 border border-[var(--border-strong)] shadow-xl shadow-blue-500/10 text-right pointer-events-auto">
          <div className="flex items-center justify-between pb-1 mb-1 border-b border-[var(--border-hairline)] text-[10px] text-slate-400">
            <span className="font-extrabold text-[var(--accent-ink)] flex items-center gap-1">
              <span>پوفی</span>
            </span>
            <button
              type="button"
              onClick={() => setMilestoneToast(null)}
              className="p-0.5 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              title="بستن پیام"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs font-bold leading-relaxed">{milestoneToast.text}</p>
        </div>
      )}

      {/* 2. Interactive Companion Dialogue Card (Opens ONLY when user clicks Poofy) */}
      {isDrawerOpen && (
        <div
          ref={drawerPanelRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="پوفی؛ همراه هوشمند کنکور"
          className="poofy-drawer mb-2 w-76 sm:w-84 max-w-[92vw] max-h-[70dvh] overflow-y-auto overscroll-contain p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-strong)] shadow-xl space-y-3 text-right pointer-events-auto outline-none"
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <PoofyMascot mood={displayedThought.mood} size="sm" />
              <div>
                <h4 className="text-xs font-black text-[var(--ink-primary)] flex items-center gap-1">
                  <span>پوفی - همراه هوشمند کنکور</span>
                </h4>
                <span className="text-[10px] text-[var(--accent-ink)] font-bold">
                  {isTimerRunning ? 'تمرکز عمیق روی مطالعه' : 'تحلیل زنده ریتم درس‌خواندن'}
                </span>
              </div>
            </div>
            <button
              type="button"
              aria-label="بستن گفتگو با پوفی"
              onClick={() => setIsDrawerOpen(false)}
              className="p-1 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="بستن"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Dynamic Insight Bubble */}
          <div className="p-3 rounded-2xl bg-[var(--accent-soft)] border border-[var(--border-strong)]">
            <p className="text-xs font-bold text-[var(--ink-primary)] leading-relaxed">
              {quickAnswer || displayedThought.text}
            </p>
            {!quickAnswer && (
              <p className="text-[11px] text-[var(--ink-secondary)] mt-1 leading-relaxed">
                {displayedThought.detail}
              </p>
            )}
          </div>

          {/* Quick Live Ask to Poofy */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const q = quickAsk.trim();
              if (!q || isAskingPoofy) return;
              setIsAskingPoofy(true);
              try {
                const ctx = `${buildScheduleStudyContext({ sessions, mistakes, settings, moodRecords: loadMoodRecords() })}\nسوال فوری دانش‌آموز: ${q}`;
                const ans = await consultPoofyLive(ctx);
                setQuickAnswer(ans.trim());
                setQuickAsk('');
              } catch {
                setQuickAnswer('برای پاسخ زنده پوفی، مطمئن شو کلید Gemini یا OpenRouter در تنظیمات ثبت شده باشه.');
              } finally {
                setIsAskingPoofy(false);
              }
            }}
            className="flex items-center gap-1.5"
          >
            <input
              type="text"
              value={quickAsk}
              onChange={(e) => setQuickAsk(e.target.value)}
              placeholder="سوال سریع از پوفی بپرس..."
              className="flex-1 px-2.5 py-1.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[11px] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={isAskingPoofy || !quickAsk.trim()}
              className="p-1.5 rounded-xl bg-[var(--accent)] text-[var(--accent-on-solid)] disabled:opacity-45 cursor-pointer"
              title="ارسال به پوفی"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>

          {/* Quick Shortcuts */}
          <div className="grid grid-cols-2 gap-2 text-xs font-bold">
            {thought.actionLabel && thought.actionView ? (
              <button
                onClick={() => {
                  setIsDrawerOpen(false);
                  onNavigate(thought.actionView!);
                }}
                className="col-span-2 p-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] transition-all cursor-pointer flex items-center justify-center gap-1.5 shadow-xs"
              >
                <span>{thought.actionLabel}</span>
                <ArrowRight className="w-3.5 h-3.5 rotate-180" />
              </button>
            ) : null}

            <button
              onClick={() => {
                setIsDrawerOpen(false);
                onNavigate('ai');
              }}
              className="p-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] transition-colors cursor-pointer flex items-center justify-center gap-1.5 text-[11px]"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
              <span>مشاور هوشمند</span>
            </button>

            <button
              onClick={() => {
                setIsDrawerOpen(false);
                onNavigate('timer');
              }}
              className="p-2 rounded-xl bg-[var(--bg-subtle)] hover:bg-[var(--accent-soft)] text-[var(--ink-primary)] transition-colors cursor-pointer flex items-center justify-center gap-1.5 text-[11px]"
            >
              <BookOpen className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
              <span>ورود به تایمر</span>
            </button>
          </div>

          {/* Preferences Row (Position & Mode) */}
          <div className="pt-2 border-t border-[var(--border-hairline)]/80 flex items-center justify-between text-[10px] text-[var(--ink-muted)]">
            {/* Mode switch */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleUpdateMode(poofyMode === 'dynamic' ? 'quiet' : 'dynamic')}
                className={`px-2 py-0.5 rounded-lg border cursor-pointer transition-colors ${
                  poofyMode === 'dynamic'
                    ? 'bg-[var(--accent-soft)] border-[var(--border-strong)] text-[var(--accent-ink)] font-bold'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-muted)]'
                }`}
                title={poofyMode === 'dynamic' ? 'حالت فعال و پویا' : 'حالت آرام و ساکت'}
              >
                {poofyMode === 'dynamic' ? '🌟 پویا و فعال' : '🧘 آرام و بی‌صدا'}
              </button>

              {/* Position toggle */}
              <button
                type="button"
                onClick={() => handleUpdatePosition(poofyPosition === 'left' ? 'right' : 'left')}
                className="px-2 py-0.5 rounded-lg border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 cursor-pointer"
                title="تغییر جهت قرارگیری پوفی"
              >
                {poofyPosition === 'left' ? 'جا: چپ' : 'جا: راست'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* 3. The Mascot Character Anchor (Floating Cloud Mascot) */}
      <div
        className="relative pointer-events-auto flex items-center gap-2"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
      >
        {/* Gentle Status Tag when Timer is Running or Hovered */}
        {isTimerRunning && (
          <div className="animate-in fade-in zoom-in-95 duration-200 px-2.5 py-1 rounded-full bg-emerald-50/90 dark:bg-emerald-950/80 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-[10px] font-black shadow-xs flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>مطالعه {getSubject(activeSubject).name}</span>
          </div>
        )}

        {/* Hover Tooltip (Cute & friendly micro-reaction) */}
        {!isTimerRunning && isHovered && !isDrawerOpen && (
          <div className="animate-in fade-in slide-in-from-bottom-1 duration-150 px-2.5 py-1 rounded-full bg-[var(--bg-surface)]/95 border border-[var(--border-strong)] shadow-md text-[var(--ink-primary)] text-[10px] font-bold">
            <span>{todayMinutes > 0 ? `مطالعه امروز: ${faNum(todayMinutes)} دقیقه ✨` : 'سلام! آماده‌ای؟ 🚀'}</span>
          </div>
        )}

        {/* Mascot Character with Click Trigger */}
        <div className="relative cursor-grab touch-none group"
          onPointerDown={e=>{drag.current={x:e.clientX,moved:false}; (e.target as Element).setPointerCapture(e.pointerId)}}
          onPointerMove={e=>{if(e.buttons && Math.abs(e.clientX-drag.current.x)>10){drag.current.moved=true;e.currentTarget.style.transform=`translateX(${e.clientX-drag.current.x}px)`}}}
          onPointerCancel={e=>{e.currentTarget.style.transform=''}}
          onPointerUp={e=>{e.currentTarget.style.transform='';if(drag.current.moved)handleUpdatePosition(e.clientX>innerWidth/2?'right':'left')}}
          onClickCapture={e=>{if(drag.current.moved){e.stopPropagation();drag.current.moved=false}}}>
          <PoofyMascot
            mood={isTimerRunning ? 'focus' : displayedThought.mood}
            size="md"
            onClick={() => {
              setMilestoneToast(null);
              setIsDrawerOpen(!isDrawerOpen);
            }}
          />

          {/* Due Leitner Badge */}
          {dueMistakesCount > 0 && !isTimerRunning && (
            <span
              className="absolute -top-1 -right-1 px-1.5 py-0.2 rounded-full bg-[var(--accent)] text-[var(--accent-on-solid)] text-[9px] font-black shadow-xs pointer-events-none"
              title={`${dueMistakesCount} تست منتظر مرور`}
            >
              {faNum(dueMistakesCount)}
            </span>
          )}

          {/* Daily Goal Completed Star */}
          {todayMinutes >= (settings.dailyGoalMinutes || 600) && !isTimerRunning && (
            <span className="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-amber-400 text-amber-950 text-[10px] flex items-center justify-center font-black shadow-xs pointer-events-none animate-bounce">
              ★
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
