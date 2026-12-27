import React, {useMemo, useState} from 'react';
import {chapterQueue} from '../../lib/smartStudy';
import {faNum, formatPersianDate, studyDayKey} from '../../lib/jalali';
import {mergePlansForDay} from '../../lib/planMerge';
import {uid} from '../../lib/storage';
import type {DailyPlan,Session,StudyPath} from '../../types';

export function ChapterSuggestions({sessions,plans,flags,toggle,save,studyPaths}:{
  studyPaths:StudyPath[];
  sessions:Session[]; plans:DailyPlan[]; flags:Record<string,boolean>;
  toggle:(key:string)=>void; save:(plan:DailyPlan)=>void;
}) {
  const today=studyDayKey();
  const queue=useMemo(()=>chapterQueue(sessions,plans,flags,today,studyPaths),[sessions,plans,flags,today,studyPaths]);
  const [selected,setSelected]=useState<string[]>([]);
  const [date,setDate]=useState('');
  const [message,setMessage]=useState('');
  const visible=queue.filter(q=>!q.ignored);
  const chosen=visible.filter(q=>selected.includes(q.key));
  const day=date || (chosen[0]?.due>today ? chosen[0].due : today);
  if(!queue.length && !message) return null;
  function insert() {
    if(!chosen.length || day<today) return;
    const now=Date.now();
    const base=mergePlansForDay(plans,day) || {id:uid(),day,items:[],wake_time:'',created_at:now,device_id:'client',deleted_at:null};
    const task={id:uid(),done:false,text:`مرور ${chosen.map(c=>c.title).join(' + ')}`,
      subject:chosen.every(c=>c.subject===chosen[0].subject) ? chosen[0].subject : undefined,
      reviewKeys:chosen.map(c=>c.key)};
    save({...base,updated_at:now,items:[...base.items,task]});
    setMessage(`مرور به انتهای برنامهٔ ${formatPersianDate(day,'weekday')} اضافه شد.`);
    setSelected([]);setDate('');
  }
  const due=visible.filter(q=>q.due<=today).length;
  return <details className="editorial-card p-3 text-xs leading-7">
    <summary className="cursor-pointer font-bold">مرور فصل‌ها · {due ? `${faNum(due)} موعد رسیده` : `${faNum(visible.length)} پیشنهاد`}</summary>
    {visible.length>0 && <p>برای یک پارت مشترک، چند فصل را با هم انتخاب کن.</p>}
    {visible.map(q=><div className="flex items-center gap-2 border-b border-[var(--border-hairline)] py-1" key={q.key}>
      <label className="flex flex-1 items-center gap-2"><input type="checkbox" checked={selected.includes(q.key)} onChange={e=>{
        setSelected(e.target.checked?[...selected,q.key]:selected.filter(k=>k!==q.key));setMessage('');
      }}/><span>{q.title}<br/><small>نوبت {faNum(q.stage+1)} · {formatPersianDate(q.due,'short')} {q.due<today && '· عقب‌افتاده'}</small></span></label>
      <button className="min-h-10" onClick={()=>toggle(q.key)}>رد پیشنهاد</button>
    </div>)}
    {!!chosen.length && <div className="flex flex-wrap gap-2 mt-2 items-center">
      <input type="date" aria-label="تاریخ مرور" min={today} value={day} onChange={e=>setDate(e.target.value)} className="bg-transparent min-h-10"/>
      <button className="planner-primary-btn" disabled={day<today} onClick={insert}>افزودن یک پارت · {formatPersianDate(day,'short')}</button>
    </div>}
    <p role="status">{message}</p>
    {queue.some(q=>q.ignored) && <details><summary>ردشده‌ها</summary>{queue.filter(q=>q.ignored).map(q=><button className="block min-h-10" key={q.key} onClick={()=>toggle(q.key)}>برگردان · {q.title}</button>)}</details>}
  </details>;
}
