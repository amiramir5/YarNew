import React, { useState } from 'react';
import { X, Clock } from 'lucide-react';
import { faNum } from '../../lib/jalali';
import { useModalA11y } from '../../hooks/useModalA11y';

interface TimeWheelModalProps {
  isOpen: boolean;
  initialTime?: string; // HH:mm
  onClose: () => void;
  onSave: (timeStr: string) => void;
}

export const TimeWheelModal: React.FC<TimeWheelModalProps> = ({
  isOpen,
  initialTime = '06:00',
  onClose,
  onSave,
}) => {
  const [hour, setHour] = useState(() => {
    const parts = (initialTime || '06:00').split(':');
    return parseInt(parts[0], 10) || 6;
  });
  const [minute, setMinute] = useState(() => {
    const parts = (initialTime || '06:00').split(':');
    return parseInt(parts[1], 10) || 0;
  });

  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  if (!isOpen) return null;

  const handleSave = () => {
    const formatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    onSave(formatted);
    onClose();
  };

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 12 }, (_, i) => i * 5); // 5 min steps

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="time-wheel-title"
      className="rn-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div className="rn-modal-backdrop fixed inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />

      <div
        ref={panelRef}
        tabIndex={-1}
        className="rn-modal-panel relative z-10 w-full max-w-sm bg-[var(--bg-surface)] rounded-3xl p-6 shadow-2xl border border-[var(--border-hairline)] outline-none max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <Clock className="w-5 h-5" />
            </div>
            <h3 id="time-wheel-title" className="font-bold text-sm text-[var(--ink-primary)]">
              انتخاب ساعت بیدارباش
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="p-1 rounded-lg text-[var(--ink-muted)] hover:bg-[var(--bg-hover)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Big Preview */}
        <div className="text-center py-4 px-6 bg-[var(--bg-subtle)] rounded-2xl border border-[var(--border-hairline)] mb-6">
          <span className="text-3xl font-black tracking-wider font-mono text-[var(--accent-ink)]" dir="ltr">
            {faNum(String(hour).padStart(2, '0'))}:{faNum(String(minute).padStart(2, '0'))}
          </span>
          <span className="block text-xs text-[var(--ink-muted)] mt-1">صبحگاهی</span>
        </div>

        {/* Quick Stepper Wheels */}
        <div className="grid grid-cols-2 gap-4 mb-6">
          {/* Hour Selector */}
          <div>
            <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-2 text-center">
              ساعت (۰ تا ۲۳)
            </label>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--border-hairline)] p-1 space-y-1">
              {hours.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setHour(h)}
                  className={`w-full py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${
                    hour === h
                      ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {faNum(String(h).padStart(2, '0'))}
                </button>
              ))}
            </div>
          </div>

          {/* Minute Selector */}
          <div>
            <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-2 text-center">
              دقیقه
            </label>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--border-hairline)] p-1 space-y-1">
              {minutes.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMinute(m)}
                  className={`w-full py-1.5 rounded-lg text-xs font-mono font-bold transition-colors ${
                    minute === m
                      ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] shadow-xs'
                      : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  {faNum(String(m).padStart(2, '0'))}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border border-[var(--border-hairline)] text-xs font-bold text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            انصراف
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-on-solid)] text-xs font-bold shadow-md hover:bg-[var(--accent-hover)] transition-colors"
          >
            ذخیره ساعت
          </button>
        </div>
      </div>
    </div>
  );
};
