import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Clock } from 'lucide-react';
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
  const [hour,setHour]=useState(h);
  const [minute,setMinute]=useState(m);
  React.useLayoutEffect(()=>{if(isOpen){setHour(h);setMinute(m)}},[isOpen,h,m]);

  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);
  React.useLayoutEffect(()=>{
    if(!isOpen)return;
    panelRef.current?.querySelectorAll<HTMLElement>('.max-h-48').forEach((list,i)=>{
      const item=list.children[i===0?h:m] as HTMLElement;
      if (!item) return;
      list.scrollTop=item.offsetTop-(list.clientHeight-item.offsetHeight)/2;
    });
  },[isOpen,h,m,panelRef]);

  if (!isOpen) return null;

  const handleSave = () => {
    const formatted = `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
    onSave(formatted);
    onClose();
  };

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes = Array.from({ length: 60 }, (_, i) => i);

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

        {/* Big Preview */}
        <div className="text-center py-4 px-6 bg-[var(--bg-subtle)] rounded-2xl border border-[var(--border-hairline)] mb-6">
          <span className="text-3xl font-black tracking-wider font-mono text-[var(--accent-ink)]" dir="ltr">
            {faNum(String(hour).padStart(2, '0'))}:{faNum(String(minute).padStart(2, '0'))}
          </span>
          <span className="block text-xs text-[var(--ink-muted)] mt-1">{hint}</span>
        </div>

        {/* Quick Stepper Wheels */}
        <div dir="ltr" className="grid grid-cols-2 gap-4 mb-6">
          {/* Hour Selector */}
          <div>
            <label className="block text-xs font-bold text-[var(--ink-secondary)] mb-2 text-center">
              ساعت
            </label>
            <div className="max-h-48 overflow-y-auto rounded-xl border border-[var(--border-hairline)] p-1 space-y-1">
              {hours.map((h) => (
                <button
                  key={h}
                  aria-pressed={hour===h}
                  aria-label={`ساعت ${faNum(h)}`}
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
                  aria-pressed={minute===m}
                  aria-label={`${faNum(m)} دقیقه`}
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
            onClick={handleSave}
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
