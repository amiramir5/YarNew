import React, { useState } from 'react';
import {
  CalendarCheck,
  ArrowUpToLine, Copy, ChevronDown,
  Play,
  CalendarDays,
  Plus,
  Clock,
  Sparkles,
  BookOpen,
  StickyNote,
  Camera,
} from 'lucide-react';
import {copySchedule} from '../../lib/rhythm';
import { DailyPlan, ImportedPlanDay, PlanItem, PlanTaskStatus, ProgressEntry, QuickNote, Session } from '../../types';
import {
  calcKonkoorPercent,
  faNum,
  fmtHM,
  fmtPercent,
  formatPersianDate,
  normalizeStudyDay,
  studyDayKey,
} from '../../lib/jalali';
import { SUBJECT_BOOK_OPTIONS, getChaptersForSubjectAndBook, getSubject, KONKOOR_SUBJECTS, FINAL_SUBJECTS } from '../../lib/constants';
import { extractGrade, findChapterIndex, looksLikeChapterPosition } from '../../lib/chapterPosition';
import { uid } from '../../lib/storage';
import { playSound } from '../../lib/audio';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { Subject3DIcon } from '../common/Subject3DIcon';
import { CheckToggle } from '../common/CheckToggle';
import { PersianCalendar } from '../planner/PersianCalendar';
import { PlanImportModal } from '../common/PlanImportModal';
import { VoiceMicButton } from '../common/VoiceMicButton';
import { latestSubjectProgress } from '../../lib/studyWorkflow';
import { groupPlansByDay, mergePlansForDay, summarizePlansForDay } from '../../lib/planMerge';
import { WeeklyPlanSheet } from '../planner/WeeklyPlanSheet';
import { ChapterCoverage } from '../planner/ChapterCoverage';

function defaultBookFor(subject: string): string {
  const options = (SUBJECT_BOOK_OPTIONS[subject] || []).filter((option) => option.id !== 'all');
  return options.find((option) => option.id === 'دوازدهم')?.id || options[0]?.id || 'all';
}

interface PlanViewProps {
  plans: DailyPlan[];
  progressList: ProgressEntry[];
  notes: QuickNote[];
  sessions: Session[];
  daysOff?: string[];
  skippedChapters?: string[];
  onSavePlan: (plan: DailyPlan) => void;
  onTask?: (text:string)=>void;
  onSavePlans?: (plans: DailyPlan[]) => void;
  onToggleDayOff?: (day: string) => void;
  onToggleSkippedChapter?: (chapter: string) => void;
  onAddProgress: (entry: ProgressEntry) => void;
  onDeleteProgress: (id: string) => void;
  onAddNote: (note: QuickNote) => void;
  onDeleteNote: (id: string) => void;
  onOpenTimeWheelModal: (currentTime: string, day: string) => void;
  onAiSuggestPlan: () => void;
  soundEnabled?: boolean;
}

export const PlanView: React.FC<PlanViewProps> = ({
  plans,
  progressList,
  notes,
  sessions,
  daysOff = [],
  skippedChapters = [],
  onSavePlan,
  onSavePlans,
  onTask,
  onToggleDayOff,
  onToggleSkippedChapter,
  onAddProgress,
  onDeleteProgress,
  onAddNote,
  onDeleteNote,
  onOpenTimeWheelModal,
  onAiSuggestPlan,
  soundEnabled = true,
}) => {
  const playTap = () => playSound('tap', soundEnabled);
  const today = studyDayKey();
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [importOpen, setImportOpen] = useState(false);
  const [weekOpen, setWeekOpen] = useState(false);
  const [chapterOpen, setChapterOpen] = useState(false);
  const subjectPreviews = React.useMemo(() => latestSubjectProgress(progressList, sessions, selectedDay), [progressList, sessions, selectedDay]);
  const isSelectedDayOff = daysOff.map((d) => normalizeStudyDay(d)).includes(selectedDay);

  const plansByDay = React.useMemo(() => groupPlansByDay(plans), [plans]);
  const dayStatusMap = React.useMemo(() => {
    const map: Record<string, { total: number; completed: number; activity?: boolean }> = {};
    for (const day of plansByDay.keys()) {
      map[day] = summarizePlansForDay(plansByDay, day);
    }
    for (const list of [sessions, progressList, notes]) {
      for (const item of list) {
        if (item.deleted_at) continue;
        const day = normalizeStudyDay(item.day);
        (map[day] ??= {total: 0, completed: 0}).activity = true;
      }
    }
    return map;
  }, [plansByDay, sessions, progressList, notes]);

  const todayPlan = React.useMemo(
    () =>
      mergePlansForDay(plansByDay, selectedDay) || {
        id: uid(),
        day: selectedDay,
        wake_time: '',
        items: [],
        created_at: Date.now(),
        updated_at: Date.now(),
        device_id: 'client',
        deleted_at: null,
      },
    [plansByDay, selectedDay]
  );

  const [mobileTab, setMobileTab] = useState<'tasks' | 'progress' | 'notes'>('tasks');
  const [newTaskText, setNewTaskText] = useState('');
  const [copyMode,setCopyMode]=useState('next');
  const [toolsOpen,setToolsOpen]=useState(false);
  const preview=toolsOpen?copySchedule(todayPlan,plans,daysOff,copyMode):[];
  const [progSubject, setProgSubject] = useState('bio');
  const [progBook, setProgBook] = useState(() => defaultBookFor('bio'));
  const [progChapter, setProgChapter] = useState('');
  const [progNote, setProgNote] = useState('');
  const progBookOptions = SUBJECT_BOOK_OPTIONS[progSubject] || [{ id: 'all', title: 'همه مباحث' }];
  const progChapterOptions = getChaptersForSubjectAndBook(progSubject, progBook);
  const [newNoteText, setNewNoteText] = useState('');

  const completedCount = todayPlan.items.filter((it) => it.done).length;
  const totalCount = todayPlan.items.length;
  const progressFraction = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  const handleToggleItem = (index: number) => {
    playTap();
    const updatedItems = todayPlan.items.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      const nextStatus: PlanTaskStatus = item.done ? 'unread' : 'full';
      return { ...item, done: nextStatus === 'full', status: nextStatus };
    });
    onSavePlan({ ...todayPlan, items: updatedItems, updated_at: Date.now() });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    playTap();
    const updatedItems: PlanItem[] = [
      ...todayPlan.items,
      { id: uid(), text: newTaskText.trim(), done: false, status: 'unread' },
    ];
    onSavePlan({ ...todayPlan, items: updatedItems, updated_at: Date.now() });
    setNewTaskText('');
  };

  const handleDeleteItem = (index: number) => {
    playTap();
    const updatedItems = todayPlan.items.filter((_, i) => i !== index);
    onSavePlan({ ...todayPlan, items: updatedItems, updated_at: Date.now() });
  };

  const handleImportPlan = (days: ImportedPlanDay[]) => {
    if (!days.length) return;
    const now = Date.now();
    const planMap = new Map<string, DailyPlan>();
    plans
      .filter((p) => !p.deleted_at)
      .forEach((p) => planMap.set(normalizeStudyDay(p.day), p));

    const changed: DailyPlan[] = [];
    for (const incoming of days) {
      const day = normalizeStudyDay(incoming.day);
      if (!day) continue;
      const existing = planMap.get(day);
      if (existing) {
        const seen = new Set(existing.items.map((i) => i.text.trim()));
        const added = incoming.items
          .map((text) => text.trim())
          .filter((text) => text && !seen.has(text))
          .map<PlanItem>((text) => ({ id: uid(), text, done: false }));
        const merged: DailyPlan = {
          ...existing,
          wake_time: incoming.wake_time || existing.wake_time,
          items: [...existing.items, ...added],
          updated_at: now,
        };
        planMap.set(day, merged);
        changed.push(merged);
      } else {
        const created: DailyPlan = {
          id: uid(),
          day,
           wake_time: incoming.wake_time || '',
          items: incoming.items
            .map((text) => text.trim())
            .filter(Boolean)
            .map<PlanItem>((text) => ({ id: uid(), text, done: false })),
          created_at: now,
          updated_at: now,
          device_id: 'client',
          deleted_at: null,
        };
        planMap.set(day, created);
        changed.push(created);
      }
    }

    if (!changed.length) return;
    if (onSavePlans) onSavePlans(changed);
    else changed.forEach((p) => onSavePlan(p));
    setImportOpen(false);
  };

  const handleAddProgressEntry = (e: React.FormEvent) => {
    e.preventDefault();
    playTap();
    const now = Date.now();
    const typedNote = progNote.trim();
    let chapter = progChapter || (looksLikeChapterPosition(typedNote) ? typedNote : '');
    if (chapter && progBook !== 'all' && !extractGrade(chapter)) chapter = `${progBook}: ${chapter}`;
    // Never guess a grade from a bare `ف4` when the user selected «همه مباحث»;
    // that would attach the note to the first matching book and mix grades.
    if (progBook !== 'all' || extractGrade(chapter)) {
      const resolvedIndex = findChapterIndex(progChapterOptions, chapter);
      if (resolvedIndex >= 0) chapter = progChapterOptions[resolvedIndex];
    }
    onAddProgress({
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      day: selectedDay,
      subject: progSubject,
      chapter: chapter || 'مبحث عمومی',
      note: typedNote,
    });
    setProgChapter('');
    setProgNote('');
  };

  const handleAddQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
    playTap();
    const now = Date.now();
    onAddNote({
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      day: selectedDay,
      text: newNoteText.trim(),
      ts: now,
    });
    setNewNoteText('');
  };

  const todaySessions = sessions.filter(
    (s) => !s.deleted_at && normalizeStudyDay(s.day) === selectedDay
  );
  const totalMinutes = Math.round(todaySessions.reduce((sum, s) => sum + s.seconds, 0) / 60);
  const totalCorrect = todaySessions.reduce((sum, s) => sum + s.correct, 0);
  const totalWrong = todaySessions.reduce((sum, s) => sum + s.wrong, 0);
  const totalBlank = todaySessions.reduce((sum, s) => sum + s.blank, 0);
  const totalTests = totalCorrect + totalWrong + totalBlank;
  const masteryPercent = calcKonkoorPercent(totalCorrect, totalWrong, totalBlank);

  const todayProgressList = progressList.filter(
    (p) => !p.deleted_at && normalizeStudyDay(p.day) === selectedDay
  );
  const todayNotesList = notes.filter(
    (n) => !n.deleted_at && normalizeStudyDay(n.day) === selectedDay
  );

  return (
    <div className="plan-view space-y-3 sm:space-y-4 animate-in fade-in duration-150">
      {/* Planner hero */}
      <section className="plan-banner relative overflow-hidden rounded-[22px] border-2 px-3.5 py-3 sm:px-4 sm:py-3.5">
        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <CalendarCheck className="h-5 w-5 shrink-0 text-[var(--plan-ink)]" strokeWidth={2.3} aria-hidden="true" />
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-black leading-6 text-[var(--plan-ink)] sm:text-lg">
                برنامه روزانه
              </h1>
              <p className="mt-0.5 text-[10.5px] font-semibold text-[var(--plan-ink)]/75 sm:text-[11px]">
                {formatPersianDate(selectedDay, 'weekday')}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                playTap();
                setImportOpen(true);
              }}
              className="plan-banner-action"
              title="ثبت برنامه از عکس"
              aria-label="ثبت برنامه از عکس"
            >
              <Camera className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.3} />
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                onOpenTimeWheelModal(todayPlan.wake_time || '05:00', selectedDay);
              }}
              className="plan-banner-action"
              title={todayPlan.wake_time ? `بیدارباش: ${faNum(todayPlan.wake_time)}` : 'ثبت ساعت بیدارباش'}
              aria-label={todayPlan.wake_time ? `تنظیم ساعت بیدارباش، ${faNum(todayPlan.wake_time)}` : 'ثبت ساعت بیدارباش'}
            >
              <Clock className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.3} />
            </button>
            <button
              type="button"
              onClick={() => {
                playTap();
                setWeekOpen((v) => !v);
              }}
              aria-pressed={weekOpen}
              className="plan-banner-action"
              title="برنامهٔ هفتگی"
              aria-label="باز کردن برنامهٔ هفتگی"
            >
              <CalendarDays className="h-[18px] w-[18px] sm:h-5 sm:w-5" strokeWidth={2.3} />
            </button>
          </div>
        </div>
      </section>

      <button
        type="button"
        onClick={() => {
          playTap();
          setChapterOpen((v) => !v);
        }}
        aria-expanded={chapterOpen}
        aria-controls="plan-chapter-coverage"
        className="plan-banner plan-banner-secondary relative w-full overflow-hidden rounded-[22px] border-2 px-3.5 py-3 text-right sm:px-4 sm:py-3.5"
      >
        <div className="relative z-10 flex items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-[15px] font-black leading-6 text-[var(--plan-ink)] sm:text-base">
              نقشه پیشرفت فصل‌ها
            </h2>
            <p className="mt-0.5 text-[10.5px] font-semibold text-[var(--plan-ink)]/75 sm:text-[11px]">
              دهم، یازدهم، دوازدهم
            </p>
          </div>
          <BookOpen className="h-7 w-7 shrink-0 text-[var(--plan-ink)]" strokeWidth={2.3} aria-hidden="true" />
        </div>
      </button>

      {chapterOpen && (
        <div id="plan-chapter-coverage">
          <ChapterCoverage
            entries={progressList}
            sessions={sessions}
            day={selectedDay}
            skippedChapters={skippedChapters}
            onToggleSkippedChapter={onToggleSkippedChapter}
            soundEnabled={soundEnabled}
          />
        </div>
      )}

      {weekOpen && <WeeklyPlanSheet day={selectedDay} plans={plans} sessions={sessions} daysOff={daysOff.map(normalizeStudyDay)} onSave={onSavePlan} soundEnabled={soundEnabled}/>}

      {isSelectedDayOff && (
        <div className="plan-dayoff-note rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
          این روز به‌عنوان تعطیل ثبت شده؛ هدف روزانه و استریک برای این روز نمی‌شکند.
        </div>
      )}

      <div className="plan-calendar-wrap">
        <PersianCalendar
          selectedDate={selectedDay}
          onSelectDate={setSelectedDay}
          dayStatusMap={dayStatusMap}
          daysOff={daysOff.map(normalizeStudyDay)}
          onToggleDayOff={onToggleDayOff}
          soundEnabled={soundEnabled}
        />
      </div>

      {totalCount>completedCount&&<details className="editorial-card plan-transfer" onToggle={e=>setToolsOpen(e.currentTarget.open)}>
        <summary><Copy aria-hidden/><span>اولویت و کپی کارهای ناتمام</span><b>{faNum(totalCount-completedCount)}</b><ChevronDown aria-hidden/></summary>
        {toolsOpen&&<div className="transfer-pages">
          <section>
            <h3>اولویت‌های {formatPersianDate(selectedDay,'short')}</h3>
            <p>با پیکان، کار دلخواهت را به اول فهرست ببر.</p>
            <ol>{todayPlan.items.map((item,i)=>!item.done&&<li key={item.id}>
              <span>{item.text}</span>
              {i===0?<strong>اولویت اول</strong>:<button type="button" aria-label={`انتقال ${item.text} به اول فهرست`} onClick={()=>onSavePlan({...todayPlan,updated_at:Date.now(),items:[item,...todayPlan.items.filter((_,j)=>j!==i)]})}><ArrowUpToLine size={18} aria-hidden/></button>}
            </li>)}</ol>
          </section>
          <section>
            <h3>کپی برای روزهای بعد</h3>
            <p>برنامهٔ اصلی حفظ می‌شود. روزهای تعطیل و کارهای تکراری رد می‌شوند.</p>
            <div role="group" aria-label="شیوهٔ کپی" className="transfer-modes">
              {[['next','روز بعد'],['split','تقسیم در ۳ روز'],['repeat','تکرار در ۳ روز']].map(([mode,title])=><button type="button" key={mode} aria-pressed={copyMode===mode} onClick={()=>setCopyMode(mode)}>{title}</button>)}
            </div>
            <div aria-live="polite" className="transfer-preview">
              {preview.length?preview.map(p=><div key={p.day}><bdi dir="ltr">{formatPersianDate(p.day,'short')}</bdi><span>{p.items.join('، ')}</span></div>):'کاری برای افزودن باقی نمانده.'}
            </div>
            {!!preview.length&&<button type="button" className="transfer-confirm" onClick={()=>handleImportPlan(preview)}><Copy size={17} aria-hidden/>تأیید و کپی</button>}
          </section>
        </div>}
      </details>}

      {/* Mobile Compact Segmented Tabs */}
      <div className="plan-tabs lg:hidden grid grid-cols-3 gap-1 rounded-2xl p-1.5 text-[11px] font-bold">
        {[
          { id: 'tasks' as const, label: `اهداف (${faNum(totalCount)})` },
          { id: 'progress' as const, label: `فصول (${faNum(todayProgressList.length)})` },
          { id: 'notes' as const, label: 'یادداشت و خلاصه' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => {
              playTap();
              setMobileTab(t.id);
            }}
            aria-pressed={mobileTab === t.id}
            className="plan-tab min-h-11 rounded-xl transition-all cursor-pointer text-xs"
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Daily Checklist */}
        <div className={`lg:col-span-6 editorial-card p-3.5 sm:p-4 space-y-3 ${mobileTab !== 'tasks' ? 'hidden lg:block' : ''}`}>
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-[var(--accent-ink)]" />
              <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                اهداف {selectedDay === today ? 'امروز' : formatPersianDate(selectedDay,'short')}
              </h2>
            </div>
            <span className="text-[11px] font-mono font-bold text-[var(--accent-ink)] tabular-nums">
              {totalCount > 0 && `${faNum(completedCount)}/${faNum(totalCount)} (${fmtPercent(progressFraction)})`}
            </span>
          </div>

          <div className="plan-progress w-full h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className="plan-progress-fill h-full bg-[var(--accent)] rounded-full transition-all duration-300"
              style={{ width: `${progressFraction}%` }}
            />
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {todayPlan.items.length === 0 ? (
              <div className="yar-inset p-4 flex items-center gap-3 text-right">
                <div className="w-12 h-12 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
                  <CalendarCheck className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-[var(--ink-primary)]">
                    برای این روز هدفی ثبت نشده
                  </p>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    اولین هدف را اضافه کن یا از AI پیشنهاد بگیر.
                  </p>
                </div>
              </div>
            ) : (
              todayPlan.items.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className={`plan-task p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    item.done
                      ? 'is-done bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]/60 border-[var(--border-hairline)] opacity-60'
                      : 'bg-white dark:bg-[var(--bg-subtle)] border-[var(--border-hairline)]'
                  }`}
                >
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <CheckToggle
                      checked={!!item.done}
                      onToggle={() => handleToggleItem(idx)}
                      label={item.done ? 'لغو تکمیل' : 'علامت تکمیل'}
                    />
                    <button
                      type="button"
                      onClick={() => handleToggleItem(idx)}
                      className="text-right flex-1 cursor-pointer min-w-0"
                    >
                      <span
                        className={`block text-xs truncate ${
                          item.done ? 'line-through text-[#767C86]' : 'text-[var(--ink-primary)] font-semibold'
                        }`}
                      >
                        {item.text}
                      </span>
                    </button>
                  </div>
                  {!item.done&&onTask&&<button type="button" className="plan-task-timer" aria-label={`تایمر برای ${item.text}`} onClick={()=>onTask(item.text)}><Play size={16} fill="currentColor" aria-hidden/></button>}
                  <AnimatedDeleteButton onDelete={() => handleDeleteItem(idx)} size="sm" title="حذف هدف" />
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleAddItem} className="flex items-center gap-2">
            <input
              type="text"
              value={newTaskText}
              onChange={(e) => setNewTaskText(e.target.value)}
              aria-label="هدف جدید" style={{minWidth:0}}
              placeholder="هدف جدید… مثلاً: ۵۰ تست نوسان"
              className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-xs text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <VoiceMicButton
              onTranscript={(text) =>
                setNewTaskText((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${text}`)
              }
              title="گفتن هدف با صدا"
            />
            <button
              type="submit"
              className="w-9 h-9 rounded-xl neu-btn-primary flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="افزودن هدف"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              playTap();
              onAiSuggestPlan();
            }}
            className="w-full h-9 rounded-xl neu-btn-secondary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer text-[var(--accent-ink)]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>پیشنهاد برنامه هوشمند با AI</span>
          </button>
        </div>

        {/* Progress Tracker */}
        <div className={`lg:col-span-6 editorial-card p-3.5 sm:p-4 space-y-3 ${mobileTab !== 'progress' ? 'hidden lg:block' : ''}`}>
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[var(--accent-ink)]" />
              <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
                ثبت پیشرفت فصول
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" aria-label="آخرین مبحث خوانده‌شده در هر درس">
            {subjectPreviews.map(entry => <article key={entry.subject} className="plan-snippet rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 min-w-0">
              <div className="flex items-center gap-2 mb-2"><Subject3DIcon subject={getSubject(entry.subject)} size="xs" /><strong className="text-xs">{getSubject(entry.subject).name}</strong><span className="text-[10px] text-[var(--ink-muted)] mr-auto">{formatPersianDate(entry.day, 'short')}</span></div>
              <p className="text-xs font-bold leading-6 break-words">{entry.chapter}</p>{entry.note && <p className="text-xs leading-6 text-[var(--ink-muted)] break-words">{entry.note}</p>}
            </article>)}
          </div>
          <p className="text-xs leading-6 text-[var(--ink-muted)]">با ثبت پارت، فصل و توضیحت خودکار اینجا ثبت می‌شود و مرور همان مبحث برای هفت روز بعد به برنامه اضافه می‌شود.</p>
          <form onSubmit={handleAddProgressEntry} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={progSubject}
                onChange={(e) => {
                  const nextSubject = e.target.value;
                  setProgSubject(nextSubject);
                  setProgBook(defaultBookFor(nextSubject));
                  setProgChapter('');
                }}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-bold"
              >
                <optgroup label="دروس اختصاصی">
                  {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
                <optgroup label="دروس عمومی">
                  {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              </select>

              <select
                value={progBook}
                onChange={(e) => {
                  setProgBook(e.target.value);
                  setProgChapter('');
                }}
                aria-label="کتاب و پایه"
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
              >
                {progBookOptions.map((book) => (
                  <option key={book.id} value={book.id}>{book.title}</option>
                ))}
              </select>
            </div>

            <select
              value={progChapter}
              onChange={(e) => setProgChapter(e.target.value)}
              aria-label="فصل"
              className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
            >
              <option value="">— انتخاب فصل —</option>
              {progChapterOptions.map((ch, idx) => (
                <option key={idx} value={ch}>{ch}</option>
              ))}
            </select>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={progNote}
                onChange={(e) => setProgNote(e.target.value)}
                placeholder="توضیح یا موقعیت: گ۳ ف۴…"
                className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
              />
              <button
                type="submit"
                className="h-9 px-3.5 rounded-xl neu-btn-primary font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت</span>
              </button>
            </div>
            <p className="text-[10px] leading-5 text-[var(--ink-muted)]">
              اگر فصل را از فهرست انتخاب نکنی، می‌توانی همان‌جا بنویسی «ف۴» یا «گ۳ ف۴»؛ فصل‌های قبلیِ همین پایه خودکار خوانده‌شده حساب می‌شوند.
            </p>
          </form>

          <div className="space-y-1.5 pt-2 border-t border-[var(--border-hairline)] max-h-48 overflow-y-auto">
            {todayProgressList.length === 0 ? (
              <p className="text-center py-3 text-xs text-[var(--ink-muted)]">برای این روز پیشرفتی ثبت نشده است.</p>
            ) : (
              todayProgressList.map((p) => {
                const subj = getSubject(p.subject);
                return (
                  <div key={p.id} className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Subject3DIcon subject={subj} size="xs" />
                      <div className="min-w-0">
                        <span className="font-bold text-xs text-[var(--ink-primary)] block truncate">
                          {subj.name} — {p.chapter}
                        </span>
                        {p.note && <p className="text-[10.5px] text-[#767C86] truncate">{p.note}</p>}
                      </div>
                    </div>
                    <AnimatedDeleteButton onDelete={() => onDeleteProgress(p.id)} size="sm" title="حذف" />
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Quick Notes & End of Day Summary */}
      <div className={`grid grid-cols-1 lg:grid-cols-2 gap-4 ${mobileTab !== 'notes' ? 'hidden lg:grid' : ''}`}>
        <div className="editorial-card p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center gap-2 pb-2 border-b border-[var(--border-hairline)]">
            <StickyNote className="w-4 h-4 text-[var(--accent-ink)]" />
            <h3 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
              یادداشت‌های سریع
            </h3>
          </div>

          <form onSubmit={handleAddQuickNote} className="flex items-center gap-2">
            <input
              type="text"
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="نکته یا تذکر…"
              className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-xs"
            />
            <button type="submit" className="w-9 h-9 rounded-xl neu-btn-primary flex items-center justify-center shrink-0 cursor-pointer">
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="space-y-1.5">
            {todayNotesList.length === 0 ? (
              <p className="text-center py-2.5 text-xs text-[#767C86]">یادداشتی ثبت نشده است.</p>
            ) : (
              todayNotesList.map((note) => (
                <div key={note.id} className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--ink-primary)]">{note.text}</span>
                  <AnimatedDeleteButton onDelete={() => onDeleteNote(note.id)} size="sm" title="حذف" />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="editorial-card p-3.5 sm:p-4 space-y-2.5">
          <h3 className="plan-summary-heading text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] pb-2 border-b border-[var(--border-hairline)]">
            <span className="plan-heading-mark">خلاصه عملکرد {formatPersianDate(selectedDay,'short')}</span>
          </h3>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
              <span className="text-[#767C86]">مطالعه</span>
              <span className="font-mono font-bold tabular-nums" dir="ltr">{fmtHM(totalMinutes)}</span>
            </div>
            <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
              <span className="text-[#767C86]">تست‌ها</span>
              <span className="font-mono font-bold tabular-nums">{faNum(totalTests)}</span>
            </div>
            <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
              <span className="text-[#767C86]">درست/غلط</span>
              <span className="font-mono font-bold tabular-nums">{faNum(totalCorrect)}/{faNum(totalWrong)}</span>
            </div>
            <div className="p-2.5 rounded-xl editorial-card-subtle flex items-center justify-between">
              <span className="text-[#767C86]">درصد</span>
              <span className="font-mono font-black text-[var(--accent-ink)] tabular-nums">
                {totalTests > 0 ? fmtPercent(masteryPercent) : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      <PlanImportModal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        plans={plans}
        sessions={sessions}
        progressList={progressList}
        onApply={handleImportPlan}
      />
    </div>
  );
};
