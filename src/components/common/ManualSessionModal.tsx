import React, { useEffect, useState } from 'react';
import {editedDuration} from '../../lib/sessionDuration';
import { X, Clock, Plus, Check, Layers, CalendarDays } from 'lucide-react';
import {
  SUBJECTS,
  SUBJECT_CHAPTERS,
  SUBJECT_BOOK_OPTIONS,
  SESSION_TYPES,
  KONKOOR_SUBJECTS,
  FINAL_SUBJECTS,
  getTopicsForSubjectAndChapter,
  getChaptersForSubjectAndBook,
  getBookTitle,
} from '../../lib/constants';
import { studyDayKey, toInt, addDays, formatPersianDate } from '../../lib/jalali';
import { extractGrade } from '../../lib/chapterPosition';
import { uid } from '../../lib/storage';
import { Session } from '../../types';
import { JalaliDatePickerModal } from './JalaliDatePickerModal';
import { useModalA11y } from '../../hooks/useModalA11y';

interface ManualSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (session: Session) => boolean;
  defaultSubject?: string;
  editingSession?: Session | null;
}

export const ManualSessionModal: React.FC<ManualSessionModalProps> = ({
  isOpen,
  onClose,
  onSave,
  defaultSubject = 'bio',
  editingSession = null,
}) => {
  const [subject, setSubject] = useState(defaultSubject);
  const [book, setBook] = useState('all');
  const [chapter, setChapter] = useState('');
  const [goftar, setGoftar] = useState('');
  const [type, setType] = useState(SESSION_TYPES[0]);
  const [minutes, setMinutes] = useState('60');
  const [correct, setCorrect] = useState('0');
  const [wrong, setWrong] = useState('0');
  const [blank, setBlank] = useState('0');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(studyDayKey());
  const [datePickerOpen, setDatePickerOpen] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDatePickerOpen(false);
    if (editingSession) {
      const nextSubject = editingSession.subject || defaultSubject;
      const grade = extractGrade(
        [editingSession.book, editingSession.chapter, editingSession.goftar].filter(Boolean).join(' ')
      );
      const options = SUBJECT_BOOK_OPTIONS[nextSubject] || [];
      const matchedBook = options.find(
        (option) =>
          option.id !== 'all' &&
          (grade === option.id || (editingSession.book || '').includes(option.id))
      );
      const rawChapter = editingSession.chapter || '';
      const rawGoftar = editingSession.goftar || '';
      setSubject(nextSubject);
      setBook(matchedBook?.id || 'all');
      setChapter(
        rawGoftar && rawChapter.endsWith(`(${rawGoftar})`)
          ? rawChapter.slice(0, -(`(${rawGoftar})`).length).trim()
          : rawChapter === rawGoftar ? '' : rawChapter
      );
      setGoftar(rawGoftar);
      setType(editingSession.type || SESSION_TYPES[0]);
      setMinutes(String(Math.max(1, Math.round((editingSession.seconds || 60) / 60))));
      setCorrect(String(editingSession.correct || 0));
      setWrong(String(editingSession.wrong || 0));
      setBlank(String(editingSession.blank || 0));
      setNote(editingSession.note || '');
      setDay(editingSession.day || studyDayKey());
      return;
    }
    setSubject(defaultSubject);
    setBook('all');
    setChapter('');
    setGoftar('');
    setType(SESSION_TYPES[0]);
    setMinutes('60');
    setCorrect('0');
    setWrong('0');
    setBlank('0');
    setNote('');
    setDay(studyDayKey());
  }, [isOpen, editingSession, defaultSubject]);

  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  if (!isOpen) return null;

  const bookOptions = SUBJECT_BOOK_OPTIONS[subject] || [];
  const chapters = getChaptersForSubjectAndBook(subject, book);
  const availableTopics = chapter ? getTopicsForSubjectAndChapter(subject, chapter) : [];

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanMins = Math.max(1, toInt(minutes, 60));
    const now = Date.now();

    let finalChapter = chapter.trim();
    if (goftar.trim()) {
      finalChapter = finalChapter ? `${finalChapter} (${goftar.trim()})` : goftar.trim();
    }

    const newSession: Session = {
      ...editingSession,
      id: editingSession?.id || uid(),
      created_at: editingSession?.created_at || now,
      updated_at: now,
      deleted_at: null,
      device_id: editingSession?.device_id || 'client',
      user_email: editingSession?.user_email,
      subject,
      book: book && book !== 'all' ? book : undefined,
      chapter: finalChapter || undefined,
      goftar: goftar.trim() || undefined,
      type,
      seconds: editedDuration(cleanMins,editingSession?.seconds),
      correct: toInt(correct, 0),
      wrong: toInt(wrong, 0),
      blank: toInt(blank, 0),
      note: note.trim(),
      // The user can record a past study day, but future dates are clamped in
      // the picker. The 5am study-day boundary stays in studyDayKey().
      day: day || studyDayKey(),
    };

    if (onSave(newSession)) onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manual-session-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="rn-modal-backdrop fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />

      <div
        ref={panelRef}
        tabIndex={-1}
        className="rn-modal-panel relative z-10 w-full max-w-lg bg-white dark:bg-[#191B1F] rounded-3xl p-6 shadow-2xl border border-[var(--border-hairline)] outline-none max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <Clock className="w-5 h-5" />
            </div>
            <h3 id="manual-session-title" className="font-extrabold text-sm sm:text-base text-slate-800 dark:text-slate-100">
              {editingSession ? 'ویرایش جلسه مطالعه' : 'ثبت دستی جلسه مطالعه'}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          {/* Subject & Chapter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                درس
              </label>
              <select
                aria-label="درس" value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setBook('all');
                  setChapter('');
                  setGoftar('');
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500 font-medium"
              >
                <optgroup label="دروس اختصاصی کنکور سراسری (۴ تخصصی + زمین‌شناسی)">
                  {KONKOOR_SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.icon3d} {s.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="دروس عمومی (امتحانات نهایی)">
                  {FINAL_SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.icon3d} {s.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            {bookOptions.length > 1 ? (
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  کتاب و پایه درسی
                </label>
                <select
                  aria-label="کتاب و پایه درسی" value={book}
                  onChange={(e) => {
                    setBook(e.target.value);
                    setChapter('');
                    setGoftar('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500"
                >
                  {bookOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.title}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  فصل یا مبحث
                </label>
                <select
                  aria-label="فصل کتاب" value={chapter}
                  onChange={(e) => {
                    setChapter(e.target.value);
                    setGoftar('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500"
                >
                  <option value="">— انتخاب فصل —</option>
                  {chapters.map((ch, idx) => (
                    <option key={idx} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Chapter and Topic (when book selector is active) */}
          {bookOptions.length > 1 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  فصل کتاب
                </label>
                <select
                  aria-label="فصل کتاب" value={chapter}
                  onChange={(e) => {
                    setChapter(e.target.value);
                    setGoftar('');
                  }}
                  className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500"
                >
                  <option value="">— انتخاب فصل —</option>
                  {chapters.map((ch, idx) => (
                    <option key={idx} value={ch}>
                      {ch}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                  {subject === 'bio' ? 'گفتار زیست‌شناسی (اختیاری)' : 'مبحث موضوعی (اختیاری)'}
                </label>
                {availableTopics.length > 0 ? (
                  <select
                    aria-label="گفتار یا مبحث" value={goftar}
                    onChange={(e) => setGoftar(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500"
                  >
                    <option value="">کل فصل — بدون گفتار / مبحث</option>
                    {availableTopics.map((g, idx) => (
                      <option key={idx} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    aria-label="گفتار یا مبحث" value={goftar}
                    onChange={(e) => setGoftar(e.target.value)}
                    placeholder="اختیاری — گفتار یا موضوع"
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500"
                  />
                )}
              </div>
              <p className="sm:col-span-2 text-[10.5px] leading-5 font-medium text-slate-500 dark:text-slate-400">
                اگر فقط کل فصل را خوانده‌ای، گفتار/مبحث را خالی بگذار؛ فصل به‌تنهایی ثبت می‌شود.
              </p>
            </div>
          )}

          {/* Study day — Jalali picker, yesterday shortcut, never future */}
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] p-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarDays className="w-4 h-4 text-[var(--accent)] shrink-0" />
                <div className="min-w-0">
                  <span className="block text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    روز مطالعه
                  </span>
                  <span className="block font-extrabold text-[var(--ink-primary)] truncate">
                    {formatPersianDate(day || studyDayKey(), 'long')}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setDay(addDays(studyDayKey(), -1))}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[11px] font-bold hover:bg-[var(--bg-surface)]"
                >
                  دیروز
                </button>
                <button
                  type="button"
                  onClick={() => setDay(studyDayKey())}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] text-[11px] font-bold hover:bg-[var(--bg-surface)]"
                >
                  امروز
                </button>
                <button
                  type="button"
                  onClick={() => setDatePickerOpen(true)}
                  className="px-2.5 py-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-on-solid)] text-[11px] font-bold"
                >
                  انتخاب تاریخ
                </button>
              </div>
            </div>
          </div>

          {/* Type & Duration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                نوع جلسه
              </label>
              <select
                aria-label="نوع مطالعه" value={type}
                onChange={(e) => setType(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500"
              >
                {SESSION_TYPES.map((t, idx) => (
                  <option key={idx} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
                مدت زمان (دقیقه)
              </label>
              <input
                type="number"
                min="1"
                max={Math.max(1440,Math.ceil((editingSession?.seconds||0)/60))}
                aria-label="مدت مطالعه به دقیقه" value={minutes}
                onChange={(e) => setMinutes(e.target.value)}
                required
                className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500 font-mono"
                dir="ltr"
              />
            </div>
          </div>

          {/* Tests (Correct, Wrong, Blank) */}
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
              آمار تست (در صورت حل تست در این جلسه)
            </label>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <span className="block text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mb-1">
                  درست
                </span>
                <input
                  type="number"
                  min="0"
                  aria-label="تعداد درست" value={correct}
                  onChange={(e) => setCorrect(e.target.value)}
                  className="w-full px-2 py-2 text-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] font-mono font-bold text-emerald-600 dark:text-emerald-400"
                  dir="ltr"
                />
              </div>

              <div>
                <span className="block text-[11px] text-rose-600 dark:text-rose-400 font-bold mb-1">
                  غلط
                </span>
                <input
                  type="number"
                  min="0"
                  aria-label="تعداد غلط" value={wrong}
                  onChange={(e) => setWrong(e.target.value)}
                  className="w-full px-2 py-2 text-center rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] font-mono font-bold text-rose-600 dark:text-rose-400"
                  dir="ltr"
                />
              </div>

              <div>
                <span className="block text-[11px] text-slate-400 font-bold mb-1">
                  نزده
                </span>
                <input
                  type="number"
                  min="0"
                  aria-label="تعداد نزده" value={blank}
                  onChange={(e) => setBlank(e.target.value)}
                  className="w-full px-2 py-2 text-center rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] font-mono text-slate-500"
                  dir="ltr"
                />
              </div>
            </div>
          </div>

          {/* Note */}
          <div>
            <label className="block font-bold text-slate-600 dark:text-slate-400 mb-1.5">
              یادداشت یا نکته این پارت
            </label>
            <input
              type="text"
              aria-label="یادداشت جلسه" value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: حل تست‌های کنکور ۹۸ تا ۱۴۰۲ فصل ۲"
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 rounded-xl border border-[var(--border-hairline)] text-slate-600 dark:text-slate-400 font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-on-solid)] font-bold shadow-md hover:bg-[var(--accent-hover)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{editingSession ? 'ذخیره تغییرات' : 'ثبت جلسه'}</span>
            </button>
          </div>
        </form>
      </div>

      {datePickerOpen && (
        <JalaliDatePickerModal
          isOpen={datePickerOpen}
          initialIso={day || studyDayKey()}
          title="انتخاب روز مطالعه"
          onClose={() => setDatePickerOpen(false)}
          onSelect={(iso) => {
            const today = studyDayKey();
            setDay(iso <= today ? iso : today);
          }}
        />
      )}
    </div>
  );
};
