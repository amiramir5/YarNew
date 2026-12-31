import React, { useState } from 'react';
import { MoonStar, Sunrise } from 'lucide-react';
import { useModalA11y } from '../../hooks/useModalA11y';
import { readDays, saveDay } from '../../lib/checkins';
import { clockMinutes, sleepMinutes } from '../../lib/rhythm';
import { addDays, faNum } from '../../lib/jalali';
import { ClockEditor } from './ClockEditor';

export function SleepPrompt({day, close, onWake}: {day:string; close:()=>void; onWake:(wake:string)=>boolean}) {
  const panel = useModalA11y<HTMLDivElement>(true, close);
  const [times,setTimes] = useState(() => {
    const days = readDays();
    const initial = (field:'bed'|'wake', fallback:string) => [days[day]?.[field], days[addDays(day,-1)]?.[field]].find(t=>Number.isFinite(clockMinutes(t))) || fallback;
    return {bed:initial('bed','23:00'),wake:initial('wake','07:00')};
  });
  const [error,setError] = useState('');
  const minutes = sleepMinutes(times);
  return <div className="rn-modal-overlay sleep-shade fixed inset-0 z-50 flex items-center justify-center p-3" dir="rtl">
    <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="sleep-title" className="rn-modal-panel sleep-card">
      <header>
        <svg viewBox="0 0 360 112" preserveAspectRatio="none" aria-hidden="true">
          <defs><linearGradient id="sleep-sky"><stop stopColor="#ffbd81"/><stop offset=".43" stopColor="#8275b3"/><stop offset="1" stopColor="#172b56"/></linearGradient></defs>
          <path fill="url(#sleep-sky)" d="M0 0H360V112H0Z"/>
          <circle cx="48" cy="80" r="20" fill="#fff1be"/>
          <path fill="#fff3cd" d="M313 16a15 15 0 1 0 17 19 16 16 0 0 1-17-19Z"/>
          <path stroke="#fff" strokeLinecap="round" strokeWidth="2" d="M280 22h.5M336 55h.5M255 45h.5M294 58h.5M196 12h.5M139 28h.5M96 44h.5M234 16v6m-3-3h6"/>
          <path fill="#544f88" d="M0 92Q55 68 116 89T242 76T360 65V112H0Z"/>
          <path fill="#293b67" d="M0 79Q39 99 90 95T181 88T292 82T360 68V112H0Z"/>
          <path fill="var(--bg-surface)" d="M0 95Q98 115 182 102T360 96V112H0Z"/>
        </svg>
        <h2 id="sleep-title">دیشب چقدر خوابیدی؟</h2>
      </header>
      <form onSubmit={e=>{
        e.preventDefault();
        if (!minutes || !times.wake) return;
        if (!saveDay(day,{...readDays()[day],bed:times.bed,wake:times.wake})) return setError('ذخیره نشد؛ فضای دستگاه را بررسی کن.');
        window.dispatchEvent(new Event('yar-sleep-saved'));
        if (!onWake(times.wake)) return setError('خواب ذخیره شد؛ ساعت بیداری در برنامه ثبت نشد.');
        close();
      }}>
        <div className="sleep-clocks">
          {(['bed','wake'] as const).map(k=>{
            const label=k==='bed'?'خواب دیشب':'بیداری امروز';
            return <div key={k}><span>{k==='bed'?<MoonStar size={17}/>:<Sunrise size={17}/>}{label}</span>
              <ClockEditor label={label} value={times[k]} change={time=>{setError('');setTimes(prev=>({...prev,[k]:time}));}}/>
            </div>;
          })}
        </div>
        <p className="sleep-help">زمان پیشنهادی را با فلش‌ها یا تایپ عدد تنظیم کن.</p>
        <p role="status">{error || (minutes ? `${minutes>=60?`${faNum(Math.floor(minutes/60))} ساعت`:''}${minutes>=60 && minutes%60?' و ':''}${minutes%60?`${faNum(minutes%60)} دقیقه`:''} خواب` : times.bed === times.wake ? 'ساعت خواب و بیداری یکسان است.' : 'ساعت را به شکل ۲۴ ساعته وارد کن.')}</p>
        <div className="flex gap-3"><button type="submit" disabled={!minutes} className="flex-1 disabled:opacity-50">ثبت خواب</button><button className="min-h-11 px-2 text-xs font-bold" type="button" onClick={close}>امروز رد کن</button></div>
      </form>
    </div>
  </div>;
}
