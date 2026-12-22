import React,{useState} from 'react';
import {Printer} from 'lucide-react';
import type {Session,Exam} from '../../types';
import {fmtClock,fmtPercent,formatPersianDate,faNum,normalizeStudyDay} from '../../lib/jalali';
import {getSubject} from '../../lib/constants';
import {written,sectionsOf} from '../../lib/assessment';
export function PrintableStudyReport({sessions,exams}:{sessions:Session[];exams:Exam[]}) {
  const [open,setOpen]=useState(false);
  const valid=sessions.filter(s=>!s.deleted_at && normalizeStudyDay(s.day));
  const days=[...new Set(valid.map(s=>normalizeStudyDay(s.day)))].sort().reverse();
  const results=exams.filter(e=>!e.deleted_at).sort((a,b)=>b.created_at-a.created_at);
  const max=Math.max(3600,...days.map(day=>valid.filter(s=>normalizeStudyDay(s.day)===day).reduce((sum,s)=>sum+s.seconds,0)));
  return <section className={`editorial-card p-4 space-y-4 ${open?'study-report-print':''}`}><div className="flex flex-wrap justify-between gap-3 items-center"><h2 className="font-bold text-sm">گزارش قابل چاپ مطالعه و آزمون</h2><button type="button" onClick={()=>setOpen(v=>!v)} className="yar-surface px-3 py-2 rounded-xl text-xs">{open?'بستن گزارش':'نمایش گزارش'}</button></div>{open && <><header className="flex justify-between gap-3"><p className="text-xs text-[var(--ink-muted)]">{faNum(days.length)} روز · {fmtClock(valid.reduce((sum,s)=>sum+s.seconds,0))} مطالعه</p><button type="button" onClick={()=>{document.body.classList.add('printing-study-report');window.print();document.body.classList.remove('printing-study-report');}} className="neu-btn-primary p-3 rounded-xl text-xs flex gap-2"><Printer size={16}/> چاپ / ذخیرهٔ PDF</button></header><div className="grid gap-4 sm:grid-cols-2">{days.map(day=>{
    const parts=valid.filter(s=>normalizeStudyDay(s.day)===day).sort((a,b)=>a.created_at-b.created_at);const total=parts.reduce((sum,s)=>sum+s.seconds,0);
    return <article key={day} className="border border-[var(--border-hairline)] p-3 rounded-xl break-inside-avoid"><h3 className="font-bold text-xs flex justify-between"><span>{formatPersianDate(day,'long')}</span><b dir="ltr">{fmtClock(total)}</b></h3><div className="h-2 my-3 rounded-full bg-[var(--bg-subtle)]"><div style={{width:`${total/max*100}%`,background:'var(--accent)'}} className="h-full rounded-full"/></div><ol className="space-y-2 text-xs leading-6">{parts.map((s,i)=><li key={s.id}>{faNum(i+1)}. {getSubject(s.subject).name} · {[s.chapter,s.goftar,s.note].filter(Boolean).join(' · ')} <b dir="ltr">{fmtClock(s.seconds)}</b></li>)}</ol></article>;
  })}</div><h3 className="font-bold text-sm">کارنامه‌ها</h3><table className="w-full text-xs text-right"><thead><tr><th>تاریخ</th><th>درس</th><th>نتیجه</th><th>درست / غلط / نزده یا تفکیک درس</th></tr></thead><tbody>{results.map(e=><tr key={e.id} className="border-b border-[var(--border-hairline)]"><td className="py-2">{formatPersianDate(e.day,'short')}</td><td>{getSubject(e.subject).name}</td><td>{written(e)?`${faNum(+(e.percent/5).toFixed(2))} از ۲۰`:fmtPercent(e.percent)}</td><td>{e.assessment?.kind==='sections'?sectionsOf(e).map(p=>`${getSubject(p.subject).short} ${fmtPercent(p.percent)}`).join('، '):e.correct+e.wrong+e.blank?[e.correct,e.wrong,e.blank].map(n=>faNum(n)).join(' / '):'—'}</td></tr>)}</tbody></table>{!days.length && <p className="text-xs">هنوز مطالعه‌ای ثبت نشده است.</p>}</>}</section>;
}
