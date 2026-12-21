import React from 'react';
import { useModalA11y } from '../../hooks/useModalA11y';
import { fmtClock } from '../../lib/jalali';
import { getSubject } from '../../lib/constants';

export interface StaleTimerInfo {
  startedAt: number;
  accumulatedMs: number;
  elapsedSecs: number;
  savedElapsedSecs: number;
  subject: string;
  day: string;
  severe: boolean;
}

interface StaleTimerModalProps {
  info: StaleTimerInfo | null;
  selectedMinutes: string;
  onSelectedMinutesChange: (value: string) => void;
  onChoose: (mode: 'record' | 'continue' | 'keep') => void;
  onClose: () => void;
}

export const StaleTimerModal: React.FC<StaleTimerModalProps> = ({
  info,
  selectedMinutes,
  onSelectedMinutesChange,
  onChoose,
  onClose,
}) => {
  const panelRef = useModalA11y<HTMLDivElement>(Boolean(info), onClose, {
    initialFocusSelector: 'input[type="number"]',
  });

  if (!info) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="stale-timer-title"
      className="rn-modal-overlay fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
      dir="rtl"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="rn-modal-panel bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-3xl max-w-md w-full p-5 sm:p-6 text-right shadow-2xl space-y-4 outline-none max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 bg-amber-100 text-amber-600 dark:bg-amber-950 dark:text-amber-400">
            <span aria-hidden="true" className="text-lg">⏱️</span>
          </div>
          <div className="min-w-0">
            <h3 id="stale-timer-title" className="text-base font-black text-[var(--ink-primary)]">
              تایمر رهاشده پیدا شد
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] mt-1 leading-relaxed">
              تایمر از حدود <span className="font-black tabular-nums">{fmtClock(info.elapsedSecs)}</span> پیش روشن مانده بود.
              {info.severe
                ? ' این مدت بسیار طولانی است و احتمالاً یادت رفته تایمر را خاموش کنی؛ پس چیزی به‌طور خودکار ثبت نشد.'
                : ' قبل از ادامه مشخص کن چقدرش واقعی بوده تا زمانی از دست نرود.'}
            </p>
            <p className="text-[11px] text-[var(--ink-muted)] mt-1 leading-relaxed">
              زمان ذخیره‌شدهٔ قبل از بستن صفحه: <span className="font-bold tabular-nums">{fmtClock(info.savedElapsedSecs)}</span>
              {' · '}موضوع: {getSubject(info.subject).name}
            </p>
          </div>
        </div>

        <div className="space-y-2 pt-1">
          <label className="text-xs block">
            مدت دلخواه به دقیقه، برای ثبت کل زمان خالی بگذار
            <input
              type="number"
              min="1"
              value={selectedMinutes}
              onChange={(e) => onSelectedMinutesChange(e.target.value)}
              className="yar-surface w-full p-2 mt-1"
            />
          </label>
          <button
            type="button"
            onClick={() => onChoose('record')}
            className="w-full py-2.5 px-3 rounded-xl bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] font-extrabold text-xs transition-colors cursor-pointer"
          >
            ثبت زمان و پایان تایمر
          </button>
          <button
            type="button"
            onClick={() => onChoose('continue')}
            className="w-full py-2.5 px-3 rounded-xl border border-[var(--border-strong)] text-[var(--ink-primary)] hover:bg-[var(--bg-hover)] font-bold text-xs transition-colors cursor-pointer"
          >
            ادامهٔ شمارش از همان زمان
          </button>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 px-3 rounded-xl border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] font-bold text-xs transition-colors cursor-pointer"
          >
            نگه‌داشتن فقط زمان ذخیره‌شده ({fmtClock(info.savedElapsedSecs)})
          </button>
        </div>
      </div>
    </div>
  );
};
