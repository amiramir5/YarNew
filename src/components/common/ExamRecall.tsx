import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import type {Exam,MistakeCard} from '../../types';
import {answerMarker} from '../../lib/recall';
import {faNum,studyDayKey} from '../../lib/jalali';
import {uid} from '../../lib/storage';

export function ExamRecall({exam,cards,save}:{exam:Exam;cards:MistakeCard[];save:(cards:MistakeCard[])=>boolean}) {
  const [selected,setSelected]=useState<number[]>([]);
  const [message,setMessage]=useState('');
  const source=(n:number)=>`آزمون ${exam.id} · ${n+1}`;
  const exists=(n:number)=>cards.some(card=>card.source===source(n));
  const sheet=exam.sheet;
  if(!exam.wrong && !sheet) return null;
  return <details className="yar-details text-xs"><summary className="py-3 font-bold">
    <span className="yar-summary-main"><span>پاسخ‌برگ و انتقال غلط‌ها به لایتنر</span></span>
    <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
  </summary>
    <form onSubmit={event=>{
      event.preventDefault();
      const data=new FormData(event.currentTarget);
      const time=Date.now();
      const batch=selected.filter(i=>!exists(i)).map(i=>({id:uid(),created_at:time,updated_at:time,deleted_at:null,device_id:'client',subject:exam.subject,
        chapter:String(data.get('chapter')||''),cause:String(data.get('cause')||'آزمون'),source:source(i),importance:3,box:1,next_review:studyDayKey(),
        question:`${String(data.get('q'+i)||`سؤال ${faNum(i+1)}`)}${answerMarker}${String(data.get('a'+i)||'')}`}));
      if(batch.length && save(batch)){setSelected([]);setMessage(`${faNum(batch.length)} کارت افزوده شد.`)}
    }}>
      {(sheet?.answers ?? Array.from({length:Math.min(exam.wrong,500)},()=>-1)).map((a,i)=>{
        const wrong=!sheet || (a && a!==Number(sheet.key[i]));
        return <div key={i}><label className="flex gap-2 items-center min-h-10">
          {!!wrong && !exists(i) && <input type="checkbox" checked={selected.includes(i)} onChange={e=>setSelected(e.target.checked?[...selected,i]:selected.filter(n=>n!==i))}/>}
          {sheet?`س ${faNum(i+1)} · پاسخ ${a?faNum(a):'نزده'} · کلید ${faNum(sheet.key[i])} · ${faNum(Math.round(sheet.milliseconds[i]/1000))} ثانیه`:`غلط ${faNum(i+1)}`} {exists(i)&&'· منتقل شده'}
        </label>{selected.includes(i)&&<><input className="yar-surface p-2 w-full" name={'q'+i} required={!sheet} placeholder="متن سؤال"/><input className="yar-surface p-2 w-full" name={'a'+i} required placeholder="پاسخ" defaultValue={sheet?`گزینهٔ ${faNum(sheet.key[i])}، انتخاب من ${faNum(a)}`:''}/></>}</div>;
      })}
      {!!selected.length&&<><input name="chapter" placeholder="فصل" className="yar-surface w-full p-2"/><input name="cause" placeholder="علت اشتباه" className="yar-surface w-full p-2"/><button className="neu-btn-primary p-3">غلط‌هایم را به لایتنر اضافه کن</button></>}
      <p role="status">{message}</p>
    </form></details>;
}
