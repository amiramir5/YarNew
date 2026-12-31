import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Clock } from 'lucide-react';
import { ClockEditor } from './ClockEditor';
import { faNum } from '../../lib/jalali';
import { useModalA11y } from '../../hooks/useModalA11y';

interface TimeWheelModalProps {
  isOpen: boolean;
  initialTime?: string; // HH:mm
  title?: string;
  hint?: string;
  allowClear?: boolean;
  onClose: () => void;
  onSave: (timeStr: string) => void;
}

export const TimeWheelModal: React.FC<TimeWheelModalProps> = ({
  isOpen,
  initialTime = '05:00',
  title = 'انتخاب ساعت بیدارباش',
  hint = 'ساعت هدف در برنامه · بدون تنظیم زنگ گوشی',
  allowClear = false,
  onClose,
  onSave,
}) => {
  const [h,m]=(/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(initialTime)?initialTime:'05:00').split(':').map(Number);
  const initial = [h,m].map(n=>String(n).padStart(2,'0')).join(':');
  const [formatted,setTime]=useState(initial);
  React.useLayoutEffect(()=>{if(isOpen)setTime(initial)},[isOpen,initial]);
  const valid = /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(formatted);
  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  if (!isOpen) return null;

  const handleSave = () => {
    if(!valid)return;
    onSave(formatted);
    onClose();
  };

  return createPortal(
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
        className="rn-modal-panel planner-dialog wake-dialog relative z-10 w-full max-w-sm p-4 sm:p-6 outline-none max-h-[90dvh] overflow-y-auto"
      >
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-ink)]">
              <Clock className="w-5 h-5" />
            </div>
            <h3 id="time-wheel-title" className="font-bold text-sm text-[var(--ink-primary)]">
              {title}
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

        <ClockEditor label={title} value={formatted} change={setTime}/>
        <p className="text-center text-xs my-4 text-[var(--ink-secondary)]">{valid ? hint : 'ساعت را به شکل ۲۴ ساعته وارد کن.'}</p>
        {allowClear && <button type="button" className="mb-2 w-full min-h-11 text-sm" onClick={()=>{onSave('');onClose()}}>پاک کردن ساعت</button>}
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
            disabled={!valid} onClick={handleSave}
            className="flex-1 py-2.5 rounded-xl bg-[var(--accent)] text-[var(--accent-on-solid)] text-xs font-bold shadow-md hover:bg-[var(--accent-hover)] transition-colors"
          >
            ذخیره ساعت
          </button>
        </div>
      </div>
    </div>, document.body
  );
};

export function TimeField({label,value,initial,onChange,hint,children}:{label:string;value?:string;initial:string;onChange:(time:string)=>void;hint:string;children?:React.ReactNode}) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="day-time-field" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <span>{children || <Clock aria-hidden size={17}/>} {label}</span>
      <bdi dir="ltr">{value?faNum(value):'––:––'}</bdi>
    </button>
    <TimeWheelModal isOpen={open} title={label} hint={hint} initialTime={value||initial} allowClear={!!value} onClose={()=>setOpen(false)} onSave={onChange}/>
  </>;
}
