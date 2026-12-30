import type {DailyPlan, PlanItem, Session, StudyPath} from '../types';
import {normalizePositionText, parseChapterPosition} from './chapterPosition';
import {getChaptersForSubjectAndBook, getSubject, getTopicsForSubjectAndChapter} from './constants';
import {addDays, faNum, normalizeStudyDay} from './jalali';
import {planItemStatus} from './planMerge';
import {normalizeText, taskSubject} from './rhythm';

const grades = ['دهم','یازدهم','دوازدهم'];
const alias = (text:string) => normalizeText(text).replace(/آی‌?کیو|ایکیو/g,'iq');
export function studyInfo(input:string) {
  const text = normalizePositionText(input).replace(/[+؛]/g,' ');
  const pos = parseChapterPosition(text);
  const book = text.match(/(?:زیست(?:‌شناسی)?|ریاضی|فیزیک|شیمی)\s*([123])(?![\d.:٫]|\s*(?:تست|دقیقه|ساعت|صفحه))/);
  const numericGrade=text.match(/(?:پایه|زیست|شیمی|فیزیک|ریاضی)\s*(10|11|12)(?!\d|\s*(?:تست|صفحه|دقیقه))/);
  const grade = pos.grade || (book ? grades[Number(book[1])-1] : numericGrade ? grades[Number(numericGrade[1])-10] : undefined);
  const review = /مرور|جمع‌بندی|جمع بندی/.test(text);
  const unfinished = /به[‌ ]?جز|بجز|غیر از|به استثنا|منهای|باقی[‌ ]?(?:مان|موند|است|هست)|جا ماند|مونده|مانده|هنوز|نشد|نکرد|نرسید|نیست|ناتمام|ناقص|باید|قراره|می[‌ ]?خوا|تا پایان|تا آخر|هدف|برای اتمام|\?|؟/;
  const finished = !unfinished.test(text) &&
    /(?:اتمام|پایان|تکمیل)\s*(?:مرور\s*)?(?:فصل|ف\s*\d)|(?:فصل\s*\S+|ف\s*\d+)\s*(?:رو |را )?(?:تموم|تمام|کامل)(?: شد| کردم|$)|^(?:اتمام|پایان)\s*مرور$/.test(text);
  return {...pos, grade, review, finished};
}

function durationMinutes(raw:string) {
  const hours = raw.match(/(?:^|[^\d.٫:])(\d+(?:[.٫]\d+)?|یک|نیم)\s*ساعت(?:\s*و\s*(نیم|ربع))?/);
  const minutes = raw.match(/(?:^|[^\d.٫:])(\d+)\s*دقیقه/);
  if (hours || minutes) {
    const h = hours?.[1];
    const value = h === 'یک' ? 1 : h === 'نیم' ? 0.5 : Number(h?.replace('٫','.') || 0);
    return Math.round(value * 60) + (hours?.[2] === 'نیم' ? 30 : hours?.[2] === 'ربع' ? 15 : 0) + Number(minutes?.[1] || 0);
  }
  // A standalone H:MM can be a duration. Explicit clock times are not durations.
  if (/(?:ساعت|از|تا|شروع|پایان)\s*\d+:|\d+:\d+\s*(?:صبح|شب|عصر|ظهر|تا|[-–])/.test(raw)) return 0;
  const clock = raw.match(/(?:^|[\s+،])(\d{1,2}):([0-5]\d)(?=$|[\s+،])/);
  return clock ? Number(clock[1])*60 + Number(clock[2]) : 0;
}

export function inferTask(text:string, paths:StudyPath[], explicit?:string):Partial<PlanItem> {
  const raw = normalizePositionText(text);
  const subject = explicit || taskSubject(raw);
  const candidates = paths.filter(p=> !p.archivedAt && (!subject || p.subject===subject) &&
    [p.name, p.name.replace(/^(?:زیست(?:‌شناسی)?|شیمی|فیزیک|ریاضی)\s*/, '')].some(name=>alias(name).length>=2 && alias(raw).includes(alias(name))));
  const path = candidates.length===1 ? candidates[0] : undefined;
  const amount = raw.match(/(?:^|[\s+،])(\d+)\s*(تست|صفحه|سؤال|سوال)(?![\p{L}])/u);
  const minutes = durationMinutes(raw);
  return {
    ...(subject || path ? {subject:subject || path?.subject}:{}),
    ...(path ? {pathId:path.id}:{}),
    ...(amount && Number(amount[1]) ? {targetAmount:Number(amount[1]),targetUnit:amount[2]}:{}),
    ...(minutes>0 && minutes<=720 ? {plannedMinutes:minutes}:{}),
  };
}

export function timerFields(subject:string,text:string,path='') {
  const info = studyInfo(text);
  const book = info.grade || studyInfo(path).grade || 'all';
  const chapter = book==='all' ? '' : getChaptersForSubjectAndBook(subject,book).find(c=>parseChapterPosition(c).chapter===info.chapter && info.chapter) || '';
  const goftar = chapter && info.goftar ? getTopicsForSubjectAndChapter(subject,chapter).find(t=>parseChapterPosition(t).goftar===info.goftar) || '' : '';
  return {book,chapter,goftar};
}

export type ChapterDue = {key:string; title:string; subject:string; due:string; stage:number; ignored:boolean};
// Derive from persisted evidence so editing/deleting the source never leaves an orphan reminder.
export function chapterQueue(sessions:Session[], plans:DailyPlan[], flags:Record<string,boolean>, today:string, paths:StudyPath[]=[]):ChapterDue[] {
  const events = new Map<string,{subject:string;grade:string;chapter:number;start:string;reviews:Set<string>}>();
  function record(day:string,subject:string,text:string,context='',isReview=false) {
    const at=normalizeStudyDay(day);
    if(!at || at>today || !subject) return;
    const info=studyInfo(text), fallback=studyInfo(context);
    const grade=info.grade || fallback.grade, chapter=info.chapter || fallback.chapter;
    if(!info.finished || !grade || !chapter) return;
    const id=`${subject}:${grade}:${chapter}`;
    const entry=events.get(id) || {subject,grade,chapter,start:'',reviews:new Set<string>()};
    if(info.review || isReview) entry.reviews.add(at);
    else if(at>entry.start) entry.start=at;
    events.set(id,entry);
  }
  for(const s of sessions) {
    if(s.deleted_at || !(s.seconds>0)) continue;
    const [note]=(s.note||'').split(' · ');
    const context=[s.book,s.chapter,s.pathName].filter(Boolean).join(' ');
    record(s.day,s.subject,note,context,s.type?.includes('مرور'));
    if(s.pathPosition && !studyInfo(note).finished) record(s.day,s.subject,s.pathPosition,context,s.type?.includes('مرور'));
  }
  const scheduled = new Map<string,{day:string;done:boolean}>();
  for(const p of plans) if(!p.deleted_at) for(const item of p.items) {
    const done=planItemStatus(item)==='full';
    const effectiveDay=normalizeStudyDay(item.completedDay || p.day);
    for(const key of item.reviewKeys || []) scheduled.set(key,{day:effectiveDay,done});
    if(done && !item.reviewKeys?.length) {
      const path=paths.find(p=>p.id===item.pathId);
      record(effectiveDay,item.subject || path?.subject || taskSubject(item.text) || '',item.text,path?.name);
    }
  }
  const queue:ChapterDue[]=[];
  for(const [id,e] of events) {
    if(!e.start) continue;
    const reviews=[...e.reviews].filter(day=>day>e.start).sort();
    let last=e.start;
    for(let stage=0;stage<3;stage++) {
      const key=`chapter:${id}:${e.start}:${stage}`;
      const linked=scheduled.get(key);
      const completed=[linked?.done ? linked.day : '',...reviews].filter(d=>d>last && d<=today).sort()[0];
      if(completed) {last=completed;continue;}
      if(linked) break;
      queue.push({key,subject:e.subject,title:`${getSubject(e.subject).name} ${e.grade}، فصل ${faNum(e.chapter)}`,stage,
        due:addDays(last,[7,14,24][stage]),ignored:!!flags[key]});
      break;
    }
  }
  return queue.sort((a,b)=>a.due.localeCompare(b.due));
}
