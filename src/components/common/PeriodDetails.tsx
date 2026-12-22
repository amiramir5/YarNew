import React,{useState} from 'react';
import {periodReport} from '../../lib/period';
import {readDays} from '../../lib/checkins';
import {addDays,faNum,formatPersianDate} from '../../lib/jalali';
import {getSubject} from '../../lib/constants';
import type {Session,Exam} from '../../types';

const mins=(s:number)=>faNum(Math.round(s/60));
export function PeriodDetails({sessions,exams,subject,end}:{sessions:Session[];exams:Exam[];subject:string;end:string}){
  const [length,setLength]=useState(30);
  const [open,setOpen]=useState(false);
  const [all,setAll]=useState(false);
  const reports=React.useMemo(()=>{
    if(!open)return [];
    const days=readDays();
    return [end,addDays(end,-length)].map(day=>periodReport(sessions,exams,days,day,length,subject));
  },[open,end,length,subject,sessions,exams]);
  const [now,prev]=reports;
  return <details className="study-tools period-details" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>مقایسهٔ دوره‌ها، فصل‌ها و نمره‌های تشریحی</summary>
    {now&&<><div className="flex gap-4 items-center flex-wrap"><select aria-label="طول دوره" value={length} onChange={e=>setLength(Number(e.target.value))}>{[7,14,30,60,90].map(n=><option key={n} value={n}>{faNum(n)} روز</option>)}</select>
    <strong>{subject==='all'?'همهٔ درس‌ها':getSubject(subject).name} · تا {formatPersianDate(end,'short')}</strong><button onClick={()=>window.print()}>چاپ / PDF</button></div>
    <div className="grid grid-cols-2 gap-2">{reports.map((r,i)=><div key={r.end} className="rounded-xl p-3 bg-[var(--bg-subtle)]">
      <strong>{i?'دورهٔ قبل':'دورهٔ انتخابی'}</strong><p>{formatPersianDate(r.start,'short')} تا {formatPersianDate(r.end,'short')}</p>
      <p>{mins(r.seconds)} دقیقه · {faNum(r.tests)} تست</p><p>{faNum(r.active)} روز فعال</p>
      <p>روزانه {mins(r.seconds/length)} دقیقه</p>{!!r.active&&<p>هر روز فعال {mins(r.seconds/r.active)} دقیقه</p>}
      <p>تشریحی: {r.mark===null?'—':`${faNum(r.mark.toFixed(2))} از ۲۰`}</p><p>تستی: {r.score===null?'—':`${faNum(r.score.toFixed(1))}٪`}</p>
    </div>)}</div>
    <p>{mins(Math.abs(now.seconds-prev.seconds))} دقیقه {now.seconds>=prev.seconds?'بیشتر':'کمتر'} از دورهٔ قبل · {now.types.map(([type,t])=>`${type}: ${mins(t)} دقیقه`).join('، ')}</p>
    {now.peak!=null&&<p>بیشترین زمان مطالعه بر اساس ساعت ثبت پارت: {faNum(now.peak)} تا {faNum(now.peak+1)}</p>}
    {!!now.distractions.length&&<p>حواس‌پرتی در پارت‌ها: {now.distractions.map(([cause,n])=>`${cause} (${faNum(n)} بار)`).join('، ')}</p>}
    {now.focus.every(g=>g.count>=3)&&<p>میانگین تمرکز روزانه از ۵، مستقل از درس: {now.focus.map((g,i)=>`${i?'۸ ساعت خواب یا بیشتر':'کمتر از ۸ ساعت خواب'}: ${faNum(g.mean!.toFixed(1))} (${faNum(g.count)} روز)`).join('، ')}. این مقایسه علت را مشخص نمی‌کند.</p>}
    {now.groups.slice(0,all?undefined:6).map(([label,g])=><div key={label} className="border-t border-[var(--border-hairline)] py-2"><strong>{label}</strong><p>{mins(g.seconds)} دقیقه · {faNum(g.tests)} تست {g.tests>0&&`· ${faNum(Math.round(g.correct*100/g.tests))}٪ درست`} · آخرین ثبت {formatPersianDate(g.last,'short')} {g.last<=addDays(end,-14)&&'· بیش از دو هفته از آخرین ثبت گذشته'}</p></div>)}
    {now.groups.length>6&&<button onClick={()=>setAll(!all)}>{all?'نمایش کمتر':'نمایش همهٔ فصل‌ها'}</button>}</>}
  </details>;
}
