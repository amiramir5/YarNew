import React, {useState} from 'react';
import {Check, Copy, Printer} from 'lucide-react';
import type {DailyPlan, Session} from '../../types';
import {formatPersianDate, getWeekDays, normalizeStudyDay, fmtClock, faNum} from '../../lib/jalali';
import {uid} from '../../lib/storage';
import {getSubject} from '../../lib/constants';

export function WeeklyPlanSheet({day,plans,sessions,onSave}:{day:string;plans:DailyPlan[];sessions:Session[];onSave:(plan:DailyPlan)=>void}) {
  const [copied,setCopied]=useState(false);
  const days=getWeekDays(day);
  const report=days.map(date=>{
    const parts=sessions.filter(s=>!s.deleted_at && normalizeStudyDay(s.day)===date.iso).sort((a,b)=>a.created_at-b.created_at);
    return `${formatPersianDate(date.iso,'long')}\n${parts.map((s,i)=>`${faNum(i+1)}. ${getSubject(s.subject).name} | ${[s.chapter,s.goftar,s.note].filter(Boolean).join(' · ')} | ${fmtClock(s.seconds)}`).join('\n') || 'مطالعه‌ای ثبت نشده'}\nجمع: ${fmtClock(parts.reduce((sum,s)=>sum+s.seconds,0))}`;
  }).join('\n\n');
  return <section className="editorial-card p-3 sm:p-4 space-y-4 weekly-plan-print" aria-label="برنامهٔ تایپ‌شدهٔ هفتگی">
    <header className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">برگهٔ هفتگی من</h2><div className="flex gap-2"><button type="button" className="yar-surface rounded-xl p-3 text-xs flex gap-2" onClick={async()=>{try{await navigator.clipboard.writeText(report);setCopied(true);}catch{setCopied(false);}}}>{copied?<Check size={16}/>:<Copy size={16}/>} گزارش پارت‌ها</button><button type="button" onClick={()=>window.print()} className="yar-surface rounded-xl p-3 text-xs flex gap-2"><Printer size={16}/> چاپ / PDF</button></div></header>
    <p className="text-xs text-[var(--ink-muted)] print:hidden">هر خانه را مستقیم ویرایش کن؛ با خروج از خانه ذخیره می‌شود. پارت‌های اضافی قبلی هم حفظ می‌شوند.</p>
    <div className="overflow-x-auto"><table className="weekly-paper w-full min-w-[780px] table-fixed border-collapse text-xs"><thead><tr><th className="w-14">پارت</th>{days.map(date=><th key={date.iso}>{formatPersianDate(date.iso,'weekday')}<small className="block font-normal mt-1">{formatPersianDate(date.iso,'short')}</small></th>)}</tr></thead><tbody>
      {Array.from({length:Math.max(7,...days.map(date=>plans.find(p=>!p.deleted_at && normalizeStudyDay(p.day)===date.iso)?.items.length || 0))},(_,index)=><tr key={index}><th>{faNum(index+1)}</th>{days.map(date=>{
        const existing=plans.find(p=>!p.deleted_at && normalizeStudyDay(p.day)===date.iso);
        const item=existing?.items[index];
        return <td key={date.iso}><textarea key={`${existing?.id || date.iso}-${item?.id || index}-${item?.text || ''}`} aria-label={`پارت ${index+1} ${formatPersianDate(date.iso,'weekday')}`} defaultValue={item?.text || ''} rows={3} className="w-full resize-y bg-transparent p-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] leading-6" onBlur={e=>{
          const text=e.target.value.trim();if(text===(item?.text || ''))return;
          const now=Date.now();const plan:DailyPlan=existing || {id:uid(),day:date.iso,wake_time:'',items:[],created_at:now,updated_at:now,device_id:'client',deleted_at:null};
          const items=plan.items.map(i=>({...i}));while(items.length<=index)items.push({id:uid(),text:'',done:false});items[index]={...items[index],text};onSave({...plan,items,updated_at:now});
        }}/><span className="hidden print:block whitespace-pre-wrap">{item?.text}</span></td>;
      })}</tr>)}
    </tbody></table></div>
    <details className="text-xs leading-7"><summary className="cursor-pointer font-bold">گزارش مطالعهٔ واقعی هفته</summary><pre className="whitespace-pre-wrap font-[inherit] mt-3">{report}</pre></details>
  </section>;
}
