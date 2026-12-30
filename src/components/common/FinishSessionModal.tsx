import React, { useState, useEffect } from 'react';
import {studyInfo} from '../../lib/smartStudy';
import {suggestChapterEnd} from '../../lib/ai';
import { useLiveTimerSeconds } from '../../lib/liveTimer';
import {editedDuration} from '../../lib/sessionDuration';
import { X, CheckCircle2, BookOpen, Target, Clock, Sparkles, Layers } from 'lucide-react';
import { Session, StudyPath, TimerPlanContext } from '../../types';
import { activeStudyPaths, findStudyPath, startPathDraft } from '../../lib/studyPaths';
import {
  SUBJECTS,
  SUBJECT_CHAPTERS,
  SUBJECT_BOOK_OPTIONS,
  SESSION_TYPES,
  KONKOOR_SUBJECTS,
  FINAL_SUBJECTS,
  getSubject,
  getGoftarsForChapter,
  getTopicsForSubjectAndChapter,
  getChaptersForSubjectAndBook,
  getBookTitle,
} from '../../lib/constants';
import { calcKonkoorPercent, faNum, fmtClock, fmtPercent, studyDayKey, toInt, formatSessionTimeRange, formatPersianDate } from '../../lib/jalali';
import { uid } from '../../lib/storage';
import { Subject3DIcon } from './Subject3DIcon';
import { useModalA11y } from '../../hooks/useModalA11y';

interface FinishSessionModalProps {
  finishWindow?: { start?: number; end: number };
  isOpen: boolean;
  onClose: () => void;
  onSave: (session: Session) => void;
  elapsedSeconds: number;
  initialSubject?: string;
  initialBook?: string;
  initialChapter?: string;
  initialGoftar?: string;
  initialDay?: string;
  initialSessionId?: string;
  studyPaths?: StudyPath[];
  planContext?: TimerPlanContext | null;
}

export const FinishSessionModal: React.FC<FinishSessionModalProps> = ({
  finishWindow,
  isOpen,
  onClose,
  onSave,
  elapsedSeconds: committedElapsedSeconds,
  initialSubject = 'bio',
  initialBook = 'all',
  initialChapter = '',
  initialGoftar = '',
  initialDay,
  initialSessionId,
  studyPaths = [],
  planContext = null,
}) => {
  const storeElapsedSeconds = useLiveTimerSeconds();
  const elapsedSeconds = Math.max(committedElapsedSeconds || 0, storeElapsedSeconds);
  const [subject, setSubject] = useState(initialSubject);
  const [sessionId, setSessionId] = useState(uid);
  const [book, setBook] = useState(initialBook);
  const [chapter, setChapter] = useState(initialChapter);
  const [goftar, setGoftar] = useState(initialGoftar);
  const [type, setType] = useState('آموزش و مطالعه');
  const [targetDay, setTargetDay] = useState<string>(() => initialDay || studyDayKey());
  const [correct, setCorrect] = useState<string>('0');
  const [wrong, setWrong] = useState<string>('0');
  const [blank, setBlank] = useState<string>('0');
  const [note, setNote] = useState('');
  const [quality,setQuality]=useState({focus:'',energy:'',cause:'',resource:''});
  const [durationMinutes, setDurationMinutes] = useState<string>(() =>
    String(Math.max(1, Math.round(elapsedSeconds / 60)))
  );
  const [{ pathId, reachedPosition }, setPathDraft] = useState(() => startPathDraft(''));
  const [updatePathPosition, setUpdatePathPosition] = useState(true);
  const [taskOutcome, setTaskOutcome] = useState<'full' | 'partial' | 'keep'>('partial');
  const [achievedAmount, setAchievedAmount] = useState('');

  const draftId = React.useRef<string | undefined>(undefined);
  const lastDuration = React.useRef('');
  const planLinked = !!planContext?.itemId && subject === (planContext.subject || initialSubject);
  // Keep edits when reopening the same paused timer. Follow elapsed time unless manually edited.
  useEffect(() => {
    if (isOpen) {
      const duration = String(Math.max(1, Math.round(elapsedSeconds / 60)));
      if (initialSessionId && draftId.current === initialSessionId) {
        const previous = lastDuration.current;
        setDurationMinutes(value => value === previous ? duration : value);
        lastDuration.current = duration;
        return;
      }
      draftId.current = initialSessionId;
      lastDuration.current = duration;
      setSessionId(initialSessionId || uid());
      setSubject(initialSubject);
      setBook(initialBook || 'all');
      setChapter(initialChapter || '');
      setGoftar(initialGoftar || '');
      setTargetDay(initialDay || studyDayKey());
      setCorrect('0');
      setWrong('0');
      setBlank('0');
      setNote('');
      setQuality({focus:'',energy:'',cause:'',resource:''});
      setDurationMinutes(duration);
      const linkedPath = findStudyPath(studyPaths, planContext?.pathId);
      setPathDraft(startPathDraft(linkedPath?.id || ''));
      const reviewing=studyInfo(planContext?.text || '').review;
      setType(reviewing?'مرور مبحث':'آموزش و مطالعه');
      setUpdatePathPosition(!reviewing);
      setTaskOutcome('partial');
      setAchievedAmount('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initialSubject, initialBook, initialChapter, initialGoftar, initialDay, initialSessionId, elapsedSeconds, planContext?.pathId, planContext?.itemId]);

  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  const [hint,setHint]=useState('');
  useEffect(()=>{
    setHint('');
    if(!isOpen || !/(تموم|اتمام|پایان|تمام|بستم|کامل|جمع|آخر|مرور)/.test(note)) return;
    const info=studyInfo(note);
    if(info.finished && (info.grade || book!=='all') && (info.chapter || chapter)) return;
    let stale=false;
    const timeout=setTimeout(async()=>{
      try {
        if(stale) return;
        const result=await suggestChapterEnd(note,subject,planContext?.text,planContext?.pathName);
        if(!stale) setHint(result);
      } catch { /* Offline: keep the user's own text. */ }
    },1200);
    return ()=>{stale=true;clearTimeout(timeout)};
  },[isOpen,note,subject,book,chapter,planContext?.text,planContext?.pathName]);

  if (!isOpen) return null;

  const currentSubj = getSubject(subject);
  const bookOptions = SUBJECT_BOOK_OPTIONS[subject] || [];
  const chapters = getChaptersForSubjectAndBook(subject, book);
  const availableTopics = chapter ? getTopicsForSubjectAndChapter(subject, chapter) : [];

  const cNum = toInt(correct, 0);
  const wNum = toInt(wrong, 0);
  const bNum = toInt(blank, 0);
  const totalTests = cNum + wNum + bNum;
  const percent = totalTests > 0 ? calcKonkoorPercent(cNum, wNum, bNum) : null;
  const durationMins = Math.max(1, toInt(durationMinutes, Math.max(1, Math.round(elapsedSeconds / 60))));
  const finalSeconds = editedDuration(durationMins,elapsedSeconds);
  const activePaths = activeStudyPaths(studyPaths, subject);
  const selectedPath = findStudyPath(studyPaths, pathId);
  const subjectPathOptions = selectedPath && !activePaths.some((p) => p.id === selectedPath.id)
    ? [selectedPath, ...activePaths]
    : activePaths;
  const cleanReached = reachedPosition.trim();

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const now = Date.now();
    // Attribute session to initialDay if timer was started yesterday or custom chosen day
    const day = targetDay || initialDay || studyDayKey();

    // Combine chapter and goftar if applicable
    let finalChapter = chapter.trim();
    if (goftar.trim()) {
      finalChapter = finalChapter ? `${finalChapter} (${goftar.trim()})` : goftar.trim();
    }

    const path = findStudyPath(studyPaths, pathId);
    const linkedPath = path?.subject === subject ? path : undefined;
    const reached = cleanReached;
    const achieved = toInt(achievedAmount, 0);
    const testsTotal = cNum + wNum + bNum;
    const targetForTests = Number(planContext?.targetAmount) > 0 && (planContext?.targetUnit || '').includes('تست');
    const resolvedAchieved = achieved > 0 ? achieved : (targetForTests && testsTotal > 0 ? testsTotal : 0);

    const session: Session = {
      id: sessionId,
      created_at: finishWindow?.end ?? now,
      first_started_at: finishWindow?.start,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      subject,
      book: book && book !== 'all' ? book : undefined,
      chapter: finalChapter,
      goftar: goftar.trim() || undefined,
      seconds: finalSeconds,
      correct: cNum,
      wrong: wNum,
      blank: bNum,
      note: [note.trim() || `پارت تمرکز زمان‌سنج — ${finalChapter || currentSubj.name}`,
        quality.focus&&`تمرکز: ${quality.focus}/۵`,quality.energy&&`انرژی: ${quality.energy}/۵`,
        quality.cause&&`حواس‌پرتی: ${quality.cause}`,quality.resource.trim()&&`منبع: ${quality.resource.trim()}`,
        planLinked && taskOutcome !== 'keep' && targetForTests && achieved > 0 && !testsTotal && `حجم بدون تفکیک: ${achieved} تست`,
        linkedPath && `مسیر: ${linkedPath.name}${reached ? ` · تا ${reached}` : ''}`].filter(Boolean).join(' · '),
      day,
      type,
      ...(planLinked ? { planItemId: planContext.itemId, planDay: planContext.planDay || day } : {}),
      ...(linkedPath ? { pathId: linkedPath.id, pathName: linkedPath.name } : {}),
      ...(linkedPath && reached ? { pathPosition: reached, updatePathPosition } : {}),
      ...(planLinked ? { planOutcome: taskOutcome, planAchievedAmount: taskOutcome !== 'keep' && resolvedAchieved > 0 ? resolvedAchieved : undefined } : {}),
    };

    onSave(session);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="finish-session-title"
      className="rn-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="rn-modal-panel relative w-full max-w-lg bg-[var(--bg-surface)] rounded-3xl border border-[var(--border-strong)] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col outline-none"
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 sm:p-5 border-b border-[var(--border-hairline)] bg-[var(--accent-soft)]/45">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[var(--accent)] text-[var(--accent-on-solid)] shadow-md">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <h3 id="finish-session-title" className="font-extrabold text-base text-[var(--ink-primary)]">
                پایان و ثبت پارت مطالعه
              </h3>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                مشخصات مبحث خوانده‌شده را برای تحلیل دقیق ثبت کنید
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Form */}
        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 text-xs">
          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto min-h-0">
          {/* Time summary card — duration is editable before saving */}
          <div className="p-3.5 rounded-2xl bg-[var(--accent-soft)]/55 border border-[var(--border-strong)] space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-[var(--accent-ink)]" />
                <span className="font-bold text-[var(--ink-secondary)]">
                  مدت زمان این پارت:
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  min="1"
                  max={Math.max(2880,Math.ceil(elapsedSeconds/60))}
                  step="1"
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  aria-label="مدت زمان جلسه به دقیقه"
                  className="w-24 px-2 py-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-surface)] text-center font-black text-lg text-[var(--accent-ink)] tabular-nums focus:outline-none focus:border-[var(--accent)]"
                  dir="ltr"
                />
                <span className="text-[11px] text-[var(--ink-muted)] font-bold">دقیقه</span>
              </div>
            </div>
            <div className="flex items-center justify-between gap-2 flex-wrap text-[10.5px] font-bold text-[var(--ink-muted)]">
              <bdi dir="ltr" className="tabular-nums">{fmtClock(finalSeconds)}</bdi>
              {(() => {
                const range = formatSessionTimeRange(finishWindow?.end ?? Date.now(), finalSeconds, finishWindow?.start);
                return range ? <span className="tabular-nums">بازه: {range}</span> : null;
              })()}
            </div>
            <p className="text-[10px] leading-5 text-[var(--ink-muted)]">
              زمان مطالعه بدون توقف‌هاست. تغییر مدت، ساعت شروع و پایان را جابه‌جا نمی‌کند.
            </p>
          </div>

          {/* Day attribution badge (fixes yesterday timer issue) */}
          <div className="p-2.5 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-between text-[11px]">
            <span className="text-[var(--ink-secondary)] font-bold">
                تاریخ جلسه <span className="text-[var(--accent-ink)] font-bold">{formatPersianDate(targetDay,'weekday')}</span>
            </span>
            {initialDay && initialDay !== studyDayKey() && (
              <button
                type="button"
                onClick={() => setTargetDay((d) => (d === studyDayKey() ? initialDay : studyDayKey()))}
                className="text-[var(--accent-ink)] font-extrabold hover:underline cursor-pointer"
              >
                {targetDay === studyDayKey() ? 'ثبت در دیروز' : 'ثبت در امروز'}
              </button>
            )}
          </div>

          {/* Subject Select */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              درس مطالعه‌شده
            </label>
            <div className="flex items-center gap-2">
              <Subject3DIcon subject={currentSubj} size="sm" />
              <select
                aria-label="درس مطالعه‌شده" value={subject}
                onChange={(e) => {
                  const nextSubject = e.target.value;
                  setSubject(nextSubject);
                  setBook('all');
                  setChapter('');
                  setGoftar('');
                  if (selectedPath && selectedPath.subject !== nextSubject) setPathDraft(startPathDraft(''));
                }}
                className="flex-1 px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-bold focus:outline-none focus:border-[var(--accent)]"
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
          </div>

          {/* Book / Grade Selection if applicable */}
          {bookOptions.length > 1 && (
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                کتاب و پایه درسی ({currentSubj.name})
              </label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {bookOptions.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setBook(b.id);
                      setChapter('');
                      setGoftar('');
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      book === b.id
                        ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] shadow-xs'
                        : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    {b.title}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Chapter Select */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              فصل کتاب درسی
            </label>
            <select
              aria-label="فصل" value={chapter}
              onChange={(e) => {
                setChapter(e.target.value);
                setGoftar('');
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)] font-medium"
            >
              <option value="">— انتخاب فصل مصوب کتاب —</option>
              {chapters.map((ch, idx) => (
                <option key={idx} value={ch}>
                  {ch}
                </option>
              ))}
            </select>
          </div>

          {/* Goftar / Topic Selection (Thematic categorization) */}
          <div className="p-3.5 rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-strong)] space-y-2 animate-in fade-in duration-150">
            <div className="flex items-center justify-between text-[var(--accent-ink)] font-bold">
              <div className="flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>
                  {subject === 'bio'
                    ? 'گفتار رسمی زیست‌شناسی (اختیاری):'
                    : subject === 'chem'
                    ? 'مبحث موضوعی شیمی (اختیاری):'
                    : subject === 'phy'
                    ? 'مبحث موضوعی فیزیک (اختیاری):'
                    : subject === 'math'
                    ? 'درس موضوعی ریاضی (اختیاری):'
                    : 'گفتار یا زیرمبحث موضوعی (اختیاری):'}
                </span>
              </div>
              <span className="text-[10px] text-slate-400 font-normal">اختیاری</span>
            </div>
            {availableTopics.length > 0 ? (
              <select
                aria-label="گفتار یا مبحث" value={goftar}
                onChange={(e) => setGoftar(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium focus:outline-none focus:border-[var(--accent)]"
              >
                <option value="">
                  {subject === 'bio'
                    ? 'کل فصل — بدون گفتار'
                    : 'کل فصل — بدون مبحث'}
                </option>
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
                placeholder="اختیاری — مثلاً گفتار ۱، استوکیومتری یا نکته‌نویسی تستی"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
              />
            )}
            <p className="text-[10.5px] leading-5 text-[var(--ink-muted)] font-medium">
              {goftar.trim()
                ? 'فصل و گفتار انتخاب‌شده با هم ثبت می‌شوند.'
                : chapter.trim()
                ? 'بدون گفتار ثبت می‌شود؛ کل فصل به‌عنوان پارت مطالعه ذخیره می‌شود.'
                : 'اگر فقط کل فصل را خوانده‌ای، این قسمت را خالی بگذار؛ انتخاب گفتار اجباری نیست.'}
            </p>
          </div>

          {/* Independent study path + reached position */}
          <div className="finish-path-box rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-subtle)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="finish-path-select" className="font-bold text-[var(--ink-secondary)]">
                مسیر مطالعه <span className="text-[10px] font-medium text-[var(--ink-muted)]">(اختیاری)</span>
              </label>
              {subjectPathOptions.length === 0 && (
                <span className="text-[10px] text-[var(--ink-muted)]">در زبانهٔ «مسیرها» می‌توانی مسیر بسازی</span>
              )}
            </div>
            <select
              id="finish-path-select"
              value={pathId}
              onChange={(e) => {
                const nextId = e.target.value;
                setPathDraft(startPathDraft(nextId));
                const chosen = findStudyPath(studyPaths, nextId);
                if (chosen && chosen.subject !== subject) setSubject(chosen.subject);
              }}
              className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] font-bold focus:outline-none focus:border-[var(--accent)]"
            >
              <option value="">— بدون مسیر مشخص —</option>
              {subjectPathOptions.map((path) => (
                <option key={path.id} value={path.id}>
                  {path.name}{path.archivedAt ? ' (آرشیو)' : ''}
                </option>
              ))}
            </select>

            {selectedPath && (
              <p className="rounded-xl bg-[var(--bg-surface)] px-3 py-2 text-[11px] leading-6 text-[var(--ink-secondary)]">
                <span className="font-bold">آخرین موقعیت این مسیر: </span>
                {selectedPath.lastPosition || 'هنوز موقعیتی ثبت نشده'}
              </p>
            )}

            {selectedPath && (
              <>
                <label className="block">
                  <span className="mb-1.5 block font-bold text-[var(--ink-secondary)]">این بار تا کجا رسیدی؟</span>
                  <input
                    type="text"
                    value={reachedPosition}
                    onChange={(e) => setPathDraft({ pathId, reachedPosition: e.target.value })}
                    maxLength={200}
                    placeholder="مثلاً: فصل ۳، تست ۵۴۰ یا دقیقه ۵۲ جلسه ۲۴"
                    className="w-full px-3 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </label>
                {cleanReached && (
                  <label className="flex items-start gap-2 text-[11px] font-semibold leading-5 text-[var(--ink-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={updatePathPosition}
                      onChange={(e) => setUpdatePathPosition(e.target.checked)}
                      className="mt-1"
                    />
                    <span>
                      موقعیت این مسیر به «{cleanReached}» به‌روز شود.
                      <small className="block font-medium text-[var(--ink-muted)]">
                        اگر داری مرور می‌کنی و نمی‌خواهی موقعیت اصلی عقب برگردد، این تیک را بردار.
                      </small>
                    </span>
                  </label>
                )}
              </>
            )}
          </div>

          {/* Link back to the planned part and fair partial progress */}
          {planContext?.itemId && !planLinked && <p role="status">درس عوض شده؛ وضعیت پارت برنامه تغییر نمی‌کند.</p>}
          {planLinked && (
            <div className="finish-plan-box rounded-2xl border border-[var(--border-strong)] bg-[var(--accent-soft)]/45 p-3.5 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-bold text-[var(--ink-muted)]">پارت برنامه</div>
                  <div className="mt-0.5 text-xs font-extrabold text-[var(--ink-primary)] truncate">{planContext.text || 'پارت بدون عنوان'}</div>
                </div>
                {(planContext.targetAmount || planContext.plannedMinutes) && (
                  <span className="shrink-0 rounded-lg bg-[var(--bg-surface)] px-2 py-1 text-[10px] font-bold text-[var(--ink-secondary)]">
                    {[
                      Number(planContext.targetAmount) > 0 ? `${faNum(Number(planContext.targetAmount))} ${planContext.targetUnit || 'عدد'}` : '',
                      Number(planContext.plannedMinutes) > 0 ? `${faNum(Number(planContext.plannedMinutes))} دقیقه` : '',
                    ].filter(Boolean).join(' · ')}
                  </span>
                )}
              </div>
              <div>
                <span className="mb-1.5 block font-bold text-[var(--ink-secondary)]">این پارت چقدر پیش رفت؟</span>
                <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="نتیجه پارت برنامه">
                  {([
                    ['full', 'کامل شد'],
                    ['partial', 'ناقص ماند'],
                    ['keep', 'فقط ثبت زمان'],
                  ] as const).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      aria-pressed={taskOutcome === value}
                      onClick={() => setTaskOutcome(value)}
                      className={`min-h-9 rounded-xl px-2 text-[11px] font-bold transition-colors cursor-pointer ${
                        taskOutcome === value
                          ? 'bg-[var(--accent)] text-[var(--accent-on-solid)]'
                          : 'bg-[var(--bg-surface)] text-[var(--ink-secondary)] border border-[var(--border-hairline)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              {Number(planContext.targetAmount) > 0 && taskOutcome !== 'keep' && (
                <label className="block">
                  <span className="mb-1.5 block font-bold text-[var(--ink-secondary)]">
                    حجم انجام‌شده در این پارت <small className="font-medium text-[var(--ink-muted)]">(اختیاری)</small>
                  </span>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      value={achievedAmount}
                      onChange={(e) => setAchievedAmount(e.target.value)}
                      placeholder={cNum + wNum + bNum > 0 ? String(cNum + wNum + bNum) : 'مثلاً ۴۵'}
                      className="w-28 px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-center font-bold text-[var(--ink-primary)]"
                    />
                    <span className="text-[11px] text-[var(--ink-muted)]">
                      از هدف {faNum(Number(planContext.targetAmount))} {planContext.targetUnit || 'عدد'}
                      {cNum + wNum + bNum > 0 ? ' · اگر خالی بگذاری، تعداد تست‌های بالا حساب می‌شود.' : ''}
                    </span>
                  </div>
                </label>
              )}
            </div>
          )}

          {/* Study Type */}
          <div>
            <label className="block font-bold text-[var(--ink-secondary)] mb-1.5">
              نوع فعالیت این پارت
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {SESSION_TYPES.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    if ((type === 'مرور مبحث') !== (t === 'مرور مبحث')) setUpdatePathPosition(t !== 'مرور مبحث');
                    setType(t);
                  }}
                  className={`py-2 px-2.5 rounded-xl text-center font-bold transition-all cursor-pointer truncate ${
                    type === t
                      ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] shadow-xs'
                      : 'bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Tests solved in this session (Optional) */}
          <div className="p-3.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)]/70 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[var(--ink-secondary)] flex items-center gap-1.5">
                <Target className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                <span>تست‌های حل‌شده در این پارت (اختیاری)</span>
              </span>
              {percent !== null && (
                <span className="text-xs font-black text-[var(--accent-ink)]">
                  درصد: {fmtPercent(percent)}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5 text-center">
              <div>
                <span className="block text-[11px] font-bold text-emerald-600 dark:text-emerald-400 mb-1">
                  درست
                </span>
                <input
                  type="number"
                  min="0"
                  aria-label="تعداد درست" value={correct}
                  onChange={(e) => setCorrect(e.target.value)}
                  className="w-full p-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-[var(--bg-surface)] font-bold text-center text-emerald-600 dark:text-emerald-400"
                />
              </div>

              <div>
                <span className="block text-[11px] font-bold text-rose-600 dark:text-rose-400 mb-1">
                  غلط
                </span>
                <input
                  type="number"
                  min="0"
                  aria-label="تعداد غلط" value={wrong}
                  onChange={(e) => setWrong(e.target.value)}
                  className="w-full p-2 rounded-xl border border-rose-200 dark:border-rose-900 bg-white dark:bg-slate-800 font-bold text-center text-rose-600 dark:text-rose-400"
                />
              </div>

              <div>
                <span className="block text-[11px] font-bold text-slate-400 mb-1">
                  نزده
                </span>
                <input
                  type="number"
                  min="0"
                  aria-label="تعداد نزده" value={blank}
                  onChange={(e) => setBlank(e.target.value)}
                  className="w-full p-2 rounded-xl border border-[var(--border-hairline)] bg-white dark:bg-slate-800 text-slate-500 text-center"
                />
              </div>
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
              یادداشت یا نکته کلیدی این پارت (اختیاری)
            </label>
            <input
              type="text"
              aria-label="یادداشت پارت" value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="مثلاً: مرور شکل‌های صفحات ۵۲ تا ۵۵ کتاب و حل ۲۰ تست دامی"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            {hint && <button type="button" className="min-h-11 text-[var(--accent)]" onClick={()=>setNote(`${hint} · ${note}`)}>تأیید پیشنهاد و افزودن به یادداشت: {hint}</button>}
          </div>

          <details className="study-tools session-quality"><summary><Target aria-hidden/>کیفیت پارت و منبع <small>اختیاری</small></summary>
            <div className="grid grid-cols-2 gap-2">{(['focus','energy'] as const).map(k=><label key={k}>{k==='focus'?'تمرکز':'انرژی'}<select className="w-full" value={quality[k]} onChange={e=>setQuality({...quality,[k]:e.target.value})}><option value="">ثبت نشده</option>{['۱','۲','۳','۴','۵'].map(n=><option key={n} value={n}>{n} از ۵</option>)}</select></label>)}
            <label>حواس‌پرتی<select className="w-full" value={quality.cause} onChange={e=>setQuality({...quality,cause:e.target.value})}><option value="">ثبت نشده</option>{['گوشی','خستگی','محیط','فکرهای مزاحم','سختی مبحث'].map(c=><option key={c}>{c}</option>)}</select></label>
            <label>منبع یا صفحه<input maxLength={80} className="w-full" value={quality.resource} onChange={e=>setQuality({...quality,resource:e.target.value})}/></label></div>
            <p>این موارد به یادداشت پارت اضافه می‌شوند.</p>
          </details>
          </div>
          <div className="shrink-0 p-3 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] font-bold cursor-pointer"
            >
              بازگشت
            </button>
            <button
              type="submit"
              className="flex-1 px-5 py-2.5 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] font-black transition-colors flex items-center justify-center gap-1.5 shadow-md cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>ثبت پارت مطالعه در گزارش روزانه</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
