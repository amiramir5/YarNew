import React, { useState, useEffect } from 'react';
import {
  Hourglass,
  Play,
  RotateCcw,
  CheckCircle2,
} from 'lucide-react';
import { getSubject, KONKOOR_SUBJECTS, FINAL_SUBJECTS } from '../../lib/constants';
import { calcKonkoorPercent, faNum, fmtClock, fmtPercent, studyDayKey, toInt } from '../../lib/jalali';
import { Exam, Session } from '../../types';
import { uid } from '../../lib/storage';
import { playSound, triggerHaptic } from '../../lib/audio';
import { Subject3DIcon } from '../common/Subject3DIcon';
import achievementTrophyImg from '../../assets/illustrations/achievement-trophy.jpg';

interface SimulatorViewProps {
  onSaveExam: (exam: Exam, session: Session) => void;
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

  const [isActive, setIsActive] = useState(false);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [wrong, setWrong] = useState(0);
  const [blank, setBlank] = useState(30);
  const [isFinished, setIsFinished] = useState(false);
  const [, setFinishedExam] = useState<Exam | null>(null);

  useEffect(() => {
    let interval: any = null;
    if (isActive && remainingSeconds > 0) {
      interval = setInterval(() => {
        setRemainingSeconds((prev) => {
          if (prev <= 1) {
            handleCompleteSimulation(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isActive, remainingSeconds]);

  const handleStart = (e: React.FormEvent) => {
    e.preventDefault();
    const totalSecs = Math.max(1, allocatedMinutes * 60);
    setRemainingSeconds(totalSecs);
    setCorrect(0);
    setWrong(0);
    setBlank(questionCount);
    setIsActive(true);
    setIsFinished(false);
    setFinishedExam(null);
    playSound('start', soundEnabled);
    triggerHaptic(30, vibrationEnabled);
  };

  const currentPercent = calcKonkoorPercent(correct, wrong, blank);

  const handleCompleteSimulation = (autoDueToTime = false) => {
    setIsActive(false);
    setIsFinished(true);

    const now = Date.now();
    const day = studyDayKey();
    const durationMins = Math.max(1, Math.round((allocatedMinutes * 60 - remainingSeconds) / 60));

    const exam: Exam = {
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      subject,
      day,
      correct,
      wrong,
      blank,
      duration: durationMins,
      percent: currentPercent,
      note: `شبیه‌ساز زمان‌دار کنکور (${questionCount} سوال)`,
    };

    const session: Session = {
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      subject,
      seconds: durationMins * 60,
      correct,
      wrong,
      blank,
      note: `آزمون شبیه‌ساز ${questionCount} تستی`,
      day,
      type: 'تست سنجشی و زمان‌دار',
    };

    setFinishedExam(exam);
    onSaveExam(exam, session);

    if (autoDueToTime) {
      playSound('wrong', soundEnabled);
    } else {
      playSound('finish', soundEnabled);
    }
  };

  const handleReset = () => {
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
        <span className="inline-block text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5] mb-0.5">
          سنجش زمان‌دار
        </span>
        <h1 className="text-xl sm:text-2xl font-black text-[#141619] dark:text-[#F3F4F6]">
          شبیه‌ساز آزمون کنکور
        </h1>
        <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-0.5">
          تمرین در شرایط زمانی واقعی با محاسبه لحظه‌ای درصد و نمره منفی
        </p>
      </div>

      {!isActive && !isFinished ? (
        <div className="editorial-card p-5 sm:p-6 max-w-xl mx-auto space-y-5">
          <div className="flex items-center gap-3 pb-3 border-b border-[var(--border-hairline)]">
            <div className="w-10 h-10 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Hourglass className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-sm text-[#141619] dark:text-[#F3F4F6]">
                تنظیمات پارت شبیه‌ساز
              </h2>
              <p className="text-xs text-[#767C86] dark:text-[#8E95A2]">
                درس، تعداد سوالات و زمان مجاز را مشخص کنید.
              </p>
            </div>
          </div>

          <form onSubmit={handleStart} className="space-y-4 text-xs">
            <div>
              <label className="block font-bold text-[#4B515A] dark:text-[#B4BAC4] mb-1.5">
                درس آزمون
              </label>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-bold focus:outline-none focus:border-[#2557D6]"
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
              <div>
                <label className="block font-bold text-[#4B515A] dark:text-[#B4BAC4] mb-1.5">
                  تعداد سوالات
                </label>
                <input
                  type="number"
                  min="5"
                  max="100"
                  value={questionCount}
                  onChange={(e) => setQuestionCount(toInt(e.target.value, 30))}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-mono text-center font-bold focus:outline-none focus:border-[#2557D6]"
                  dir="ltr"
                />
              </div>

              <div>
                <label className="block font-bold text-[#4B515A] dark:text-[#B4BAC4] mb-1.5">
                  زمان مجاز (دقیقه)
                </label>
                <input
                  type="number"
                  min="1"
                  max="240"
                  value={allocatedMinutes}
                  onChange={(e) => setAllocatedMinutes(toInt(e.target.value, 35))}
                  className="w-full h-11 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#202328] text-[#141619] dark:text-[#F3F4F6] font-mono text-center font-bold focus:outline-none focus:border-[#2557D6]"
                  dir="ltr"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full h-11 rounded-xl neu-btn-primary font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>شروع شبیه‌ساز زمان‌دار</span>
            </button>
          </form>
        </div>
      ) : isActive ? (
        <div className="editorial-card p-5 sm:p-7 max-w-xl mx-auto space-y-5">
          <div className="flex items-center justify-between pb-3.5 border-b border-[var(--border-hairline)]">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] flex items-center justify-center">
                <Subject3DIcon subject={subject} size="sm" />
              </div>
              <div>
                <span className="font-extrabold text-sm text-[#141619] dark:text-[#F3F4F6] block">
                  {getSubject(subject).name} — {faNum(questionCount)} سوال
                </span>
                <span className="text-[11px] text-[#2557D6] dark:text-[#5B8AF5] font-bold">
                  {getSubject(subject).categoryLabel || 'درس'}
                </span>
              </div>
            </div>
            <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/12 text-amber-600 dark:text-amber-400">
              در حال اجرا
            </span>
          </div>

          {/* Countdown Display */}
          <div className="text-center py-6 px-4 editorial-card-subtle">
            <span className="text-[11px] text-[#767C86] dark:text-[#8E95A2] font-bold block mb-1">
              زمان باقی‌مانده
            </span>
            <span
              className={`font-black text-5xl font-mono tracking-tight tabular-nums ${
                remainingSeconds < 300
                  ? 'text-rose-600 dark:text-rose-400 animate-pulse'
                  : 'text-[#141619] dark:text-[#F3F4F6]'
              }`}
              dir="ltr"
            >
              {fmtClock(remainingSeconds)}
            </span>

            <div className="w-full h-2 rounded-full bg-black/5 dark:bg-white/10 overflow-hidden mt-4">
              <div
                className="h-full bg-amber-500 transition-all duration-300"
                style={{ width: `${progressFraction * 100}%` }}
              />
            </div>
          </div>

          {/* Live Answer Counts */}
          <div className="space-y-3">
            <h3 className="text-xs font-extrabold text-[#4B515A] dark:text-[#B4BAC4]">
              پاسخنامه زنده
            </h3>

            <div className="grid grid-cols-3 gap-2.5 text-center text-xs">
              <div className="p-3 rounded-xl border border-[#2557D6]/25 bg-[#2557D6]/8 dark:bg-[#5B8AF5]/12">
                <span className="block font-bold text-[#2557D6] dark:text-[#93B4FF] mb-1">
                  درست
                </span>
                <input
                  type="number"
                  min="0"
                  max={questionCount}
                  value={correct}
                  onChange={(e) => {
                    const c = toInt(e.target.value, 0);
                    setCorrect(c);
                    setBlank(Math.max(0, questionCount - c - wrong));
                  }}
                  className="w-full text-center font-mono font-black text-lg bg-transparent text-[#2557D6] dark:text-[#93B4FF] focus:outline-none tabular-nums"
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
                  onChange={(e) => {
                    const w = toInt(e.target.value, 0);
                    setWrong(w);
                    setBlank(Math.max(0, questionCount - correct - w));
                  }}
                  className="w-full text-center font-mono font-black text-lg bg-transparent text-rose-600 dark:text-rose-400 focus:outline-none tabular-nums"
                  dir="ltr"
                />
              </div>

              <div className="p-3 rounded-xl editorial-card-subtle">
                <span className="block font-bold text-[#767C86] dark:text-[#8E95A2] mb-1">نزده</span>
                <span className="font-mono font-black text-lg text-[#141619] dark:text-[#F3F4F6] block tabular-nums">
                  {faNum(blank)}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl editorial-card-subtle flex items-center justify-between text-xs">
              <span className="font-bold text-[#4B515A] dark:text-[#B4BAC4]">
                درصد لحظه‌ای با نمره منفی:
              </span>
              <span className="text-xl font-black font-mono text-[#2557D6] dark:text-[#5B8AF5] tabular-nums">
                {fmtPercent(currentPercent)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => handleCompleteSimulation(false)}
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
          <div className="w-28 h-28 rounded-2xl overflow-hidden border border-[var(--border-hairline)] mx-auto bg-[#F7F7F5] dark:bg-[#202328]">
            <img
              src={achievementTrophyImg}
              alt="پایان آزمون شبیه‌ساز"
              className="w-full h-full object-cover dark:brightness-95"
            />
          </div>

          <div>
            <h2 className="text-lg font-black text-[#141619] dark:text-[#F3F4F6]">
              آزمون شبیه‌ساز با موفقیت ثبت شد!
            </h2>
            <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-1">
              کارنامه و جلسه مطالعه به‌صورت خودکار در سوابق شما ثبت گردید.
            </p>
          </div>

          <div className="p-4 rounded-2xl editorial-card-subtle grid grid-cols-4 gap-2 text-center text-xs">
            <div>
              <span className="block text-[#767C86] dark:text-[#8E95A2] text-[10.5px]">درست</span>
              <span className="font-mono font-bold text-[#0F9D68] dark:text-[#22C58B] text-lg tabular-nums">
                {faNum(correct)}
              </span>
            </div>
            <div>
              <span className="block text-[#767C86] dark:text-[#8E95A2] text-[10.5px]">غلط</span>
              <span className="font-mono font-bold text-rose-600 dark:text-rose-400 text-lg tabular-nums">
                {faNum(wrong)}
              </span>
            </div>
            <div>
              <span className="block text-[#767C86] dark:text-[#8E95A2] text-[10.5px]">نزده</span>
              <span className="font-mono font-bold text-[#767C86] dark:text-[#8E95A2] text-lg tabular-nums">
                {faNum(blank)}
              </span>
            </div>
            <div>
              <span className="block text-[#767C86] dark:text-[#8E95A2] text-[10.5px]">درصد</span>
              <span className="font-mono font-black text-[#2557D6] dark:text-[#5B8AF5] text-lg tabular-nums">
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
