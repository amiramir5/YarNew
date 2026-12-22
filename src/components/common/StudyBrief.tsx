import React,{useEffect,useState} from 'react';
import {getSubject,getChaptersForGrade} from '../../lib/constants';
import {addDays,faNum,fmtClock,getWeekDays,normalizeStudyDay,studyDayKey} from '../../lib/jalali';
import {weekSummary} from '../../lib/studyReport';
import {getAutoBackupInfo,getStored,getUserScopedKey,setStored} from '../../lib/storage';
import {listLocalSnapshots} from '../../lib/autoBackup';
import {isArchivedCard} from '../../lib/recall';
import type {Session,MistakeCard,ViewId} from '../../types';

type Props={sessions:Session[];cards:MistakeCard[];task?:string;remaining:number;checklist:Record<string,boolean>;toggle:(key:string)=>void;go:(view:ViewId)=>void};
export function StudyBrief({sessions,cards,task,remaining,checklist,toggle,go}:Props){
  const today=studyDayKey();
  const due=cards.filter(m=>!m.deleted_at && !isArchivedCard(m) && normalizeStudyDay(m.next_review)<=today);
  const weak=cards.filter(m=>!m.deleted_at && !isArchivedCard(m) && m.chapter).sort((a,b)=>a.box-b.box)[0];
  const week=getWeekDays(today);
  const summary=week[6].iso===today ? weekSummary(sessions,week[0].iso):null;
  const [backupDue,setBackupDue]=useState(false);
  const owner=getUserScopedKey('ky_last_backup');
  useEffect(()=>{
    let active=true;
    const last=getAutoBackupInfo().meta?.takenAt||0;
    void listLocalSnapshots().then(list=>{
      const latest=Math.max(last,getStored(owner,0),list.find(s=>s.status==='valid')?.createdAt||0);
      if(active)setBackupDue(Date.now()-latest>=7*86400000);
    });
    return ()=>{active=false};
  },[owner,today]);
  const reviews=Object.keys(checklist).filter(k=>k.startsWith('review|')&&checklist[k]).flatMap(key=>{
    const [,start,subject,grade,index]=key.split('|');
    const chapter=getChaptersForGrade(subject,grade)[Number(index)];
    if(!chapter)return [];
    return [1,7,30].filter(n=>addDays(start,n)<=today).map(n=>({key:`${key}|${n}`,title:`${getSubject(subject).name} · ${chapter} · مرور ${faNum(n)} روزه`}));
  });
  const [all,setAll]=useState(false);
  const pending=reviews.filter(r=>!checklist[r.key+'|done']&&!checklist[r.key+'|skip']);
  const notice=due.length?`${faNum(due.length)} کارت برای مرور داری.`:'';
  useEffect(()=>{
    if(typeof Notification==='undefined'||Notification.permission!=='granted'||!navigator.serviceWorker)return;
    for(const [topic,body] of [['cards',notice],['plan',task],['review',pending[0]?.title]]){
      const key=getUserScopedKey('ky_notice_'+topic);
      if(!body || getStored(key,'')===today)continue;
      void navigator.serviceWorker.getRegistration().then(async reg=>{
        if(!reg || getStored(key,'')===today)return;
        await reg.showNotification('کنکوریار',{body,tag:topic});
        setStored(key,today);
      }).catch(()=>console.warn('اعلان یادآوری ارسال نشد'));
    }
  },[today,notice,task,pending[0]?.title,owner]);
  return <section className="yar-surface rounded-2xl p-4 text-xs leading-7 space-y-1">
    <h2 className="font-bold text-sm">امروز چه کنم؟</h2>
    <button className="study-action w-full text-start" onClick={()=>go(notice?'mistakes':task?'plan':weak?'mistakes':'plan')}>
      <span className="flex-1 line-clamp-2 [overflow-wrap:anywhere]">{notice || task || (weak ? `مرور ${getSubject(weak.subject).name} · ${weak.chapter}` : remaining ? 'برنامهٔ امروز را بنویس' : 'به هدف امروز رسیدی')}</span>
      <span>{notice || (!task && weak) ? 'مرور کارت‌ها' : 'برنامه'}</span>
    </button>
    {notice && task && <button className="line-clamp-1 text-start w-full" onClick={()=>go('plan')}>کار بعدی · {task}</button>}
    {reviews.length>0&&<><button onClick={()=>setAll(!all)} className="font-bold p-1">مرور فصل‌ها ({faNum(pending.length)}) · {all?'فقط مانده‌ها':'همه'}</button>
      {(all?reviews:pending.slice(0,1)).map(r=><div key={r.key}>{r.title}<div>{['done','skip'].map((s,i)=>{const key=r.key+'|'+s;return <button key={key} disabled={!!checklist[r.key+(i?'|done':'|skip')]} className="p-2 disabled:opacity-40" onClick={()=>toggle(key)}>{checklist[key]?'لغو ':''}{i?'رد مرور':'تکمیل مرور'}</button>})}</div></div>)}</>}
    {summary&&<div><h3 className="font-bold">گزارش جمعه</h3><p>{fmtClock(summary.seconds)} مطالعه · {faNum(summary.tests)} تست {summary.tests?`· ${faNum(Math.round(100*summary.correct/summary.tests))}٪ درست`:''}</p>
      <p>هفتهٔ قبل {fmtClock(summary.previous)} · {fmtClock(Math.abs(summary.seconds-summary.previous))} {summary.seconds>=summary.previous?'بیشتر':'کمتر'}</p>
      {summary.bySubject.map(([subject,seconds])=><span key={subject}>{getSubject(subject).name} {fmtClock(seconds)}‌ </span>)}
      <p>{summary.bySubject.length?`هفتهٔ بعد یک نوبت بیشتر برای ${getSubject(summary.bySubject[0][0]).name} بگذار.`:'اولین نوبت هفتهٔ بعد را در برنامه ثبت کن.'}</p></div>}
    {backupDue&&sessions.some(s=>s.created_at<Date.now()-7*86400000)&&<button onClick={()=>go('settings')}>در ۷ روز اخیر پشتیبان تأییدشده نداری. پشتیبان بگیر</button>}
  </section>;
}
