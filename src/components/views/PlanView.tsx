import React, { useState } from 'react';
import {
  CalendarCheck,
  CheckCircle2,
  Circle,
  Plus,
  Clock,
  Sparkles,
  BookOpen,
  StickyNote,
  Camera,
  Moon,
  Sun,
  Printer,
} from 'lucide-react';
import { DailyPlan, ImportedPlanDay, PlanItem, ProgressEntry, QuickNote, Session } from '../../types';
import {
  calcKonkoorPercent,
  faNum,
  fmtHM,
  fmtPercent,
  formatPersianDate,
  normalizeStudyDay,
  studyDayKey,
} from '../../lib/jalali';
import { SUBJECT_CHAPTERS, getSubject, KONKOOR_SUBJECTS, FINAL_SUBJECTS } from '../../lib/constants';
import { uid } from '../../lib/storage';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { Subject3DIcon } from '../common/Subject3DIcon';
import { PersianCalendar } from '../planner/PersianCalendar';
import { PlanImportModal } from '../common/PlanImportModal';
import { VoiceMicButton } from '../common/VoiceMicButton';
import { latestSubjectProgress, studyHabitAdvice } from '../../lib/studyWorkflow';
import { getWeekDays } from '../../lib/jalali';

interface PlanViewProps {
  plans: DailyPlan[];
  progressList: ProgressEntry[];
  notes: QuickNote[];
  sessions: Session[];
  daysOff?: string[];
  onSavePlan: (plan: DailyPlan) => void;
  onSavePlans?: (plans: DailyPlan[]) => void;
  onToggleDayOff?: (day: string) => void;
  onAddProgress: (entry: ProgressEntry) => void;
  onDeleteProgress: (id: string) => void;
  onAddNote: (note: QuickNote) => void;
  onDeleteNote: (id: string) => void;
  onOpenTimeWheelModal: (currentTime: string) => void;
  onAiSuggestPlan: () => void;
}

export const PlanView: React.FC<PlanViewProps> = ({
  plans,
  progressList,
  notes,
  sessions,
  daysOff = [],
  onSavePlan,
  onSavePlans,
  onToggleDayOff,
  onAddProgress,
  onDeleteProgress,
  onAddNote,
  onDeleteNote,
  onOpenTimeWheelModal,
  onAiSuggestPlan,
}) => {
  const today = studyDayKey();
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [importOpen, setImportOpen] = useState(false);
  const [weekOpen, setWeekOpen] = useState(false);
  const subjectPreviews = React.useMemo(() => latestSubjectProgress(progressList, sessions, selectedDay), [progressList, sessions, selectedDay]);
  const isSelectedDayOff = daysOff.map((d) => normalizeStudyDay(d)).includes(selectedDay);

  const dayStatusMap = React.useMemo(() => {
    const map: Record<string, { total: number; completed: number }> = {};
    for (const p of plans) {
      if (p.deleted_at) continue;
      map[p.day] = {
        total: p.items.length,
        completed: p.items.filter((i) => i.done).length,
      };
    }
    return map;
  }, [plans]);

  const todayPlan =
    plans.find((p) => !p.deleted_at && p.day === selectedDay) || {
      id: uid(),
      day: selectedDay,
      wake_time: '06:00',
      items: [],
      created_at: Date.now(),
      updated_at: Date.now(),
      device_id: 'client',
      deleted_at: null,
    };

  const [mobileTab, setMobileTab] = useState<'tasks' | 'progress' | 'notes'>('tasks');
  const [newTaskText, setNewTaskText] = useState('');
  const [progSubject, setProgSubject] = useState('bio');
  const [progChapter, setProgChapter] = useState('');
  const [progNote, setProgNote] = useState('');
  const [newNoteText, setNewNoteText] = useState('');

  const completedCount = todayPlan.items.filter((it) => it.done).length;
  const totalCount = todayPlan.items.length;
  const progressFraction = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  const handleToggleItem = (index: number) => {
    const updatedItems = [...todayPlan.items];
    updatedItems[index].done = !updatedItems[index].done;
    onSavePlan({ ...todayPlan, items: updatedItems, updated_at: Date.now() });
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskText.trim()) return;
    const updatedItems: PlanItem[] = [
      ...todayPlan.items,
      { id: uid(), text: newTaskText.trim(), done: false },
    ];
    onSavePlan({ ...todayPlan, items: updatedItems, updated_at: Date.now() });
    setNewTaskText('');
  };

  const handleDeleteItem = (index: number) => {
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
          wake_time: incoming.wake_time || '06:00',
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
    const now = Date.now();
    onAddProgress({
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      day: selectedDay,
      subject: progSubject,
      chapter: progChapter || 'مبحث عمومی',
      note: progNote.trim(),
    });
    setProgNote('');
  };

  const handleAddQuickNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;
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

  const todayProgressList = progressList.filter((p) => !p.deleted_at && p.day === selectedDay);
  const todayNotesList = notes.filter((n) => !n.deleted_at && n.day === selectedDay);

  return (
    <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-150">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base sm:text-xl font-black text-[var(--ink-primary)]">
            برنامه روزانه
          </h1>
          <p className="text-[11px] text-[var(--ink-muted)]">
            {formatPersianDate(selectedDay, 'weekday')}
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <button type="button" onClick={() => setWeekOpen(v => !v)} className="h-9 px-3 rounded-xl yar-surface text-xs font-bold cursor-pointer">برنامهٔ هفتگی</button>
          {onToggleDayOff && (
            <button
              type="button"
              onClick={() => onToggleDayOff(selectedDay)}
              className={`h-9 px-2.5 rounded-xl text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 transition-colors ${
                isSelectedDayOff
                  ? 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300'
                  : 'yar-surface text-[var(--ink-muted)]'
              }`}
              title={isSelectedDayOff ? 'روز تعطیل — برای حذف کلیک کن' : 'این روز را تعطیل کن'}
            >
              {isSelectedDayOff ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isSelectedDayOff ? 'روز تعطیل' : 'تعطیل'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="h-9 px-2.5 rounded-xl yar-surface text-[11px] font-bold text-[var(--ink-primary)] flex items-center gap-1.5 cursor-pointer shrink-0"
            title="ثبت برنامه از عکس"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            <span>از عکس</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTimeWheelModal(todayPlan.wake_time || '06:00')}
            className="h-9 px-3 rounded-xl yar-surface text-[11px] font-bold text-[var(--ink-primary)] flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Clock className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            <span>بیدارباش: {faNum(todayPlan.wake_time || '۰۶:۰۰')}</span>
          </button>
        </div>
      </div>

      {isSelectedDayOff && (
        <div className="rounded-xl border border-amber-200/70 dark:border-amber-900/50 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
          این روز به‌عنوان تعطیل ثبت شده؛ هدف روزانه و استریک برای این روز نمی‌شکند.
        </div>
      )}

      {/* AI Studio Jalali Desk Calendar */}
      {weekOpen && <section className="editorial-card p-4 space-y-4 weekly-plan-print" aria-label="برنامهٔ تایپ‌شدهٔ هفتگی">
        <div className="flex justify-between items-center gap-2"><h2 className="font-bold">برنامهٔ هفتگی من</h2><button type="button" onClick={() => window.print()} className="flex items-center gap-2 text-xs yar-surface rounded-xl p-3 cursor-pointer"><Printer size={16} /> چاپ</button></div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{getWeekDays(selectedDay).map(day => {
          const items = plans.filter(p => !p.deleted_at && normalizeStudyDay(p.day) === day.iso).flatMap(p => p.items);
          return <article key={day.iso} className="rounded-xl border border-[var(--border-hairline)] p-3"><h3 className="font-bold text-sm mb-2">{formatPersianDate(day.iso, 'weekday')}</h3><ul className="space-y-2 text-xs leading-6">{items.map((item,i) => <li key={item.id || i} className={item.done ? 'line-through text-[var(--ink-muted)]' : ''}>{item.text}</li>)}{!items.length && <li className="text-[var(--ink-muted)]">برنامه‌ای ثبت نشده</li>}</ul></article>;
        })}</div>
        <p className="text-xs leading-6 text-[var(--ink-muted)]">{studyHabitAdvice(sessions)}</p>
      </section>}
      <PersianCalendar
        selectedDate={selectedDay}
        onSelectDate={setSelectedDay}
        dayStatusMap={dayStatusMap}
      />

      {/* Mobile Compact Segmented Tabs */}
      <div className="lg:hidden p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] grid grid-cols-3 gap-1 text-[11px] font-bold">
        {[
          { id: 'tasks' as const, label: `اهداف (${faNum(totalCount)})` },
          { id: 'progress' as const, label: `فصول (${faNum(todayProgressList.length)})` },
          { id: 'notes' as const, label: 'یادداشت و خلاصه' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setMobileTab(t.id)}
            className={`py-2 rounded-lg transition-all cursor-pointer truncate px-1 ${
              mobileTab === t.id
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-muted)]'
            }`}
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
                چک‌لیست اهداف امروز
              </h2>
            </div>
            <span className="text-[11px] font-mono font-bold text-[var(--accent-ink)] tabular-nums">
              {faNum(completedCount)}/{faNum(totalCount)} ({fmtPercent(progressFraction)})
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[var(--bg-subtle)] overflow-hidden">
            <div
              className="h-full bg-[var(--accent)] rounded-full transition-all duration-300"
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
                    برنامه امروز خالی است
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
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    item.done
                      ? 'bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]/60 border-[var(--border-hairline)] opacity-60'
                      : 'bg-white dark:bg-[var(--bg-subtle)] border-[var(--border-hairline)]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleItem(idx)}
                    className="flex items-center gap-2 text-right flex-1 cursor-pointer min-w-0"
                  >
                    {item.done ? (
                      <CheckCircle2 className="w-4 h-4 text-[#0F9D68] shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-[#767C86] shrink-0" />
                    )}
                    <span
                      className={`text-xs truncate ${
                        item.done ? 'line-through text-[#767C86]' : 'text-[var(--ink-primary)] font-semibold'
                      }`}
                    >
                      {item.text}
                    </span>
                  </button>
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
            onClick={onAiSuggestPlan}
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
            {subjectPreviews.map(entry => <article key={entry.subject} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 min-w-0">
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
                  setProgSubject(e.target.value);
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
                value={progChapter}
                onChange={(e) => setProgChapter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
              >
                <option value="">— انتخاب فصل —</option>
                {(SUBJECT_CHAPTERS[progSubject] || []).map((ch, idx) => (
                  <option key={idx} value={ch}>{ch}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                value={progNote}
                onChange={(e) => setProgNote(e.target.value)}
                placeholder="توضیح کوتاه پیشرفت…"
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
          </form>

          <div className="space-y-1.5 pt-2 border-t border-[var(--border-hairline)] max-h-48 overflow-y-auto">
            {todayProgressList.length === 0 ? (
              <p className="text-center py-3 text-xs text-[#767C86]">امروز پیشرفتی ثبت نشده است.</p>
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
          <h3 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] pb-2 border-b border-[var(--border-hairline)]">
            خلاصه عملکرد امروز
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
