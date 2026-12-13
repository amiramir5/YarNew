import React, {useRef,useState} from 'react';
import {markNote, NoteMark} from '../../lib/noteFormatting';
import {FormattedNote} from './FormattedNote';
export function NoteEditor({value,onChange}: {value:string;onChange:(value:string)=>void}) {
  const ref=useRef<HTMLTextAreaElement>(null);
  const [hint,setHint]=useState('');
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2" role="group" aria-label="قالب‌بندی متن انتخاب‌شده">{([{mark:'u',label:'زیرخط'},{mark:'accent',label:'رنگ اصلی'},{mark:'warm',label:'تأکید گرم'},{mark:'success',label:'تأکید سبز'}] as {mark:NoteMark;label:string}[]).map(({mark,label}) => <button key={mark} type="button" onMouseDown={e => e.preventDefault()} onClick={() => {const field=ref.current;if(!field)return;const result=markNote(value,field.selectionStart,field.selectionEnd,mark);if(result===value)setHint('ابتدا یک واژه یا عبارت ساده را انتخاب کن.');else {onChange(result);setHint('');}}} className="yar-surface px-3 py-3 rounded-xl text-xs font-bold cursor-pointer">{label}</button>)}</div>
    <textarea ref={ref} aria-label="متن نکتهٔ لایتنر" rows={5} value={value} onChange={e=>onChange(e.target.value)} placeholder="نکته را بنویس؛ برای رنگ یا زیرخط، عبارت را انتخاب کن." className="w-full rounded-xl p-3 border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-sm leading-7" />
    {hint && <p role="status" className="text-xs text-[var(--ink-muted)]">{hint}</p>}
    {value && <div className="rounded-xl p-3 bg-[var(--bg-surface)] text-sm leading-7 whitespace-pre-wrap break-words" aria-label="پیش‌نمایش نکته"><FormattedNote text={value} /></div>}
  </div>;
}
