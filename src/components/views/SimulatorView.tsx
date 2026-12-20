import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  Timer,
  Play,
  RotateCcw,
  CheckCircle2,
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

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      <div>
        <span className="inline-block text-[11px] font-bold text-[var(--accent-ink)] mb-0.5">
          سنجش زمان‌دار
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-[var(--ink-primary)]">
          شبیه‌ساز آزمون کنکور
        </h1>
        <p className="text-xs text-[var(--ink-muted)] mt-0.5">
          تمرین در شرایط زمانی واقعی با محاسبه لحظه‌ای درصد و نمره منفی
        </p>
      </div>

      {!isActive && !isFinished ? (
        <div className="editorial-card p-5 sm:p-6 max-w-xl mx-auto space-y-5">
          <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-hairline)]">
            <div className="w-11 h-11 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-[var(--ink-primary)]">
                تنظیمات آزمون
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                درس و زمان تمرین را انتخاب کن.
              </p>
            </div>
          </div>

          <form onSubmit={handleStart} className="space-y-4 text-sm">
            <div>
              <label htmlFor="sim-subject" className="block font-bold text-[var(--ink-secondary)] mb-1.5">
                درس آزمون
              </label>
              <select
                id="sim-subject"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-12 px-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-bold"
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

            <div className="grid grid-cols-2 gap-3">
              {[
                {id:'count', label:'تعداد سؤال', value:questions, set:setQuestions, valid:safeQuestions, hint:'۵ تا ۱۰۰ سؤال'},
                {id:'time', label:'زمان مجاز (دقیقه)', value:minutes, set:setMinutes, valid:safeMinutes, hint:'۱ تا ۲۴۰ دقیقه'},
              ].map(field => <label key={field.label} className="min-w-0 text-[13px] font-bold">{field.label}
                <input type="text" inputMode="numeric" required dir="ltr" value={field.value} aria-label={field.label}
                  aria-describedby={!field.valid ? `sim-${field.id}-error` : undefined}
                  onChange={e=>editDigits(e.currentTarget, field.set)} aria-invalid={!field.valid}
                  className="w-full mt-2 h-12 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-center text-lg tabular-nums" />
                {!field.valid && <span id={`sim-${field.id}-error`} className="text-xs text-[var(--danger)]" role="alert">{field.hint}</span>}
              </label>)}
            </div>

            <details className="yar-details study-rule text-[var(--ink-secondary)] text-xs">
              <summary className="min-h-11">
                <span className="yar-summary-main"><span>کلید پاسخ (اختیاری) {keyText && `· ${faNum(keyText.length)} رقم`}</span></span>
                <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
              </summary>
              <label>برای ثبت دستی، خالی بگذار.
                <input className="block w-full h-11 p-2 mt-2 rounded-lg bg-[var(--bg-subtle)] text-base" inputMode="numeric" dir="ltr" value={faNum(keyText)} placeholder="۱۲۳۴…" onChange={e=>editDigits(e.currentTarget,s=>setKeyText(toEnNum(s).replace(/\s/g,'')))} />
              </label>
            </details>
            {!validKey && <p role="alert" className="text-xs">برای هر سؤال یک رقم از ۱ تا ۴ وارد کن یا کلید را پاک کن.</p>}
            <button
              type="submit"
              disabled={!validKey || !safeMinutes || !safeQuestions}
              className="w-full h-12 rounded-xl neu-btn-primary font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>شروع آزمون</span>
            </button>
          </form>
        </div>
      ) : isActive ? (
        <div className="editorial-card p-5 sm:p-7 max-w-xl mx-auto space-y-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-center">
                <Subject3DIcon subject={subject} size="sm" />
              </div>
              <div>
                <span className="font-extrabold text-sm text-[var(--ink-primary)] block">
                  {getSubject(subject).name} — {faNum(questionCount)} سوال
                </span>
                <span className="text-[11px] text-[var(--accent-ink)] font-bold">
                  {getSubject(subject).categoryLabel || 'درس'}
                </span>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/12 text-amber-600 dark:text-amber-400">
              در حال اجرا
            </span>
          </div>

          {/* Countdown Display */}
          <div className="relative w-64 h-64 mx-auto rounded-full flex flex-col justify-center items-center text-center">
            <svg viewBox="0 0 260 260" className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none" aria-hidden="true"><circle cx="130" cy="130" r="120" fill="none" stroke="var(--border-hairline)" strokeWidth="8"/><circle cx="130" cy="130" r="120" fill="none" stroke="var(--accent)" strokeWidth="8" strokeLinecap="round" strokeDasharray={2*Math.PI*120} strokeDashoffset={2*Math.PI*120*progressFraction}/></svg>
            <span className="text-[11px] text-[var(--ink-muted)] font-bold block mb-1">
              زمان باقی‌مانده
            </span>
            <span
              className={`font-black text-4xl font-mono tracking-tight tabular-nums ${
                remainingSeconds < 300
                  ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                  : 'text-[var(--ink-primary)]'
              }`}
              dir="ltr"
            >
              {fmtClock(remainingSeconds)}
            </span>

          </div>

          {/* Live Answer Counts */}
          {sheet ? <div className="text-xs space-y-3">
            <p>پاسخ‌برگ · سؤال {faNum(sheet.index+1)} · {faNum(Math.floor((sheet.milliseconds[sheet.index]+Math.max(0,Math.min(Date.now(),deadlineRef.current)-sheet.since))/1000))} ثانیه</p>
            <div className="grid grid-cols-5 gap-1">{[1,2,3,4,0].map(a=><button key={a} className={`h-11 rounded-xl ${sheet.answers[sheet.index]===a?'neu-btn-primary':'yar-surface'}`} onClick={()=>changeSheet(sheet.index,a)}>{a?faNum(a):'نزده'}</button>)}</div>
            <div className="grid grid-cols-5 gap-1 max-h-48 overflow-auto">{sheet.answers.map((a,i)=><button key={i} className={`rounded-lg h-11 ${sheet.index===i?'neu-btn-primary':'yar-surface'}`} onClick={()=>changeSheet(i)}>س {faNum(i+1)} · {a?faNum(a):'ـ'}</button>)}</div>
          </div> :
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-[var(--ink-secondary)]">
              پاسخنامه زنده
            </h3>

            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="p-3 rounded-xl border border-[#2557D6]/25 bg-[var(--accent)]/8 dark:bg-[#5B8AF5]/12">
                <span className="block font-bold text-[var(--accent-ink)] mb-1">
                  درست
                </span>
                <input
                  type="number"
                  min="0"
                  max={questionCount}
                  value={correct}
                  onChange={(e) => applyCounts(toInt(e.target.value, 0), wrong)}
                  className="w-full text-center font-mono font-black text-lg bg-transparent text-[var(--accent-ink)] focus:outline-none tabular-nums"
                  dir="ltr"
                />
              </div>

              <div className="p-3 rounded-xl border border-rose-500/25 bg-rose-500/8">
                <span className="block font-bold text-rose-600 dark:text-rose-400 mb-1">
                  غلط
                </span>
                <input
                  type="number"
                  min="0"
                  max={questionCount}
                  value={wrong}
                  onChange={(e) => applyCounts(correct, toInt(e.target.value, 0))}
                  className="w-full text-center font-mono font-black text-lg bg-transparent text-rose-600 dark:text-rose-400 focus:outline-none tabular-nums"
                  dir="ltr"
                />
              </div>

              <div className="p-3 rounded-xl editorial-card-subtle">
                <span className="block font-bold text-[var(--ink-muted)] mb-1">نزده</span>
                <span className="font-mono font-black text-lg text-[var(--ink-primary)] block tabular-nums">
                  {faNum(blank)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl editorial-card-subtle flex items-center justify-between text-xs">
              <span className="font-bold text-[var(--ink-secondary)]">
                درصد لحظه‌ای با نمره منفی:
              </span>
              <span className="text-xl font-black font-mono text-[var(--accent-ink)] tabular-nums">
                {fmtPercent(currentPercent)}
              </span>
            </div>
          </div>}
          {saveFailed && <button className="p-3" onClick={()=>{completedRef.current=false;completeSimulation()}}>ذخیره نشد، تلاش دوباره</button>}
          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => completeSimulation(false)}
              className="flex-1 h-11 rounded-xl neu-btn-primary font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>پایان و ثبت کارنامه</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="h-11 px-4 rounded-xl neu-btn-secondary text-xs font-bold cursor-pointer"
            >
              لغو
            </button>
          </div>
        </div>
      ) : (
        <div className="editorial-card p-6 sm:p-8 max-w-xl mx-auto text-center space-y-5 animate-in zoom-in-95 duration-200">
          <div className="w-28 h-28 rounded-2xl overflow-hidden border border-[var(--border-hairline)] mx-auto bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]">
            <img
              src={achievementTrophyImg}
              alt="پایان آزمون شبیه‌ساز"
              className="w-full h-full object-cover dark:brightness-95"
            />
          </div>

          <div>
            <h2 className="text-lg font-black text-[var(--ink-primary)]">
              آزمون شبیه‌ساز با موفقیت ثبت شد!
            </h2>
            <p className="text-xs text-[var(--ink-muted)] mt-1">
              کارنامه و جلسه مطالعه به‌صورت خودکار در سوابق شما ثبت گردید.
            </p>
          </div>

          <div className="p-4 rounded-2xl editorial-card-subtle grid grid-cols-4 gap-2 text-center text-xs">
            <div>
              <span className="block text-[var(--ink-muted)] text-[10.5px]">درست</span>
              <span className="font-mono font-bold text-[#0F9D68] dark:text-[#22C58B] text-lg tabular-nums">
                {faNum(correct)}
              </span>
            </div>
            <div>
              <span className="block text-[var(--ink-muted)] text-[10.5px]">غلط</span>
              <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-lg tabular-nums">
                {faNum(wrong)}
              </span>
            </div>
            <div>
              <span className="block text-[var(--ink-muted)] text-[10.5px]">نزده</span>
              <span className="font-mono font-bold text-[var(--ink-muted)] text-lg tabular-nums">
                {faNum(blank)}
              </span>
            </div>
            <div>
              <span className="block text-[var(--ink-muted)] text-[10.5px]">درصد</span>
              <span className="font-mono font-black text-[var(--accent-ink)] text-lg tabular-nums">
                {fmtPercent(currentPercent)}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="w-full h-11 rounded-xl neu-btn-primary font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            <span>تنظیم و اجرای آزمون جدید</span>
          </button>
        </div>
      )}
    </div>
  );
};
