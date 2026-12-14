import React, {useEffect, useMemo, useState} from 'react';
import {Check, Copy, Printer} from 'lucide-react';
import type {DailyPlan, Session} from '../../types';
import {formatPersianDate, getWeekDays, normalizeStudyDay, fmtClock, faNum} from '../../lib/jalali';
import {uid} from '../../lib/storage';
import {getSubject} from '../../lib/constants';
import {flattenPlanItems, getPlansForDay, groupPlansByDay} from '../../lib/planMerge';

function emptyPlan(day: string): DailyPlan {
  const now = Date.now();
  return {
    id: uid(),
    day,
    wake_time: '',
    items: [],
    created_at: now,
    updated_at: now,
    device_id: 'client',
    deleted_at: null,
  };
}

export function WeeklyPlanSheet({day,plans,sessions,onSave}:{day:string;plans:DailyPlan[];sessions:Session[];onSave:(plan:DailyPlan)=>void}) {
  const [copied,setCopied]=useState(false);
  const days=useMemo(()=>getWeekDays(day),[day]);

  useEffect(()=>{
    if(!copied)return;
    const timer=window.setTimeout(()=>setCopied(false),2200);
    return ()=>window.clearTimeout(timer);
  },[copied]);

  // Index plans once instead of scanning the full plans array for every cell.
  const plansByDay=useMemo(()=>groupPlansByDay(plans),[plans]);
  const sessionsByDay=useMemo(()=>{
    const map=new Map<string,Session[]>();
    for(const session of sessions){
      if(!session || session.deleted_at)continue;
      const iso=normalizeStudyDay(session.day);
      if(!iso)continue;
      const list=map.get(iso);
      if(list)list.push(session);
      else map.set(iso,[session]);
    }
    for(const list of map.values()){
      list.sort((a,b)=>(a.created_at||0)-(b.created_at||0));
    }
    return map;
  },[sessions]);

  const columns=useMemo(()=>days.map(date=>{
    const dayPlans=getPlansForDay(plansByDay,date.iso);
    return {date,dayPlans,rows:flattenPlanItems(dayPlans)};
  }),[days,plansByDay]);

  const rowCount=useMemo(
    ()=>Math.max(7,...columns.map(column=>column.rows.length)),
    [columns]
  );

  const report=useMemo(()=>days.map(date=>{
    const parts=sessionsByDay.get(date.iso) || [];
    return `${formatPersianDate(date.iso,'long')}\n${parts.map((s,i)=>`${faNum(i+1)}. ${getSubject(s.subject).name} | ${[s.chapter,s.goftar,s.note].filter(Boolean).join(' · ')} | ${fmtClock(s.seconds)}`).join('\n') || 'مطالعه‌ای ثبت نشده'}\nجمع: ${fmtClock(parts.reduce((sum,s)=>sum+s.seconds,0))}`;
  }).join('\n\n'),[days,sessionsByDay]);

  const commitCell=(dateIso:string,rowIndex:number,rawText:string)=>{
    const column=columns.find(c=>c.date.iso===dateIso);
    if(!column)return;
    const text=rawText.trim();
    const active=column.rows[rowIndex];

    if(active){
      if(text===(active.item.text || ''))return;
      const items=(active.plan.items || []).map((item,index)=>
        index===active.index ? {...item,text} : item
      );
      onSave({...active.plan,items,updated_at:Date.now()});
      return;
    }

    if(!text)return;
    const base=column.dayPlans[0] || emptyPlan(dateIso);
    const items=(base.items || []).map(item=>({...item}));
    // Append instead of padding by row index: duplicate/hidden items can never
    // be overwritten by typing into a visually empty lower row.
    items.push({id:uid(),text,done:false});
    onSave({...base,items,updated_at:Date.now()});
  };

  return <section className="editorial-card p-3 sm:p-4 space-y-4 weekly-plan-print" aria-label="برنامهٔ تایپ‌شدهٔ هفتگی">
    <header className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">برگهٔ هفتگی من</h2><div className="flex gap-2"><button type="button" className="yar-surface rounded-xl p-3 text-xs flex gap-2" onClick={async()=>{try{await navigator.clipboard.writeText(report);setCopied(true);}catch{setCopied(false);}}}>{copied?<Check size={16}/>:<Copy size={16}/>} گزارش پارت‌ها</button><button type="button" onClick={()=>window.print()} className="yar-surface rounded-xl p-3 text-xs flex gap-2"><Printer size={16}/> چاپ / PDF</button></div></header>
    <p className="text-xs text-[var(--ink-muted)] print:hidden">هر خانه را مستقیم ویرایش کن؛ با خروج از خانه ذخیره می‌شود. پارت‌های اضافی قبلی هم حفظ می‌شوند.</p>
    <div className="overflow-x-auto"><table className="weekly-paper w-full min-w-[780px] table-fixed border-collapse text-xs"><thead><tr><th className="w-14">پارت</th>{days.map(date=><th key={date.iso}>{formatPersianDate(date.iso,'weekday')}<small className="block font-normal mt-1">{formatPersianDate(date.iso,'short')}</small></th>)}</tr></thead><tbody>
      {Array.from({length:rowCount},(_,index)=><tr key={index}><th>{faNum(index+1)}</th>{columns.map(column=>{
        const row=column.rows[index];
        return <td key={column.date.iso}><textarea key={`${column.date.iso}-${index}-${row?.item.id || row?.plan.id || 'new'}-${row?.item.text || ''}`} aria-label={`پارت ${index+1} ${formatPersianDate(column.date.iso,'weekday')}`} defaultValue={row?.item.text || ''} rows={3} className="w-full resize-y bg-transparent p-2 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)] leading-6" onBlur={e=>commitCell(column.date.iso,index,e.target.value)}/><span className="hidden print:block whitespace-pre-wrap">{row?.item.text}</span></td>;
      })}</tr>)}
    </tbody></table></div>
    <details className="text-xs leading-7"><summary className="cursor-pointer font-bold">گزارش مطالعهٔ واقعی هفته</summary><pre className="whitespace-pre-wrap font-[inherit] mt-3">{report}</pre></details>
  </section>;
}
