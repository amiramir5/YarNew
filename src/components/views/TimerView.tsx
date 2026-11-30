import React, { useState, useEffect } from 'react';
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
  Layers,
  AlertCircle,
  Users,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  SUBJECTS,
  SUBJECT_BOOK_OPTIONS,
  getSubject,
  getTopicsForSubjectAndChapter,
  getChaptersForSubjectAndBook,
} from '../../lib/constants';
import { fmtClock, faNum } from '../../lib/jalali';
import { playSound, triggerHaptic } from '../../lib/audio';
import { Subject3DIcon } from '../common/Subject3DIcon';
import { StudyDistributionPieChart } from '../common/StudyDistributionPieChart';
import { AppSettings, DailyPlan, Exam, MistakeCard, Session, ViewId } from '../../types';
import { CoupleMemberState } from '../../lib/coupleSync';
import { requestAppWakeLock, releaseAppWakeLock } from '../../lib/wakeLock';
import { PoofyMascot } from '../common/PoofyMascot';

interface TimerViewProps {
  elapsedSeconds: number;
  isRunning: boolean;
  isPaused: boolean;
  activeSubject: string;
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
  onSelectBook?: (book: string) => void;
  onSelectChapter?: (chapter: string) => void;
  onSelectGoftar?: (goftar: string) => void;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onReset: () => void;
  onFinish: () => void;
  onOpenManualModal: () => void;
  onSavePlan?: (plan: DailyPlan) => void;
}

export const TimerView: React.FC<TimerViewProps> = ({
  elapsedSeconds,
  isRunning,
  isPaused,
  activeSubject,
  activeBook = 'all',
  activeChapter = '',
  activeGoftar = '',
  soundEnabled,
  vibrationEnabled,
  theme,
  sessions = [],
  partnerState,
  onNavigate,
  onSelectSubject,
  onSelectBook,
  onSelectChapter,
  onSelectGoftar,
  onStart,
  onPause,
  onResume,
  onReset,
  onFinish,
  onOpenManualModal,
}) => {
  const [isZenMode, setIsZenMode] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const isDarkMode =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-color-scheme: dark)').matches) ||
    (typeof document !== 'undefined' && document.documentElement.classList.contains('dark'));

  const [internalBook, setInternalBook] = useState<string>(activeBook);
  const selectedBook = activeBook || internalBook;
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'konkoor' | 'final'>('all');
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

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

  const totalCircleSeconds = 3600;
  const progressFraction = (elapsedSeconds % totalCircleSeconds) / totalCircleSeconds;
  const radius = 92;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - progressFraction);

  return (
    <div
      className={`transition-all duration-200 ${
        isZenMode
          ? isDarkMode
            ? 'fixed inset-0 z-50 bg-[#111214] text-[#F3F4F6] flex flex-col items-center justify-center p-4'
            : 'fixed inset-0 z-50 bg-[#F7F7F5] text-[#141619] flex flex-col items-center justify-center p-4'
          : 'space-y-3 sm:space-y-4 animate-in fade-in duration-150'
      }`}
    >
      {/* Zen Mode Top Bar */}
      {isZenMode && (
        <div className="absolute top-4 inset-x-4 flex items-center justify-between z-20">
          <div className="flex items-center gap-2">
            <Subject3DIcon subject={currentSubj} size="sm" borderless />
            <span className="text-sm font-extrabold">{currentSubj.name}</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleWakeLock}
              className={`h-8 px-2.5 rounded-xl text-xs font-bold border flex items-center gap-1 cursor-pointer ${
                wakeLockActive
                  ? 'bg-amber-500/15 border-amber-500/30 text-amber-600 dark:text-amber-300'
                  : 'bg-white dark:bg-[#191B1F] border-[var(--border-hairline)] text-[#767C86]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>{wakeLockActive ? 'روشن' : 'قفل صفحه'}</span>
            </button>
            <button
              type="button"
              onClick={handleToggleZen}
              className="w-8 h-8 rounded-xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] flex items-center justify-center cursor-pointer"
              title="خروج از تمام‌صفحه"
            >
              <Minimize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Compact Top Bar */}
      {!isZenMode && (
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-base sm:text-lg font-black text-[#141619] dark:text-[#F3F4F6]">
            اتاق تمرکز
          </h1>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleWakeLock}
              className={`h-8 px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                wakeLockActive
                  ? 'bg-amber-500/12 border-amber-500/30 text-amber-700 dark:text-amber-300'
                  : 'bg-white dark:bg-[#191B1F] border-[var(--border-hairline)] text-[#4B515A] dark:text-[#B4BAC4]'
              }`}
              title="روشن نگه‌داشتن صفحه"
            >
              <Sun className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{wakeLockActive ? 'روشن' : 'قفل صفحه'}</span>
            </button>

            <button
              type="button"
              onClick={handleToggleZen}
              className="h-8 px-2.5 rounded-xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] text-[11px] font-bold text-[#141619] dark:text-[#F3F4F6] flex items-center gap-1 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5]" />
              <span>Zen</span>
            </button>

            <button
              type="button"
              onClick={onOpenManualModal}
              className="h-8 px-2.5 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] border border-[var(--border-hairline)] text-[11px] font-bold text-[#141619] dark:text-[#F3F4F6] flex items-center gap-1 cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5]" />
              <span>ثبت دستی</span>
            </button>
          </div>
        </div>
      )}

      {/* Compact Active Subject Pill + Collapsible Picker */}
      {!isZenMode && (
        <div className="editorial-card p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] flex items-center justify-center shrink-0">
                <Subject3DIcon subject={currentSubj} size="xs" />
              </div>
              <div className="min-w-0">
                <span className="text-xs font-extrabold text-[#141619] dark:text-[#F3F4F6] block truncate">
                  {currentSubj.name}
                </span>
                <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] block truncate">
                  {[activeChapter, activeGoftar].filter(Boolean).join(' · ') || currentSubj.categoryLabel || 'انتخاب مبحث'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="h-8 px-2.5 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5] flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>{pickerOpen ? 'بستن' : 'تغییر درس / فصل'}</span>
              {pickerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>

          {pickerOpen && (
            <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2.5 animate-in fade-in duration-150">
              <div className="inline-flex items-center p-1 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] gap-1 text-[10.5px] font-bold">
                {[
                  { id: 'all' as const, label: `همه (${faNum(SUBJECTS.length)})` },
                  { id: 'konkoor' as const, label: 'اختصاصی' },
                  { id: 'final' as const, label: 'عمومی' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                      categoryFilter === tab.id
                        ? 'bg-white dark:bg-[#191B1F] text-[#141619] dark:text-[#F3F4F6] shadow-xs'
                        : 'text-[#767C86]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                {displayedSubjects.map((s) => {
                  const isSelected = activeSubject === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        if (isRunning) return;
                        onSelectSubject(s.id);
                        playSound('click', soundEnabled);
                        triggerHaptic(15, vibrationEnabled);
                      }}
                      disabled={isRunning}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold shrink-0 border cursor-pointer ${
                        isSelected
                          ? 'border-transparent text-white'
                          : 'border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6]'
                      } ${isRunning && !isSelected ? 'opacity-45 cursor-not-allowed' : ''}`}
                      style={{ backgroundColor: isSelected ? s.color : undefined }}
                    >
                      <Subject3DIcon subject={s} size="xs" />
                      <span>{s.name}</span>
                    </button>
                  );
                })}
              </div>

              {bookOptions.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {bookOptions.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        onSelectBook?.(b.id);
                        setInternalBook(b.id);
                        onSelectChapter?.('');
                        onSelectGoftar?.('');
                      }}
                      disabled={isRunning}
                      className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold shrink-0 cursor-pointer ${
                        selectedBook === b.id
                          ? 'bg-[#2557D6] text-white'
                          : 'bg-[#F0EFEA] dark:bg-[#202328] text-[#4B515A] dark:text-[#B4BAC4]'
                      }`}
                    >
                      {b.title}
                    </button>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="flex items-center gap-2 px-2.5 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#202328] border border-[var(--border-hairline)]">
                  <BookOpen className="w-3.5 h-3.5 text-[#2557D6] shrink-0" />
                  <select
                    value={activeChapter}
                    onChange={(e) => {
                      onSelectChapter?.(e.target.value);
                      onSelectGoftar?.('');
                    }}
                    disabled={isRunning}
                    className="w-full bg-transparent text-[#141619] dark:text-[#F3F4F6] font-bold focus:outline-none text-[11px]"
                  >
                    <option value="">— انتخاب فصل —</option>
                    {subjectChapters.map((ch, idx) => (
                      <option key={idx} value={ch}>{ch}</option>
                    ))}
                  </select>
                </div>

                {subjectTopics.length > 0 && (
                  <div className="flex items-center gap-2 px-2.5 h-9 rounded-xl bg-[#F7F7F5] dark:bg-[#202328] border border-[var(--border-hairline)]">
                    <Layers className="w-3.5 h-3.5 text-[#2557D6] shrink-0" />
                    <select
                      value={activeGoftar}
                      onChange={(e) => onSelectGoftar?.(e.target.value)}
                      disabled={isRunning || !activeChapter}
                      className="w-full bg-transparent text-[#141619] dark:text-[#F3F4F6] font-bold focus:outline-none text-[11px]"
                    >
                      <option value="">— انتخاب زیرمبحث —</option>
                      {subjectTopics.map((tp, idx) => (
                        <option key={idx} value={tp}>{tp}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Atmospheric Focus Clock Surface (Matching Reference Screen 2) */}
      <div
        className={`flex flex-col items-center justify-center rounded-2xl relative overflow-hidden ${
          isZenMode
            ? 'w-full max-w-md p-6 bg-gradient-to-b from-[#0B1120] via-[#131C31] to-[#1E1B4B] text-white shadow-2xl border border-white/10'
            : 'p-5 sm:p-8 bg-gradient-to-b from-[#0F172A] via-[#131C31] to-[#1E1B4B] text-white shadow-lg border border-white/10'
        }`}
      >
        <div className="relative w-52 h-52 sm:w-64 sm:h-64 flex items-center justify-center">
          <svg className="w-full h-full -rotate-90" viewBox="0 0 216 216">
            <circle
              cx="108"
              cy="108"
              r={radius}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="7"
            />
            <circle
              cx="108"
              cy="108"
              r={radius}
              fill="none"
              stroke="#60A5FA"
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              style={{
                filter: isRunning ? 'drop-shadow(0 0 10px rgba(96, 165, 250, 0.55))' : undefined,
              }}
              className="transition-all duration-700 ease-out"
            />
          </svg>

          <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-4 select-none">
            <span
              className={`font-black tracking-tight leading-none font-mono tabular-nums ${
                isZenMode ? 'text-4xl sm:text-5xl' : 'text-3xl sm:text-4xl'
              } text-white`}
              dir="ltr"
            >
              {fmtClock(elapsedSeconds)}
            </span>
            <span className="text-[11px] font-medium text-blue-200/80 mt-2">
              {isRunning ? 'زمان مطالعه' : isPaused ? 'متوقف شده' : 'آماده شروع'}
            </span>
          </div>
        </div>

        {/* Circular Reference Controls */}
        <div className="flex items-center justify-center gap-4 mt-5">
          {(isRunning || isPaused || elapsedSeconds > 0) && (
            <button
              type="button"
              onClick={() => {
                if (elapsedSeconds >= 10) setConfirmResetOpen(true);
                else {
                  onReset();
                  playSound('click', soundEnabled);
                  triggerHaptic(20, vibrationEnabled);
                }
              }}
              title="صفر کردن"
              className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 flex items-center justify-center text-white/80 hover:text-rose-300 cursor-pointer transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          {!isRunning ? (
            <button
              type="button"
              onClick={() => {
                if (isPaused) onResume();
                else onStart();
                playSound('start', soundEnabled);
                triggerHaptic(30, vibrationEnabled);
              }}
              className="w-14 h-14 rounded-full bg-white text-[#0F172A] hover:scale-105 active:scale-95 shadow-lg flex items-center justify-center cursor-pointer transition-transform"
              title={isPaused ? 'ادامه مطالعه' : 'شروع پارت'}
            >
              <Play className="w-6 h-6 fill-current ml-0.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onPause();
                playSound('pause', soundEnabled);
                triggerHaptic([20, 40, 20], vibrationEnabled);
              }}
              className="w-14 h-14 rounded-full bg-white text-[#0F172A] hover:scale-105 active:scale-95 shadow-lg flex items-center justify-center cursor-pointer transition-transform"
              title="توقف موقت"
            >
              <Pause className="w-6 h-6 fill-current" />
            </button>
          )}

          {elapsedSeconds >= 5 && (
            <button
              type="button"
              onClick={() => {
                onFinish();
                playSound('finish', soundEnabled);
                triggerHaptic([30, 60, 30], vibrationEnabled);
              }}
              title="پایان و ثبت"
              className="w-10 h-10 rounded-full bg-emerald-500 hover:bg-emerald-400 text-white flex items-center justify-center cursor-pointer transition-colors shadow-md"
            >
              <CheckCircle2 className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Bottom Subject Pill */}
        <div className="mt-5 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 flex items-center gap-2 text-xs text-white/90">
          <span className="w-2 h-2 rounded-full bg-blue-400" />
          <span className="font-bold">{currentSubj.name}</span>
          {activeChapter && <span className="text-white/60 truncate max-w-[140px]">· {activeChapter}</span>}
        </div>

        {isPaused && elapsedSeconds >= 5 && (
          <div className="mt-4 p-2.5 rounded-xl bg-[#2557D6]/8 border border-[#2557D6]/20 flex items-center justify-between gap-2 text-xs max-w-sm w-full">
            <span className="font-bold">
              {faNum(Math.max(1, Math.round(elapsedSeconds / 60)))} دقیقه متوقف است
            </span>
            <button
              type="button"
              onClick={() => {
                onFinish();
                playSound('finish', soundEnabled);
              }}
              className="px-3 py-1 rounded-lg neu-btn-primary text-[11px] font-bold cursor-pointer"
            >
              ثبت مبحث
            </button>
          </div>
        )}

        {confirmResetOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-[2px]">
            <div className="editorial-card p-5 max-w-sm w-full space-y-4 text-xs">
              <div className="flex items-center gap-2 text-amber-600">
                <AlertCircle className="w-5 h-5" />
                <h3 className="font-black text-sm text-[#141619] dark:text-[#F3F4F6]">
                  تعیین وضعیت پارت فعلی
                </h3>
              </div>
              <p className="text-[#4B515A] dark:text-[#B4BAC4] leading-relaxed">
                مدت <b>{faNum(Math.max(1, Math.round(elapsedSeconds / 60)))} دقیقه</b> مطالعه ثبت شده است. مایلید ذخیره شود یا صفر گردد؟
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetOpen(false);
                    onFinish();
                  }}
                  className="flex-1 h-9 rounded-xl neu-btn-primary font-bold cursor-pointer"
                >
                  ثبت مبحث
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmResetOpen(false);
                    onReset();
                  }}
                  className="h-9 px-4 rounded-xl neu-btn-secondary hover:text-rose-600 font-bold cursor-pointer"
                >
                  صفر کردن
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Partner Live Strip (Compact, Below Clock) */}
      {!isZenMode && partnerState && (
        <button
          type="button"
          onClick={() => onNavigate?.('couple')}
          className="w-full editorial-card px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs cursor-pointer"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#0F9D68] shrink-0" />
            <span className="font-bold text-[#141619] dark:text-[#F3F4F6] truncate">
              {partnerState.name || 'پارتنر درسی'}
            </span>
            <span className="text-[11px] text-[#767C86] truncate">
              {partnerState.isStudying ? `· ${partnerState.subjectName}` : '· آماده پارت'}
            </span>
          </div>
          <span className="font-mono font-bold text-[#0F9D68] shrink-0" dir="ltr">
            {faNum(Math.round(partnerState.todaySeconds / 60))} د
          </span>
        </button>
      )}

      {!isZenMode && <StudyDistributionPieChart sessions={sessions} initialRange="today" />}
    </div>
  );
};
