import React, { useState } from 'react';
import { MoonStar, Sunrise } from 'lucide-react';
import { useModalA11y } from '../../hooks/useModalA11y';
import { readDays, saveDay } from '../../lib/checkins';
import { sleepMinutes } from '../../lib/rhythm';
import { faNum } from '../../lib/jalali';

export function SleepPrompt({day, close, onWake}: {day:string; close:()=>void; onWake:(wake:string)=>boolean}) {
  const panel = useModalA11y(true, close);
  const [times,setTimes] = useState(() => readDays()[day] || {});
  const [error,setError] = useState('');
  const minutes = sleepMinutes(times);
  return <div className="rn-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40" dir="rtl">
    <div ref={panel} role="dialog" aria-modal="true" aria-labelledby="sleep-title" className="rn-modal-panel planner-dialog w-full max-w-sm p-5 max-h-[90dvh] overflow-auto">
      <h2 id="sleep-title" className="text-base font-black">دیشب چقدر خوابیدی؟</h2>
      <form className="mt-4" onSubmit={e=>{
        e.preventDefault();
        if (!minutes || !times.wake) return;
        if (!saveDay(day,{...readDays()[day],bed:times.bed,wake:times.wake})) return setError('ذخیره نشد؛ فضای دستگاه را بررسی کن.');
        window.dispatchEvent(new Event('yar-sleep-saved'));
        if (!onWake(times.wake)) return setError('خواب ذخیره شد؛ ساعت بیداری در برنامه ثبت نشد.');
        close();
      }}>
        <div className="grid grid-cols-2 gap-3">
          {(['bed','wake'] as const).map(k=><label key={k} className="min-w-0 text-xs font-bold">
            <span className="flex items-center gap-1.5 mb-2">{k==='bed'?<MoonStar size={16}/>:<Sunrise size={16}/>}{k==='bed'?'خواب دیشب':'بیداری امروز'}</span>
            <input required type="time" dir="ltr" className="yar-input w-full min-w-0 rounded-xl h-12 text-base" value={times[k]||''} onChange={e=>{setError('');setTimes({...times,[k]:e.target.value});}}/>
          </label>)}
        </div>
        <p role="status" className="my-3 text-xs min-h-5">{error || (minutes ? `${faNum(Math.floor(minutes/60))} ساعت و ${faNum(minutes%60)} دقیقه خواب` : times.bed && times.wake ? 'ساعت خواب و بیداری یکسان است.' : '')}</p>
        <div className="flex gap-3"><button type="submit" disabled={!minutes} className="planner-primary-btn flex-1 disabled:opacity-50">ثبت خواب</button><button className="min-h-11 px-2 text-xs font-bold" type="button" onClick={close}>امروز رد کن</button></div>
      </form>
    </div>
  </div>;
}
