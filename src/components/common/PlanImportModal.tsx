import React, { useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import {
  X,
  Camera,
  Loader2,
  Sparkles,
  CalendarDays,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  ImagePlus,
} from 'lucide-react';
import { DailyPlan, ImportedPlanDay, ProgressEntry, Session } from '../../types';
import { latestSubjectProgress } from '../../lib/studyWorkflow';
import { getSubject } from '../../lib/constants';
import { compressImage, shrinkImageDataUrl } from '../../lib/imageUtils';
import { parsePlanFromImage, isAiKeyConfigured } from '../../lib/ai';
import { getWeekDays, studyDayKey, formatPersianDate, normalizeStudyDay } from '../../lib/jalali';
import { useModalA11y } from '../../hooks/useModalA11y';

interface PlanImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  plans: DailyPlan[];
  progressList?: ProgressEntry[];
  sessions?: Session[];
  onApply: (days: ImportedPlanDay[]) => void;
}

export const PlanImportModal: React.FC<PlanImportModalProps> = ({
  isOpen,
  onClose,
  plans,
  progressList = [],
  sessions = [],
  onApply,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const requestVersion = useRef(0);
  const [imageData, setImageData] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [error, setError] = useState('');
  const [parsedDays, setParsedDays] = useState<ImportedPlanDay[]>([]);
  const [selected, setSelected] = useState<Record<string, boolean>>({});
  const [title, setTitle] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [targetWeek, setTargetWeek] = useState(() => getWeekDays(studyDayKey())[0].iso);

  const reset = () => {
    requestVersion.current++;
    setImageData('');
    setError('');
    setParsedDays([]);
    setSelected({});
    setTitle('');
    setWarnings([]);
    setReviewed(false);
    setIsProcessing(false);
    setIsParsing(false);
  };

  const close = () => {
    reset();
    onClose();
  };

  const panelRef = useModalA11y<HTMLDivElement>(isOpen, close);

  if (!isOpen) return null;

  const weekStart = getWeekDays(targetWeek)[0].iso;
  const weekEnd = getWeekDays(targetWeek)[6].iso;

  const handlePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('فقط عکس برنامه را انتخاب کن.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setError('حجم عکس باید کمتر از ۲۰ مگابایت باشد.');
      return;
    }
    const version = ++requestVersion.current;
    setIsParsing(false);
    setIsProcessing(true);
    setError('');
    setParsedDays([]);
    try {
       const compressed = await compressImage(file, 2400, 0.92);
      // Text in a planner needs to stay legible for the vision model. This
      // larger cap is only for the AI request, not for localStorage.
       const optimized = await shrinkImageDataUrl(compressed, 2_000_000);
      if (version !== requestVersion.current) return;
      setImageData(optimized);
    } catch {
      if (version === requestVersion.current) setError('خواندن عکس ممکن نشد. یک عکس واضح‌تر انتخاب کن.');
    } finally {
      if (version === requestVersion.current) setIsProcessing(false);
    }
  };

  const handleParse = async () => {
    if (!imageData || isParsing) return;
    if (!isAiKeyConfigured()) {
      setError('برای خواندن برنامه از عکس، اول کلید هوش مصنوعی را در تنظیمات وارد کن.');
      return;
    }
    setIsParsing(true);
    const version = ++requestVersion.current;
    setError('');
    try {
      const result = await parsePlanFromImage(imageData, { weekStart });
      if (version !== requestVersion.current) return;
      if (!result.days.length) {
        setError('هیچ برنامه‌ای در عکس پیدا نشد. یک عکس واضح‌تر یا نزدیک‌تر بگیر.');
        return;
      }
      setParsedDays(result.days);
      setWarnings(result.warnings || []);
      setReviewed(false);
      setTitle(result.title || '');
      const sel: Record<string, boolean> = {};
      result.days.forEach((d) => {
        sel[d.day] = true;
      });
      setSelected(sel);
    } catch (err: any) {
      if (version === requestVersion.current) setError(err?.message || 'خواندن برنامه از عکس ناموفق بود.');
    } finally {
      if (version === requestVersion.current) setIsParsing(false);
    }
  };

  const toggleDay = (day: string) => {
    setSelected((prev) => ({ ...prev, [day]: !prev[day] }));
  };

  const removeItem = (day: string, index: number) => {
    setParsedDays((prev) =>
      prev.map((d) =>
        d.day === day ? { ...d, items: d.items.filter((_, i) => i !== index) } : d
      )
    );
  };

  const handleApply = () => {
    if (!reviewed) { setError('ابتدا رونویسی را با عکس مقایسه و تأیید کن.'); return; }
    const chosen = parsedDays
      .filter((d) => selected[d.day])
      .map((d) => ({ ...d, day: normalizeStudyDay(d.day), items: d.items.map(item => item.trim()).filter(Boolean) }))
      .filter((d) => d.day >= weekStart && d.day <= weekEnd && d.items.length);
    if (!chosen.length) {
      setError('حداقل یک روز با برنامه انتخاب کن.');
      return;
    }
    onApply(chosen);
    reset();
  };

  const existingDaySet = new Set(
    plans.filter((p) => !p.deleted_at).map((p) => normalizeStudyDay(p.day))
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-import-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="rn-modal-backdrop fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={close} />

      <div
        ref={panelRef}
        tabIndex={-1}
        className="rn-modal-panel relative z-10 w-full max-w-2xl bg-white dark:bg-[#191B1F] rounded-3xl p-4 sm:p-6 shadow-2xl border border-[var(--border-hairline)] outline-none max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)] flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <div>
              <h2 id="plan-import-title" className="text-sm font-black text-[var(--ink-primary)]">ثبت برنامه از عکس</h2>
              <p className="text-[11px] text-[var(--ink-muted)]">
                ۱. انتخاب عکس ← ۲. رونویسی و بازبینی ← ۳. تأیید و ثبت
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={close}
            className="w-8 h-8 rounded-xl flex items-center justify-center hover:bg-[var(--bg-subtle)] cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] p-3 space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePick}
            className="hidden"
          />
          <label className="block text-xs font-bold">تاریخ هفتهٔ برنامه
            <input type="date" value={targetWeek} onChange={e => { if(e.target.value) { requestVersion.current++; setIsParsing(false); setIsProcessing(false); setTargetWeek(e.target.value); setParsedDays([]); } }} className="block mt-2 w-full p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)]" />
          </label>

          {!imageData ? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isProcessing}
              className="w-full min-h-40 rounded-2xl border-2 border-dashed border-[var(--border-hairline)] bg-[var(--bg-surface)] flex flex-col items-center justify-center gap-2 cursor-pointer hover:border-[var(--accent)] transition-colors disabled:opacity-60"
            >
              {isProcessing ? (
                <Loader2 className="w-7 h-7 animate-spin text-[var(--accent-ink)]" />
              ) : (
                <ImagePlus className="w-8 h-8 text-[var(--accent-ink)]" />
              )}
              <span className="text-xs font-bold text-[var(--ink-primary)]">
                 {isProcessing ? 'در حال آماده‌سازی عکس…' : 'انتخاب عکس برنامه از گالری یا فایل‌ها'}
              </span>
              <span className="text-[10px] text-[var(--ink-muted)]">
                {formatPersianDate(weekStart, 'short')} تا {formatPersianDate(weekEnd, 'short')}
              </span>
            </button>
          ) : (
            <div className="space-y-2">
              <div className="relative rounded-2xl overflow-hidden border border-[var(--border-hairline)] bg-black/5">
                <img src={imageData} alt="برنامه" className="w-full max-h-64 object-contain mx-auto" />
                <button
                  type="button"
                  onClick={() => {
                    requestVersion.current++;
                    setIsParsing(false);
                    setImageData('');
                    setParsedDays([]);
                    setError('');
                  }}
                  className="absolute top-2 left-2 w-8 h-8 rounded-xl bg-black/60 text-white flex items-center justify-center cursor-pointer"
                  aria-label="حذف عکس"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 px-3 rounded-xl yar-surface text-[11px] font-bold cursor-pointer"
                >
                  تغییر عکس
                </button>
                <button
                  type="button"
                  onClick={handleParse}
                  disabled={isParsing}
                  className="flex-1 h-9 rounded-xl neu-btn-primary text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {isParsing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  {isParsing ? 'در حال رونویسی خانه‌های عکس…' : 'فقط رونویسی همین عکس'}
                </button>
              </div>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200/70 dark:border-rose-900/50 p-2.5 text-[11px] text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {parsedDays.length > 0 && (
          <div className="mt-4 space-y-3">
            {warnings.length > 0 && <div role="alert" className="rounded-xl p-3 bg-amber-100 dark:bg-amber-950 text-xs leading-6">{warnings.map((warning,i) => <p key={i}>{warning}</p>)}</div>}
            <details className="yar-details rounded-xl border border-[var(--border-hairline)] p-3 text-xs leading-6"><summary className="font-bold py-0.5"><span className="yar-summary-main"><span>مرحلهٔ دوم · مقایسه با پیشرفت واقعی درس‌ها</span></span><span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span></summary><p className="text-[var(--ink-muted)]">این اطلاعات جدا از رونویسی است و هیچ پارت عکس را جایگزین نمی‌کند.</p>{latestSubjectProgress(progressList,sessions,studyDayKey()).map(entry => <p key={entry.subject} className="mt-2"><strong>{getSubject(entry.subject).name}</strong> · {entry.chapter} · {entry.note}</p>)}</details>
            <label className="flex items-start gap-3 rounded-xl border border-[var(--border-hairline)] p-3 text-xs leading-6"><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} className="mt-1" />رونویسی روزها و پارت‌ها را با عکس مقایسه کردم. فقط همین متن‌های تأییدشده ثبت شوند؛ پیشرفت درسی نباید متن عکس را تغییر دهد.</label>
            <p className="rounded-xl bg-[var(--accent-soft)] p-3 text-xs leading-6">پیش‌نویس قابل ویرایش است. نوشتهٔ نامطمئن را با عکس مقایسه کن؛ خواندن عکس و تطبیق با فهرست دروس تضمین بی‌خطا بودن نیست. فقط پس از تأیید تو ذخیره می‌شود.</p>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <CalendarDays className="w-4 h-4 text-[var(--accent-ink)]" />
                <h3 className="text-xs font-black text-[var(--ink-primary)]">
                  {title || 'برنامه استخراج‌شده'}
                </h3>
              </div>
              <span className="text-[10px] text-[var(--ink-muted)]">
                روزهای موردنظر را تیک بزن
              </span>
            </div>

            <div className="space-y-2 max-h-64 overflow-y-auto pl-1">
              {parsedDays.map((day) => {
                const isOn = !!selected[day.day];
                const exists = existingDaySet.has(day.day);
                return (
                  <div
                    key={day.day}
                    className={`rounded-2xl border p-2.5 space-y-1.5 transition-colors ${
                      isOn
                        ? 'border-[var(--accent)]/40 bg-[var(--accent-soft)]/40'
                        : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] opacity-70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleDay(day.day)}
                      className="w-full flex items-center justify-between gap-2 cursor-pointer text-right"
                    >
                      <span className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--ink-primary)]">
                        <CheckCircle2
                          className={`w-4 h-4 ${
                            isOn ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-muted)]'
                          }`}
                        />
                        {formatPersianDate(day.day, 'weekday')}
                        <span className="text-[9px] font-normal text-[var(--ink-muted)]" dir="ltr">
                          {day.day}
                        </span>
                        {exists && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300">
                            ادغام با برنامه فعلی
                          </span>
                        )}
                      </span>
                      <span className="text-[10px] text-[var(--ink-muted)]">
                        {day.wake_time ? `بیدارباش ${day.wake_time}` : 'ساعت بیداری در عکس مشخص نیست'}
                      </span>
                    </button>

                    <div className="space-y-1">
                      {day.items.map((item, idx) => (
                        <div
                          key={`${day.day}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-lg bg-[var(--bg-surface)] px-2 py-1"
                        >
                           <textarea aria-label={`ویرایش هدف ${idx + 1}`} value={item} onChange={e => setParsedDays(prev => prev.map(d => d.day === day.day ? {...d, items:d.items.map((text,i) => i === idx ? e.target.value : text)} : d))} rows={2} className="w-full min-w-0 bg-transparent text-xs text-[var(--ink-primary)] leading-6 resize-y p-2 rounded-lg border border-[var(--border-hairline)]" />
                          <button
                            type="button"
                            onClick={() => removeItem(day.day, idx)}
                            className="text-[var(--ink-muted)] hover:text-rose-500 cursor-pointer shrink-0"
                            aria-label="حذف هدف"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={close}
                className="h-9 px-3 rounded-xl yar-surface text-[11px] font-bold cursor-pointer"
              >
                انصراف
              </button>
              <button
                type="button"
                onClick={handleApply}
                className="flex-1 h-9 rounded-xl neu-btn-primary text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                 تأیید و ذخیرهٔ برنامهٔ هفتگی
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
