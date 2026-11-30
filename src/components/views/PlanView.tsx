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
} from 'lucide-react';
import { DailyPlan, PlanItem, ProgressEntry, QuickNote, Session } from '../../types';
import {
  calcKonkoorPercent,
  faNum,
  fmtHM,
  fmtPercent,
  formatPersianDate,
  getWeekDays,
  studyDayKey,
} from '../../lib/jalali';
import { SUBJECT_CHAPTERS, getSubject, KONKOOR_SUBJECTS, FINAL_SUBJECTS } from '../../lib/constants';
import { uid } from '../../lib/storage';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { Subject3DIcon } from '../common/Subject3DIcon';
import emptyPlannerImg from '../../assets/illustrations/empty-planner.jpg';

interface PlanViewProps {
  plans: DailyPlan[];
  progressList: ProgressEntry[];
  notes: QuickNote[];
  sessions: Session[];
  onSavePlan: (plan: DailyPlan) => void;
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
  onSavePlan,
  onAddProgress,
  onDeleteProgress,
  onAddNote,
  onDeleteNote,
  onOpenTimeWheelModal,
  onAiSuggestPlan,
}) => {
  const today = studyDayKey();
  const weekDays = getWeekDays(today);

  const todayPlan =
    plans.find((p) => !p.deleted_at && p.day === today) || {
      id: uid(),
      day: today,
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

  const handleAddProgressEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    onAddProgress({
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      day: today,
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
      day: today,
      text: newNoteText.trim(),
      ts: now,
    });
    setNewNoteText('');
  };

  const todaySessions = sessions.filter((s) => !s.deleted_at && s.day === today);
  const totalMinutes = Math.round(todaySessions.reduce((sum, s) => sum + s.seconds, 0) / 60);
  const totalCorrect = todaySessions.reduce((sum, s) => sum + s.correct, 0);
  const totalWrong = todaySessions.reduce((sum, s) => sum + s.wrong, 0);
  const totalBlank = todaySessions.reduce((sum, s) => sum + s.blank, 0);
  const totalTests = totalCorrect + totalWrong + totalBlank;
  const masteryPercent = calcKonkoorPercent(totalCorrect, totalWrong, totalBlank);

  const todayProgressList = progressList.filter((p) => !p.deleted_at && p.day === today);
  const todayNotesList = notes.filter((n) => !n.deleted_at && n.day === today);

  return (
    <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-150">
      {/* Compact Header */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-base sm:text-xl font-black text-[#141619] dark:text-[#F3F4F6]">
            برنامه روزانه
          </h1>
          <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2]">
            {formatPersianDate(today, 'weekday')}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onOpenTimeWheelModal(todayPlan.wake_time || '06:00')}
          className="h-8 px-3 rounded-xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] text-[11px] font-bold text-[#141619] dark:text-[#F3F4F6] flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <Clock className="w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5]" />
          <span>بیدارباش: {faNum(todayPlan.wake_time || '۰۶:۰۰')}</span>
        </button>
      </div>

      {/* Compact 7-Day Pill Selector (Matching Reference Screen 3) */}
      <div className="flex items-center justify-between gap-1.5 overflow-x-auto no-scrollbar py-0.5">
        {weekDays.map((wd) => {
          const isToday = wd.iso === today;
          const hasStudy = sessions.some((s) => !s.deleted_at && s.day === wd.iso);
          return (
            <div
              key={wd.iso}
              className={`flex-1 min-w-[46px] py-2 px-1.5 rounded-full text-center flex flex-col items-center gap-0.5 transition-all ${
                isToday
                  ? 'bg-[#2563EB] dark:bg-[#3B82F6] text-white font-black shadow-sm'
                  : 'bg-white dark:bg-[#131C31] border border-[var(--border-hairline)] text-[#475569] dark:text-[#94A3B8]'
              }`}
            >
              <span className="text-[10px] truncate max-w-full">{wd.weekdayName}</span>
              <span className="font-mono text-[11px] font-bold tabular-nums">{faNum(wd.dayNum)}</span>
              {hasStudy && !isToday && <span className="w-1 h-1 rounded-full bg-[#10B981]" />}
            </div>
          );
        })}
      </div>

      {/* Mobile Compact Segmented Tabs */}
      <div className="lg:hidden p-1 rounded-xl bg-[#F0EFEA] dark:bg-[#191B1F] border border-[var(--border-hairline)] grid grid-cols-3 gap-1 text-[11px] font-bold">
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
                ? 'bg-white dark:bg-[#252830] text-[#141619] dark:text-[#F3F4F6] shadow-xs'
                : 'text-[#767C86] dark:text-[#8E95A2]'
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
              <CalendarCheck className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
              <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                چک‌لیست اهداف امروز
              </h2>
            </div>
            <span className="text-[11px] font-mono font-bold text-[#2557D6] dark:text-[#5B8AF5] tabular-nums">
              {faNum(completedCount)}/{faNum(totalCount)} ({fmtPercent(progressFraction)})
            </span>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[#F0EFEA] dark:bg-[#202328] overflow-hidden">
            <div
              className="h-full bg-[#2557D6] dark:bg-[#4B7BF5] rounded-full transition-all duration-300"
              style={{ width: `${progressFraction}%` }}
            />
          </div>

          <div className="space-y-1.5 max-h-64 overflow-y-auto">
            {todayPlan.items.length === 0 ? (
              <div className="editorial-card-subtle p-4 text-center flex items-center gap-3 text-right">
                <img
                  src={emptyPlannerImg}
                  alt="برنامه روزانه خالی"
                  className="w-16 h-16 rounded-xl object-cover border border-[var(--border-hairline)] shrink-0 dark:brightness-95"
                />
                <div>
                  <p className="text-xs font-bold text-[#141619] dark:text-[#F3F4F6]">
                    برنامه امروز خالی است
                  </p>
                  <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2] mt-0.5">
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
                      ? 'bg-[#F7F7F5] dark:bg-[#202328]/60 border-[var(--border-hairline)] opacity-60'
                      : 'bg-white dark:bg-[#202328] border-[var(--border-hairline)]'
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
                        item.done ? 'line-through text-[#767C86]' : 'text-[#141619] dark:text-[#F3F4F6] font-semibold'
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
              className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-xs text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-[#2557D6]"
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
            className="w-full h-9 rounded-xl neu-btn-secondary text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer text-[#2557D6] dark:text-[#5B8AF5]"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>پیشنهاد برنامه هوشمند با AI</span>
          </button>
        </div>

        {/* Progress Tracker */}
        <div className={`lg:col-span-6 editorial-card p-3.5 sm:p-4 space-y-3 ${mobileTab !== 'progress' ? 'hidden lg:block' : ''}`}>
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
              <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
                ثبت پیشرفت فصول
              </h2>
            </div>
          </div>

          <form onSubmit={handleAddProgressEntry} className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <select
                value={progSubject}
                onChange={(e) => {
                  setProgSubject(e.target.value);
                  setProgChapter('');
                }}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-bold"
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
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6]"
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
                className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6]"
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
                        <span className="font-bold text-xs text-[#141619] dark:text-[#F3F4F6] block truncate">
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
            <StickyNote className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
            <h3 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
              یادداشت‌های سریع
            </h3>
          </div>

          <form onSubmit={handleAddQuickNote} className="flex items-center gap-2">
            <input
              type="text"
              value={newNoteText}
              onChange={(e) => setNewNoteText(e.target.value)}
              placeholder="نکته یا تذکر…"
              className="flex-1 h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-xs"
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
                  <span className="text-xs text-[#141619] dark:text-[#F3F4F6]">{note.text}</span>
                  <AnimatedDeleteButton onDelete={() => onDeleteNote(note.id)} size="sm" title="حذف" />
                </div>
              ))
            )}
          </div>
        </div>

        <div className="editorial-card p-3.5 sm:p-4 space-y-2.5">
          <h3 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6] pb-2 border-b border-[var(--border-hairline)]">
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
              <span className="font-mono font-black text-[#2557D6] tabular-nums">
                {totalTests > 0 ? fmtPercent(masteryPercent) : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
