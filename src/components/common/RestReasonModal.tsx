import React, { useEffect, useState } from 'react';
import { Coffee, X } from 'lucide-react';
import { formatRestClock } from '../../lib/studyTimeline';

interface RestReasonModalProps {
  isOpen: boolean;
  options: string[];
  restStartedAt: number | null;
  onSelect: (reason: string) => void;
  onSkip: () => void;
  onClose: () => void;
}

export const RestReasonModal: React.FC<RestReasonModalProps> = ({
  isOpen,
  options,
  restStartedAt,
  onSelect,
  onSkip,
  onClose,
}) => {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!isOpen) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const duration = restStartedAt && restStartedAt > 0 ? Math.max(0, now - restStartedAt) : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rest-reason-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      dir="rtl"
    >
      <div className="w-full max-w-md space-y-4 rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 text-right shadow-2xl sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <Coffee className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h3 id="rest-reason-title" className="text-base font-black text-[var(--ink-primary)]">
                دلیل توقف مطالعه چی بود؟
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-[var(--ink-secondary)]">
                {duration > 0
                  ? <>مدت استراحت: <bdi dir="ltr" className="font-black tabular-nums text-[var(--ink-primary)]">{formatRestClock(duration)}</bdi></>
                  : 'برای شروع دوباره، دلیل توقف را انتخاب کن.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="grid size-9 shrink-0 place-items-center rounded-xl text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {options.map((reason) => (
            <button
              key={reason}
              type="button"
              onClick={() => onSelect(reason)}
              className="min-h-11 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-3 py-2.5 text-sm font-bold text-[var(--ink-primary)] transition-colors hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)] active:scale-[0.98]"
            >
              {reason}
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-hairline)] pt-3">
          <p className="text-[11px] leading-relaxed text-[var(--ink-muted)]">
            می‌توانی گزینه‌ها را در تنظیمات تغییر بدهی.
          </p>
          <button
            type="button"
            onClick={onSkip}
            className="shrink-0 rounded-xl border border-[var(--border-strong)] px-3 py-2 text-xs font-bold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
          >
            بدون پاسخ و ادامه
          </button>
        </div>
      </div>
    </div>
  );
};
