import React,{useState} from 'react';
import {ChartColumn,Printer} from 'lucide-react';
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
    <summary><ChartColumn aria-hidden/>مقایسهٔ دوره‌ها و نمره‌ها</summary>
    {now&&<><div className="flex gap-2 items-center justify-between"><strong>{subject==='all'?'همهٔ درس‌ها':getSubject(subject).name} · تا {formatPersianDate(end,'short')}</strong><button aria-label="چاپ یا ذخیرهٔ PDF" onClick={()=>window.print()}><Printer size={17} aria-hidden/> چاپ</button></div>
    <div className="period-tabs" role="group" aria-label="طول دوره">{[7,14,30,60,90].map(n=><button key={n} type="button" aria-pressed={length===n} onClick={()=>setLength(n)}>{faNum(n)} روز</button>)}</div>
    <table className="period-grid"><thead><tr><th>شاخص</th>{reports.map((r,i)=><th key={r.end}>{i?'دورهٔ قبل':'این دوره'}<small>{formatPersianDate(r.start,'short')}<br/>تا {formatPersianDate(r.end,'short')}</small></th>)}</tr></thead>
    <tbody>{[
      ['مطالعه (دقیقه)',...reports.map(r=>mins(r.seconds))],
      ['تعداد تست',...reports.map(r=>faNum(r.tests))],
      ['روز فعال',...reports.map(r=>faNum(r.active))],
      ['دقیقه در روز',...reports.map(r=>mins(r.seconds/length))],
      ['دقیقه در روز فعال',...reports.map(r=>r.active?mins(r.seconds/r.active):'—')],
      ['تشریحی از ۲۰',...reports.map(r=>r.mark===null?'—':faNum(r.mark.toFixed(2)))],
      ['درصد تستی',...reports.map(r=>r.score===null?'—':`${faNum(r.score.toFixed(1))}٪`)],
    ].map(([name,a,b])=><tr key={name}><th scope="row">{name}</th><td>{a}</td><td>{b}</td></tr>)}</tbody></table>
    {now.seconds!==prev.seconds&&<p>{mins(Math.abs(now.seconds-prev.seconds))} دقیقه {now.seconds>prev.seconds?'بیشتر':'کمتر'} از دورهٔ قبل</p>}
    {!!now.types.length&&<div className="period-types">{now.types.map(([type,t])=><div key={type}><strong>{type}</strong><span>{mins(t)} دقیقه</span><progress aria-label={type} max={now.seconds||1} value={t}/></div>)}</div>}
    {now.peak!=null&&<p>بیشترین زمان مطالعه بر اساس ساعت ثبت پارت: {faNum(now.peak)} تا {faNum(now.peak+1)}</p>}
    {!!now.distractions.length&&<p>حواس‌پرتی در پارت‌ها: {now.distractions.map(([cause,n])=>`${cause} (${faNum(n)} بار)`).join('، ')}</p>}
    {now.focus.every(g=>g.count>=3)&&<p>میانگین تمرکز روزانه از ۵، مستقل از درس: {now.focus.map((g,i)=>`${i?'۸ ساعت خواب یا بیشتر':'کمتر از ۸ ساعت خواب'}: ${faNum(g.mean!.toFixed(1))} (${faNum(g.count)} روز)`).join('، ')}. این مقایسه علت را مشخص نمی‌کند.</p>}
    {!!now.groups.length&&<section className="period-chapters"><h3>جزئیات فصل‌ها</h3>{now.groups.slice(0,all?undefined:6).map(([label,g])=><article key={label}><strong>{label}</strong><p>{mins(g.seconds)} دقیقه · {faNum(g.tests)} تست {g.tests>0&&`· ${faNum(Math.round(g.correct*100/g.tests))}٪ درست`}</p><small>آخرین ثبت {formatPersianDate(g.last,'short')} {g.last<=addDays(end,-14)&&'· ۱۴ روز یا بیشتر از آخرین ثبت گذشته'}</small></article>)}</section>}
    {now.groups.length>6&&<button onClick={()=>setAll(!all)}>{all?'نمایش کمتر':'نمایش همهٔ فصل‌ها'}</button>}</>}
  </details>;
}
