import type {Exam,Session} from '../types';
import {addDays,normalizeStudyDay,studyDayKey} from './jalali';
import {getSubject} from './constants';
import {sectionsOf,written} from './assessment';
import {sleepMinutes,type Checkin} from './rhythm';

export function periodReport(sessions:Session[],exams:Exam[],days:Record<string,Checkin>,end:string,length:number,subject='all'){
  const start=addDays(end,1-length);
  const daily=new Map<string,number>();
  const slots=new Map<number,number>();
  const groups=new Map<string,{seconds:number;tests:number;correct:number;last:string}>();
  const types=new Map<string,number>();
  const distractions=new Map<string,number>();
  let seconds=0,tests=0;
  for(const row of sessions){
    const day=normalizeStudyDay(row.day);
    if(row.deleted_at||day<start||day>end||subject!=='all'&&row.subject!==subject)continue;
    const time=Math.max(0,row.seconds||0), count=(row.correct||0)+(row.wrong||0)+(row.blank||0);
    seconds+=time;tests+=count;
    if(time)daily.set(day,(daily.get(day)||0)+time);
    const date=new Date(row.created_at);
    if(time&&studyDayKey(date)===day)slots.set(date.getHours(),(slots.get(date.getHours())||0)+time);
    const activity=row.type||'سایر';
    const cause=row.note?.match(/(?:^| · )حواس‌پرتی: ([^·]+)/)?.[1]?.trim();
    if(cause)distractions.set(cause,(distractions.get(cause)||0)+1);
    types.set(activity,(types.get(activity)||0)+time);
    const label=[getSubject(row.subject).short,row.book!=='all'?row.book:'',row.chapter||'بدون فصل'].filter(Boolean).join(' · ');
    const group=groups.get(label)??{seconds:0,tests:0,correct:0,last:day};
    group.seconds+=time;group.tests+=count;group.correct+=row.correct||0;
    if(day>group.last)group.last=day;
    groups.set(label,group);
  }
  const results=exams.filter(e=>!e.deleted_at&&e.day>=start&&e.day<=end);
  const marks=results.filter(e=>written(e)&&(subject==='all'||e.subject===subject));
  const scores=subject==='all'?results.filter(e=>!written(e)):results.flatMap(sectionsOf).filter(e=>e.subject===subject);
  const sleep=Object.entries(days).filter(([day,d])=>day>=start&&day<=end&&sleepMinutes(d)&&Number(d.focus)>0);
  const focus=[false,true].map(long=>{
    const rows=sleep.filter(([,d])=>(sleepMinutes(d)!>=480)===long);
    return {count:rows.length,mean:rows.length?rows.reduce((sum,[,d])=>sum+Number(d.focus),0)/rows.length:null};
  });
  return {start,end,seconds,tests,active:daily.size,daily,focus,peak:[...slots].sort((a,b)=>b[1]-a[1])[0]?.[0],
    groups:[...groups].sort((a,b)=>b[1].seconds-a[1].seconds),types:[...types],distractions:[...distractions].sort((a,b)=>b[1]-a[1]),
    mark:marks.length?marks.reduce((sum,e)=>sum+e.percent/5,0)/marks.length:null,
    score:scores.length?scores.reduce((sum,e)=>sum+e.percent,0)/scores.length:null};
}
