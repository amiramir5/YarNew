import React, { useState, useEffect, useRef } from 'react';
import {
  Timer,
  Play,
  RotateCcw,
  CheckCircle2,
  ChevronDown,
  X,
  Sparkles,
  Clock,
  ListChecks,
  Gauge,
  KeyRound,
  Trophy,
} from 'lucide-react';
import { getSubject, KONKOOR_SUBJECTS, FINAL_SUBJECTS } from '../../lib/constants';
import { calcKonkoorPercent, faNum, fmtClock, fmtPercent, studyDayKey, toInt, toEnNum } from '../../lib/jalali';
import { simulatorInteger } from '../../lib/examDisplay';
import { Exam, Session } from '../../types';
import { uid, loadSimulatorState, saveSimulatorState } from '../../lib/storage';
import {
  createSheet, scoreSheet, stepSheet, type Sheet,
  normalizeSimulatorCounts,
  simulatorElapsedSeconds,
  simulatorRemainingSeconds,
} from '../../lib/simulator';
import { playSound, triggerHaptic } from '../../lib/audio';
import { Subject3DIcon } from '../common/Subject3DIcon';
import achievementTrophyImg from '../../assets/illustrations/achievement-trophy.jpg';

interface SimulatorViewProps {
  onSaveExam: (exam: Exam, session: Session) => boolean;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  onSaveExam,
  soundEnabled,
  vibrationEnabled,
}) => {
  const [subject, setSubject] = useState('bio');
  const [questionCount, setQuestionCount] = useState(30);
  const [allocatedMinutes, setAllocatedMinutes] = useState(35);
  const [questions, setQuestions] = useState('۳۰');
  const [minutes, setMinutes] = useState('۳۵');
  const safeQuestions = simulatorInteger(questions, 5, 100);
  const safeMinutes = simulatorInteger(minutes, 1, 240);
  const editDigits = (input: HTMLInputElement, change: (s:string)=>void) => {
    const caret = input.selectionStart;
    input.value = faNum(toEnNum(input.value));
    if (caret !== null) input.setSelectionRange(caret, caret);
    change(input.value);
  };

  const [isActive, setIsActive] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [blank, setBlank] = useState(30);
  const [isFinished, setIsFinished] = useState(false);
  const [, setFinishedExam] = useState<Exam | null>(null);

  const deadlineRef = useRef(0);
  const [keyText,setKeyText] = useState('');
  const [sheet,setSheet] = useState<Sheet>();
  const changeSheet = (index:number, answer?:number) => {
    const time = Date.now();
    if (!sheet || time >= deadlineRef.current || completedRef.current) return;
    const next = stepSheet(sheet,index,time,answer);
    setSheet(next);
    const score = scoreSheet(next);
    applyCounts(score.correct,score.wrong);
  };
  const completedRef = useRef(false);
  const restoredRef = useRef(false);

  const completeSimulation = (autoDueToTime = false) => {
    if (completedRef.current) return;
    completedRef.current = true;

    const now = Date.now();
    const totalSeconds = Math.max(1, allocatedMinutes * 60);
    const elapsedSeconds = autoDueToTime
      ? totalSeconds
      : simulatorElapsedSeconds(deadlineRef.current, totalSeconds, now);
    const durationMins = Math.max(1, Math.round(elapsedSeconds / 60));
    const ended = Math.min(now,deadlineRef.current);
    const finalSheet = sheet && stepSheet(sheet,sheet.index,ended);
    const counts = finalSheet ? scoreSheet(finalSheet) : normalizeSimulatorCounts(questionCount, correct, wrong);
    const day = studyDayKey(new Date(ended));

    const exam: Exam = {
      id: simulationIds.current.exam,
      sheet: finalSheet,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      subject,
      day,
      correct: counts.correct,
      wrong: counts.wrong,
      blank: counts.blank,
      duration: durationMins,
      percent: calcKonkoorPercent(counts.correct, counts.wrong, counts.blank),
      note: `شبیه‌ساز زمان‌دار کنکور (${questionCount} سوال)`,
    };

    const session: Session = {
      id: simulationIds.current.session,
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      subject,
      seconds: elapsedSeconds,
      correct: counts.correct,
      wrong: counts.wrong,
      blank: counts.blank,
      note: `آزمون شبیه‌ساز ${questionCount} تستی`,
      day,
      type: 'تست سنجشی و زمان‌دار',
    };

    if (!onSaveExam(exam, session)) {
      setSaveFailed(true);
      return;
    }
    setIsActive(false);
    setIsFinished(true);
    setRemainingSeconds(0);
    saveSimulatorState(null);
    setFinishedExam(exam);

    if (autoDueToTime) {
      playSound('wrong', soundEnabled);
    } else {
      playSound('finish', soundEnabled);
    }
  };

  const simulationIds = useRef({exam:uid(),session:uid()});
  const [saveFailed,setSaveFailed] = useState(false);
  // Restore an in-progress simulation after reload or app resume. Deadline is
  // wall-clock based, so throttled/background tabs cannot freeze the countdown.
  useEffect(() => {
    if (restoredRef.current) return;
    restoredRef.current = true;
    const saved = loadSimulatorState();
    if (!saved) return;
    setSheet(saved.sheet);
    if(saved.ids) simulationIds.current = saved.ids;
    const counts = normalizeSimulatorCounts(saved.questionCount, saved.correct, saved.wrong);
    deadlineRef.current = saved.deadlineAt;
    completedRef.current = false;
    setSubject(saved.subject);
    setQuestionCount(saved.questionCount);
    setAllocatedMinutes(saved.allocatedMinutes);
    setQuestions(faNum(saved.questionCount));
    setMinutes(faNum(saved.allocatedMinutes));
    setCorrect(counts.correct);
    setWrong(counts.wrong);
    setBlank(counts.blank);
    setRemainingSeconds(simulatorRemainingSeconds(saved.deadlineAt));
    setIsFinished(false);
    setFinishedExam(null);
    setIsActive(true);
  }, []);

  // Persist live simulation so closing/reloading the app never loses the exam.
  useEffect(() => {
    if (!isActive || completedRef.current) return;
    saveSimulatorState({
      sheet, ids:simulationIds.current,
      subject,
      questionCount,
      allocatedMinutes,
      startedAt: deadlineRef.current - allocatedMinutes * 60 * 1000,
      deadlineAt: deadlineRef.current,
      correct,
      wrong,
    });
  }, [isActive, subject, questionCount, allocatedMinutes, correct, wrong, sheet]);

  useEffect(() => {
    if (!isActive) return;
    const tick = () => {
      if (completedRef.current) return;
      const rem = simulatorRemainingSeconds(deadlineRef.current);
      setRemainingSeconds(rem);
      if (rem <= 0) completeSimulation(true);
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [isActive, subject, questionCount, allocatedMinutes, correct, wrong, blank, sheet]);

  const validKey = !keyText || (keyText.length === safeQuestions && /^[1-4]+$/.test(keyText));
  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    if (!safeQuestions || !safeMinutes || !validKey) return;
    const now = Date.now();
    const totalSecs = safeMinutes * 60;
    const deadlineAt = now + totalSecs * 1000;
    const initial = keyText ? createSheet(keyText, now) : undefined;
    simulationIds.current = {exam:uid(),session:uid()};
    setSheet(initial);
    setSaveFailed(false);

    completedRef.current = false;
    deadlineRef.current = deadlineAt;
    setQuestionCount(safeQuestions);
    setAllocatedMinutes(safeMinutes);
    setRemainingSeconds(totalSecs);
    setCorrect(0);
    setWrong(0);
    setBlank(safeQuestions);
    setIsActive(true);
    setIsFinished(false);
    setFinishedExam(null);
    saveSimulatorState({
      sheet:initial,ids:simulationIds.current,
      subject,
      questionCount: safeQuestions,
      allocatedMinutes: safeMinutes,
      startedAt: now,
      deadlineAt,
      correct: 0,
      wrong: 0,
    });
    playSound('start', soundEnabled);
    triggerHaptic(30, vibrationEnabled);
  };

  const currentPercent = calcKonkoorPercent(correct, wrong, blank);

  const applyCounts = (nextCorrect: number, nextWrong: number) => {
    const counts = normalizeSimulatorCounts(questionCount, nextCorrect, nextWrong);
    setCorrect(counts.correct);
    setWrong(counts.wrong);
    setBlank(counts.blank);
  };

  const handleReset = () => {
    // Block any pending tick from auto-completing a cancelled simulation.
    completedRef.current = true;
    deadlineRef.current = 0;
    saveSimulatorState(null);
    setIsActive(false);
    setIsFinished(false);
    setRemainingSeconds(0);
  };

  const progressFraction = Math.max(
    0,
    Math.min(1, 1 - remainingSeconds / (allocatedMinutes * 60 || 1))
  );

  const subj = getSubject(subject);
  const presets = [
    { label: 'آزمون سریع', sub: '۱۰ سؤال · ۱۵ دقیقه', q: 10, m: 15 },
    { label: 'استاندارد', sub: '۳۰ سؤال · ۳۵ دقیقه', q: 30, m: 35 },
    { label: 'آزمون کامل', sub: '۵۰ سؤال · ۶۰ دقیقه', q: 50, m: 60 },
  ];
  const isPreset = (q: number, m: number) => safeQuestions === q && safeMinutes === m;

  return (
    <div className="sim-view space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      {/* Hero */}
      <div className="sim-hero relative overflow-hidden rounded-[26px] border p-4 sm:p-5">
        <div className="relative z-[1] flex items-center justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="sim-eyebrow inline-flex items-center gap-1.5 text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              سنجش زمان‌دار
            </span>
            <h1 className="text-lg sm:text-2xl font-black text-[var(--ink-primary)] leading-tight">
              شبیه‌ساز آزمون کنکور
            </h1>
            <p className="text-[11px] font-semibold text-[var(--ink-secondary)]">
              تمرین در شرایط زمانی واقعی با محاسبه لحظه‌ای درصد و نمره منفی
            </p>
          </div>
          <span className="sim-hero-icon shrink-0" aria-hidden="true">
            <Gauge className="w-6 h-6" />
          </span>
        </div>
      </div>

      {!isActive && !isFinished ? (
        <div className="sim-setup editorial-card p-4 sm:p-6 max-w-xl mx-auto space-y-4 sm:space-y-5">
          <div className="sim-setup-head flex items-center gap-3 pb-3.5 border-b border-[var(--border-hairline)]">
            <div className="sim-icon-tile">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-sm text-[var(--ink-primary)]">تنظیمات آزمون</h2>
              <p className="text-[11px] font-semibold text-[var(--ink-muted)]">
                درس و زمان تمرین را انتخاب کن.
              </p>
            </div>
          </div>

          <form onSubmit={handleStart} className="space-y-4 text-sm">
            {/* Quick presets */}
            <div className="sim-presets grid grid-cols-3 gap-2" role="group" aria-label="پیش‌تنظیم سریع آزمون">
              {presets.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  aria-pressed={isPreset(p.q, p.m)}
                  onClick={() => {
                    setQuestions(faNum(p.q));
                    setMinutes(faNum(p.m));
                  }}
                  className={`sim-preset cursor-pointer ${isPreset(p.q, p.m) ? 'is-active' : ''}`}
                >
                  <span className="sim-preset-title">{p.label}</span>
                  <span className="sim-preset-sub">{p.sub}</span>
                </button>
              ))}
            </div>

            <div className="sim-field">
              <label htmlFor="sim-subject" className="sim-label">
                درس آزمون
              </label>
              <div className="flex items-center gap-2">
                <span
                  className="sim-subject-chip"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${subj.color} 13%, var(--bg-surface))`,
                    color: subj.color,
                  }}
                >
                  <Subject3DIcon subject={subj} size="sm" />
                </span>
                <select
                  id="sim-subject"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="yar-select yar-input flex-1 min-w-0 h-12 rounded-xl font-extrabold text-[13px]"
                >
                  <optgroup label="دروس اختصاصی کنکور">
                    {KONKOOR_SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="دروس عمومی (نهایی)">
                    {FINAL_SUBJECTS.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'count', label: 'تعداد سؤال', icon: ListChecks, value: questions, set: setQuestions, valid: safeQuestions, hint: '۵ تا ۱۰۰ سؤال' },
                { id: 'time', label: 'زمان مجاز (دقیقه)', icon: Clock, value: minutes, set: setMinutes, valid: safeMinutes, hint: '۱ تا ۲۴۰ دقیقه' },
              ].map((field) => {
                const FieldIcon = field.icon;
                return (
                  <label
                    key={field.id}
                    className={`sim-num-card min-w-0 ${!field.valid ? 'is-invalid' : ''}`}
                  >
                    <span className="sim-label inline-flex items-center gap-1.5">
                      <FieldIcon className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                      {field.label}
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      dir="ltr"
                      value={field.value}
                      aria-label={field.label}
                      aria-describedby={!field.valid ? `sim-${field.id}-error` : undefined}
                      onChange={(e) => editDigits(e.currentTarget, field.set)}
                      aria-invalid={!field.valid}
                      className="sim-num-input"
                    />
                    {!field.valid && (
                      <span id={`sim-${field.id}-error`} className="block text-xs text-[var(--danger)] mt-1" role="alert">
                        {field.hint}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>

            <details className="yar-details sim-key-details">
              <summary className="min-h-11">
                <span className="yar-summary-main">
                  <KeyRound className="w-4 h-4 text-[var(--accent-ink)] shrink-0" />
                  <span>کلید پاسخ (اختیاری) {keyText && `· ${faNum(keyText.length)} رقم`}</span>
                </span>
                <span className="yar-summary-icon" aria-hidden="true">
                  <ChevronDown />
                </span>
              </summary>
              <div className="pt-3 space-y-2 text-xs font-semibold text-[var(--ink-secondary)]">
                <label className="block">
                  برای ثبت دستی، خالی بگذار.
                  <input
                    className="yar-input block w-full h-11 px-3 mt-2 rounded-xl text-base font-bold"
                    inputMode="numeric"
                    dir="ltr"
                    value={faNum(keyText)}
                    placeholder="۱۲۳۴…"
                    onChange={(e) => editDigits(e.currentTarget, (s) => setKeyText(toEnNum(s).replace(/\s/g, '')))}
                  />
                </label>
              </div>
            </details>
            {!validKey && (
              <p role="alert" className="sim-error-banner text-xs">
                برای هر سؤال یک رقم از ۱ تا ۴ وارد کن یا کلید را پاک کن.
              </p>
            )}

            <button
              type="submit"
              disabled={!validKey || !safeMinutes || !safeQuestions}
              className="sim-start-btn w-full min-h-12 rounded-2xl font-black text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>شروع آزمون</span>
            </button>
          </form>
        </div>
      ) : isActive ? (
        <div className="sim-exam editorial-card p-4 sm:p-7 max-w-xl mx-auto space-y-4 sm:space-y-5">
          <div className="sim-exam-head flex items-center justify-between gap-2 pb-3.5 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="sim-subject-chip"
                style={{
                  backgroundColor: `color-mix(in srgb, ${subj.color} 13%, var(--bg-surface))`,
                  color: subj.color,
                }}
              >
                <Subject3DIcon subject={subj} size="md" />
              </span>
              <div className="min-w-0">
                <span className="font-black text-sm text-[var(--ink-primary)] block truncate">
                  {subj.name} — {faNum(questionCount)} سوال
                </span>
                <span className="text-[11px] text-[var(--accent-ink)] font-bold">
                  {subj.categoryLabel || 'درس'}
                </span>
              </div>
            </div>
            <span className="sim-live-badge">
              <span className="sim-live-dot" aria-hidden="true" />
              در حال اجرا
            </span>
          </div>

          {/* Countdown ring */}
          <div className="sim-ring-wrap">
            <div className="sim-ring relative w-60 h-60 sm:w-64 sm:h-64 mx-auto rounded-full flex flex-col justify-center items-center text-center">
              <svg viewBox="0 0 260 260" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true">
                <defs>
                  <linearGradient id="sim-ring-grad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="var(--accent)" />
                    <stop offset="100%" stopColor="var(--accent-gradient-end)" />
                  </linearGradient>
                </defs>
                <circle cx="130" cy="130" r="120" fill="none" stroke="var(--bg-subtle)" strokeWidth="12" />
                <circle cx="130" cy="130" r="120" fill="none" stroke="var(--border-hairline)" strokeWidth="2" strokeDasharray="2 10" />
                <circle
                  cx="130"
                  cy="130"
                  r="120"
                  fill="none"
                  stroke={remainingSeconds < 300 ? '#e11d48' : 'url(#sim-ring-grad)'}
                  strokeWidth="12"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 120}
                  strokeDashoffset={2 * Math.PI * 120 * progressFraction}
                  style={{ transition: 'stroke-dashoffset 0.4s linear' }}
                />
              </svg>
              <span className="text-[11px] text-[var(--ink-muted)] font-bold block mb-1">زمان باقی‌مانده</span>
              <span
                className={`font-black text-4xl sm:text-[2.6rem] font-mono tracking-tight tabular-nums ${
                  remainingSeconds < 300 ? 'text-rose-600 dark:text-rose-400 animate-pulse' : 'text-[var(--ink-primary)]'
                }`}
                dir="ltr"
              >
                {fmtClock(remainingSeconds)}
              </span>
              <span className="sim-ring-sub mt-1.5">
                {remainingSeconds < 300 ? 'کمتر از ۵ دقیقه باقی مانده' : `${faNum(questionCount)} سؤال · ${faNum(allocatedMinutes)} دقیقه`}
              </span>
            </div>
          </div>

          {sheet ? (
            <div className="sim-sheet text-xs space-y-3">
              <div className="sim-sheet-status flex items-center justify-between gap-2 flex-wrap">
                <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--ink-primary)]">
                  <ListChecks className="w-4 h-4 text-[var(--accent-ink)]" />
                  پاسخ‌برگ · سؤال {faNum(sheet.index + 1)}
                </span>
                <span className="sim-sheet-timer inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  {faNum(Math.floor((sheet.milliseconds[sheet.index] + Math.max(0, Math.min(Date.now(), deadlineRef.current) - sheet.since)) / 1000))} ثانیه
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className="min-h-11 text-[var(--accent-ink)] font-bold" aria-pressed={!!sheet.flags?.includes(sheet.index)} onClick={()=>{
                  if(completedRef.current||Date.now()>=deadlineRef.current)return;
                  const flags=new Set(sheet.flags);if(flags.has(sheet.index))flags.delete(sheet.index);else flags.add(sheet.index);
                  setSheet({...sheet,flags:[...flags]});
                }}>{sheet.flags?.includes(sheet.index)?'برداشتن نشان':'نشان برای بازگشت'}</button>
                {!!sheet.flags?.length&&<button className="min-h-11" onClick={()=>changeSheet(sheet.flags!.find(i=>i>sheet.index)??sheet.flags![0])}>نشان بعدی ({faNum(sheet.flags.length)})</button>}
                {sheet.milliseconds[sheet.index]+Math.max(0,Date.now()-sheet.since)>allocatedMinutes*60000/questionCount&&<span>بیشتر از سهم زمانی این سؤال</span>}
              </div>
              <div className="sim-options grid grid-cols-5 gap-1.5" role="group" aria-label="گزینه‌های پاسخ">
                {[1, 2, 3, 4, 0].map((a) => (
                  <button
                    key={a}
                    type="button"
                    aria-pressed={sheet.answers[sheet.index] === a}
                    onClick={() => changeSheet(sheet.index, a)}
                    className={`sim-opt-btn cursor-pointer ${sheet.answers[sheet.index] === a ? 'is-active' : ''}`}
                  >
                    {a ? faNum(a) : 'نزده'}
                  </button>
                ))}
              </div>
              <div className="sim-bubbles grid grid-cols-5 gap-1.5 max-h-48 overflow-auto pl-1">
                {sheet.answers.map((a, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => changeSheet(i)}
                    className={`sim-bubble cursor-pointer ${sheet.index === i ? 'is-current' : a ? 'is-answered' : ''}`}
                  >
                    <span className="sim-bubble-num">{sheet.flags?.includes(i)?'★':'س'} {faNum(i + 1)}</span>
                    <span className="sim-bubble-ans">{a ? faNum(a) : 'ـ'}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <h3 className="text-xs font-extrabold text-[var(--ink-secondary)] inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                پاسخنامه زنده
              </h3>

              <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
                <div className="sim-count-card is-correct">
                  <span className="sim-count-label">درست</span>
                  <input
                    type="number"
                    min="0"
                    max={questionCount}
                    value={correct}
                    onChange={(e) => applyCounts(toInt(e.target.value, 0), wrong)}
                    className="sim-count-input"
                    dir="ltr"
                    aria-label="پاسخ‌های درست"
                  />
                </div>

                <div className="sim-count-card is-wrong">
                  <span className="sim-count-label">غلط</span>
                  <input
                    type="number"
                    min="0"
                    max={questionCount}
                    value={wrong}
                    onChange={(e) => applyCounts(correct, toInt(e.target.value, 0))}
                    className="sim-count-input"
                    dir="ltr"
                    aria-label="پاسخ‌های غلط"
                  />
                </div>

                <div className="sim-count-card is-blank">
                  <span className="sim-count-label">نزده</span>
                  <span className="sim-count-static">{faNum(blank)}</span>
                </div>
              </div>

              <div className="sim-live-percent flex items-center justify-between gap-2">
                <span className="font-bold text-[var(--ink-secondary)]">درصد لحظه‌ای با نمره منفی:</span>
                <span className="text-xl font-black font-mono text-[var(--accent-ink)] tabular-nums">
                  {fmtPercent(currentPercent)}
                </span>
              </div>
            </div>
          )}
          {saveFailed && (
            <button
              type="button"
              className="sim-error-banner w-full p-3 cursor-pointer"
              onClick={() => {
                completedRef.current = false;
                completeSimulation();
              }}
            >
              ذخیره نشد، تلاش دوباره
            </button>
          )}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => completeSimulation(false)}
              className="sim-finish-btn flex-1 min-h-12 rounded-2xl font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>پایان و ثبت کارنامه</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="sim-cancel-btn min-h-12 px-4 rounded-2xl text-xs font-bold cursor-pointer inline-flex items-center gap-1.5"
            >
              <X className="w-4 h-4" />
              لغو
            </button>
          </div>
        </div>
      ) : (
        <div className="sim-result editorial-card p-5 sm:p-8 max-w-xl mx-auto text-center space-y-5 animate-in zoom-in-95 duration-200">
          <div className="sim-trophy-wrap mx-auto">
            <div className="sim-trophy">
              <img src={achievementTrophyImg} alt="پایان آزمون شبیه‌ساز" className="w-full h-full object-cover" />
            </div>
            <span className="sim-trophy-badge" aria-hidden="true">
              <Trophy className="w-4 h-4" />
            </span>
          </div>

          <div>
            <h2 className="text-base sm:text-lg font-black text-[var(--ink-primary)]">
              آزمون شبیه‌ساز با موفقیت ثبت شد!
            </h2>
            <p className="text-[11px] font-semibold text-[var(--ink-muted)] mt-1">
              کارنامه و جلسه مطالعه به‌صورت خودکار در سوابق شما ثبت گردید.
            </p>
          </div>

          <div className="sim-result-grid grid grid-cols-4 gap-2 text-center text-xs">
            <div className="sim-result-tile is-correct">
              <span className="sim-result-label">درست</span>
              <span className="sim-result-value">{faNum(correct)}</span>
            </div>
            <div className="sim-result-tile is-wrong">
              <span className="sim-result-label">غلط</span>
              <span className="sim-result-value">{faNum(wrong)}</span>
            </div>
            <div className="sim-result-tile is-blank">
              <span className="sim-result-label">نزده</span>
              <span className="sim-result-value">{faNum(blank)}</span>
            </div>
            <div className="sim-result-tile is-percent">
              <span className="sim-result-label">درصد</span>
              <span className="sim-result-value">{fmtPercent(currentPercent)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="sim-start-btn w-full min-h-12 rounded-2xl font-black text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>تنظیم و اجرای آزمون جدید</span>
          </button>
        </div>
      )}
    </div>
  );
};
