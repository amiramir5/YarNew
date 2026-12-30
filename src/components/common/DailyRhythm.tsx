import React,{useState,useMemo} from 'react';
import {ChartNoAxesCombined, MoonStar, Search, Minimize2, Maximize2, Target, AlarmClock} from 'lucide-react';
import type {Session,Exam,MistakeCard,DailyPlan,ViewId} from '../../types';
import {addDays,faNum,formatPersianDate,studyDayKey,todayIso,toEnNum} from '../../lib/jalali';
import {getSubject,SUBJECTS} from '../../lib/constants';
import {readDays,saveDay} from '../../lib/checkins';
import {clockMinutes,sleepMinutes,normalizeText,type Checkin} from '../../lib/rhythm';
import {getStored,getUserScopedKey,setStored} from '../../lib/storage';
import {written} from '../../lib/assessment';
import {TimeField} from './TimeWheelModal';

function Journal({day}:{day:string}){
  const [days,setDays]=useState(readDays);
  const [entry,setEntry]=useState<Checkin>(days[day]||{});
  React.useEffect(()=>{
    const refresh=()=>{const next=readDays();setDays(next);setEntry(old=>({...old,bed:next[day]?.bed,wake:next[day]?.wake}));};
    window.addEventListener('yar-sleep-saved',refresh);
    return ()=>window.removeEventListener('yar-sleep-saved',refresh);
  },[day]);
  const [status,setStatus]=useState('');
  const edit=(patch:Checkin)=>{setEntry({...entry,...patch});setStatus('')};
  const minutes=sleepMinutes(entry);
  const delta=clockMinutes(entry.wake)-300;
  const week=Array.from({length:7},(_,i)=>addDays(day,-i)).filter(d=>days[d]);
  const lengths=week.map(d=>sleepMinutes(days[d])).filter((v):v is number=>v!==null);
  const wakeDays=week.filter(d=>days[d].wake);
  return <div className="space-y-3 py-2">
    <div className="journal-times">
      <TimeField label="خواب دیشب" value={entry.bed} initial="21:00" hint="دیشب چه ساعتی خوابیدی؟" onChange={bed=>edit({bed})}><MoonStar size={17} aria-hidden/></TimeField>
      <TimeField label="بیداری امروز" value={entry.wake} initial="05:00" hint="امروز چه ساعتی بیدار شدی؟" onChange={wake=>edit({wake})}><AlarmClock size={17} aria-hidden/></TimeField>
    </div>
    <p className="rhythm-caption">{minutes!==null?`${faNum(Math.floor(minutes/60))} ساعت و ${faNum(minutes%60)} دقیقه خواب · ${delta===0?'بیداری سر وقت':`${faNum(Math.abs(delta))} دقیقه ${delta>0?'دیرتر':'زودتر'} از هدف ۵ صبح`}`:'برای ۸ ساعت خواب و بیداری ساعت ۵، ساعت ۲۱ بخواب.'}</p>
    {(['energy','focus'] as const).map(k=><div key={k} className="journal-scale" role="group" aria-label={k==='focus'?'تمرکز':'انرژی'}><strong>{k==='focus'?'تمرکز':'انرژی'}</strong>{['1','2','3','4','5'].map(n=><button type="button" key={n} aria-pressed={entry[k]===n} onClick={()=>edit({[k]:entry[k]===n?'':n})}>{faNum(n)}</button>)}</div>)}
    {(entry.energy==='1'||entry.focus==='1')&&<p>پیش از پارت بعدی کمی استراحت کن. برای شروع فقط یک کار ۱۰ دقیقه‌ای انتخاب کن.</p>}
    <label className="block">جمع‌بندی امروز و اولین کار فردا<input className="yar-input w-full h-11 rounded-xl" value={entry.reflection||''} maxLength={240} onChange={e=>edit({reflection:e.target.value})}/></label>
    {days[addDays(day,-1)]?.reflection&&<p>یادداشت دیروز: {days[addDays(day,-1)].reflection}</p>}
    <p className="rhythm-caption">ذخیره روی همین دستگاه · اشتراک با مشاور اختیاری است.</p>
    <button className="neu-btn-primary rounded-xl px-4 min-h-11" onClick={()=>{if(entry.bed&&entry.wake&&!minutes){setStatus('ساعت خواب و بیداری یکسان است.');return;}if(saveDay(day,entry)){setDays(readDays());setStatus('ذخیره شد')}else setStatus('ذخیره نشد')}}>ذخیرهٔ امروز</button> <span role="status">{status}</span>
    {!!week.length&&<details className="study-tools sleep-log"><summary><MoonStar aria-hidden/>۷ روز اخیر · {faNum(week.length)} ثبت</summary>
      {!!lengths.length&&<p>میانگین فاصلهٔ خواب تا بیداری {faNum((lengths.reduce((a,b)=>a+b,0)/lengths.length/60).toFixed(1))} ساعت</p>}
      {!!wakeDays.length&&<p>بیداری در فاصلهٔ ۳۰ دقیقه از هدف: {faNum(wakeDays.filter(d=>Math.abs(clockMinutes(days[d].wake)-300)<=30).length)} از {faNum(wakeDays.length)} روز</p>}
      {week.map(d=><article key={d}><header><bdi>{formatPersianDate(d,'short')}</bdi><span>{faNum(days[d].bed||'—')} تا {faNum(days[d].wake||'—')}</span></header>
        <p>تمرکز {faNum(days[d].focus||'—')} · انرژی {faNum(days[d].energy||'—')}</p>{days[d].reflection&&<p>{days[d].reflection}</p>}</article>)}
    </details>}
  </div>;
}

type Props={sessions:Session[];exams:Exam[];cards:MistakeCard[];plans:DailyPlan[];go:(view:ViewId)=>void};
function Targets({sessions,day}:{sessions:Session[];day:string}){
  const key=getUserScopedKey('yar_subject_targets');
  type Goals=Record<string,{minutes:number;tests:number}>;
  const [goals,setGoals]=useState<Goals>(()=>getStored(key,{}));
  const [subject,select]=useState('bio');
  const [status,setStatus]=useState('');
  const rows=sessions.filter(s=>!s.deleted_at&&s.day===day);
  return <details className="study-tools"><summary><Target aria-hidden/>هدف روزانهٔ هر درس</summary>
    {Object.entries(goals).map(([id,g])=>{
      const parts=rows.filter(s=>s.subject===id);
      const time=Math.round(parts.reduce((n,s)=>n+s.seconds,0)/60);
      const tests=parts.reduce((n,s)=>n+(s.correct||0)+(s.wrong||0)+(s.blank||0),0);
      return <div key={id} className="target-row"><strong>{getSubject(id).name}</strong><span>مانده: {[g.minutes?`${faNum(Math.max(0,g.minutes-time))} دقیقه`:'',g.tests?`${faNum(Math.max(0,g.tests-tests))} تست`:''].filter(Boolean).join(' و ')}</span></div>;
    })}
    <form className="grid grid-cols-2 gap-2" key={subject} onSubmit={e=>{
      e.preventDefault();const data=new FormData(e.currentTarget);
      const [minutes,tests]=['minutes','tests'].map(k=>{const value=toEnNum(String(data.get(k)||'').trim());return /^\d{0,4}$/.test(value)?Number(value):NaN});
      if(!(minutes<=1440&&tests<=9999))return setStatus('مقدار صحیح وارد کن؛ حداکثر ۱۴۴۰ دقیقه.');
      const next={...goals};if(minutes||tests)next[subject]={minutes,tests};else delete next[subject];
      if(!setStored(key,next).ok)return setStatus('ذخیره نشد.');setGoals(next);setStatus(minutes||tests?'ذخیره شد.':'هدف حذف شد.');
    }}>
      <select aria-label="درس هدف" className="col-span-2" value={subject} onChange={e=>{select(e.target.value);setStatus('')}}>{SUBJECTS.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
      <label>دقیقه<input className="w-full" name="minutes" inputMode="numeric" defaultValue={goals[subject]?.minutes||''}/></label>
      <label>تست<input className="w-full" name="tests" inputMode="numeric" defaultValue={goals[subject]?.tests||''}/></label>
      <button className="neu-btn-primary col-span-2 rounded-xl" type="submit">ذخیرهٔ هدف</button><span className="col-span-2" role="status">{status}</span>
    </form><p>بر اساس پارت‌های ذخیره‌شده · فقط روی این دستگاه. برای حذف هر دو کادر را خالی کن.</p>
  </details>;
}
function Finder({sessions,exams,cards,plans,go}:Props){
  const [query,setQuery]=useState('');
  const q=normalizeText(query);
  const matches=useMemo(()=>{
    if(!q)return [];
    const rows:{view:ViewId;label:string;day:string}[]=[];
    function add(view:ViewId,day:string,...text:(string|undefined)[]){const label=text.filter(Boolean).join(' · ');if(normalizeText(label).includes(q))rows.push({view,label,day})}
    for(const s of sessions)if(!s.deleted_at)add('timer',s.day,'پارت',getSubject(s.subject).name,s.chapter,s.goftar,s.note);
    for(const e of exams)if(!e.deleted_at)add('exams',e.day,written(e)?'تشریحی':'آزمون',getSubject(e.subject).name,e.note);
    for(const m of cards)if(!m.deleted_at)add('mistakes',studyDayKey(new Date(m.created_at)),'لایتنر',getSubject(m.subject).name,m.chapter,m.source,m.question);
    for(const p of plans)if(!p.deleted_at)for(const i of p.items)add('plan',p.day,'برنامه',i.text);
    return rows.sort((a,b)=>b.day.localeCompare(a.day)).slice(0,20);
  },[q,sessions,exams,cards,plans]);
  return <><input type="search" aria-label="جست‌وجو در ثبت‌ها" placeholder="نام درس، فصل یا بخشی از متن" className="yar-input w-full rounded-xl h-11" value={query} onChange={e=>setQuery(e.target.value)}/>
    {q&&!matches.length&&<p>موردی پیدا نشد.</p>}{matches.map((m,i)=><button key={i} className="rhythm-hit" onClick={()=>go(m.view)}><strong>{m.label.split(' · ')[0]}</strong><bdi>{formatPersianDate(m.day,'short')}</bdi><span>{m.label.split(' · ').slice(1).join(' · ').slice(0,140)}</span></button>)}</>;
}
export function useQuietHome(){
  const key=getUserScopedKey('yar_quiet_home');
  const [quiet,set]=useState(()=>getStored(key,false));
  return [quiet,()=>{setStored(key,!quiet);set(!quiet)}] as const;
}
export function DailyRhythm(props:Props&{minutes:number;tests:number;target:number;testGoal:number;quiet:boolean;toggle:()=>void;task?:string;running:boolean}){
  const {minutes,tests,target,testGoal,quiet,toggle,task,running,sessions}=props;
  const [panel,setPanel]=useState<'trend'|'journal'|'find'|null>(null);
  const controls=[['trend','روند امروز',ChartNoAxesCombined],['journal','خواب و تمرکز',MoonStar],['find','جست‌وجو',Search]] as const;
  const today=studyDayKey(), date=todayIso();
  const minute=new Date().getHours()*60+new Date().getMinutes();
  const {yesterday,mean,days,trend}=useMemo(()=>{
    const days=Array.from({length:7},(_,i)=>addDays(today,-i-1));
    const trend=days.map(()=>0);
    let yesterday=0,matched=0;
    const offset=(minute+1140)%1440;
    for(const s of sessions){
      if(s.deleted_at||!days.includes(s.day))continue;
      if(s.day===days[0])yesterday+=s.seconds;
      trend[days.indexOf(s.day)]+=s.seconds;
      const d=new Date(s.created_at);
      if(studyDayKey(d)===s.day&&(d.getHours()*60+d.getMinutes()+1140)%1440<=offset)matched+=s.seconds;
    }
    return {yesterday:Math.round(yesterday/60),mean:Math.round(matched/420),days:trend.filter(Boolean).length,trend:trend.reverse()};
  },[sessions,today,minute]);
  const left=Math.max(0,target-minutes);
  return <section className="rhythm" aria-label="ابزارهای امروز">
    {quiet&&<strong className="rhythm-next">{running?'پارت در حال اجراست':task?`بعدی: ${task}`:left?`${faNum(left)} دقیقه تا هدف امروز`:'هدف زمانی امروز کامل شد'}</strong>}
    <div className="rhythm-nav">
      {controls.map(([id,label,Icon])=><button key={id} type="button" aria-controls={`day-${id}`} aria-expanded={panel===id} onClick={()=>setPanel(panel===id?null:id)}><Icon aria-hidden/>{label}</button>)}
      <button type="button" aria-pressed={quiet} onClick={toggle}>{quiet?<Maximize2 aria-hidden/>:<Minimize2 aria-hidden/>}{quiet?'نمای کامل':'نمای خلوت'}</button>
    </div>
    <div hidden={panel!=='trend'} id="day-trend" className="rhythm-panel">
        <div className="rhythm-metrics"><span>تا هدف امروز<b>{faNum(left)} دقیقه</b></span>{testGoal>0&&<span>تست باقی‌مانده<b>{faNum(Math.max(0,testGoal-tests))} تست</b></span>}<span>مطالعهٔ دیروز<b>{faNum(yesterday)} دقیقه</b></span></div>
        {!!days&&<div className="rhythm-week" aria-label="دقیقه‌های روزانه از هفت روز قبل تا دیروز">{trend.map((v,i)=><div key={i}>{faNum(Math.round(v/60))}<div style={{height:Math.max(2,48*v/Math.max(...trend))}}/>{formatPersianDate(addDays(today,i-7),'short').split('/').slice(-2).join('/')}</div>)}</div>}
        {!!days&&<p>میانگین پارت‌های ثبت‌شده تا این ساعت در ۷ روز گذشته: {faNum(mean)} دقیقه ({faNum(days)} روز فعال). {faNum(Math.abs(minutes-mean))} دقیقه {minutes>=mean?'بیشتر':'کمتر'} از میانگین.</p>}
        {left>0&&<p>{minute>=1260||minute<300?'برای جبران از خوابت نزن. کار ناتمام را برای فردا بگذار.':`پیشنهاد: ${faNum(Math.min(left,25,1260-minute))} دقیقه برای ${task||'یک مبحث کوتاه'}؛ بعد ۵ دقیقه استراحت.`}</p>}
        <Targets sessions={sessions} day={today}/>
    </div>
    <div hidden={panel!=='journal'} id="day-journal" className="rhythm-panel"><Journal day={date} key={date}/></div>
    <div hidden={panel!=='find'} id="day-find" className="rhythm-panel">{panel==='find'&&<Finder {...props}/>}</div>
  </section>;
}
