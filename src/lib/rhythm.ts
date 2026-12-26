import type {Exam,Session,DailyPlan,ScheduleProposal,MistakeCard} from '../types';
import {isArchivedCard} from './recall';
import type {StudySnapshot} from './studySnapshot';
import {addDays,faNum,normalizeStudyDay,toEnNum} from './jalali';
import {SUBJECTS,getSubject,isComprehensiveExamSubject} from './constants';
import {written,sectionsOf} from './assessment';
import {planItemStatus} from './planMerge';

export type Checkin={bed?:string;wake?:string;focus?:string;energy?:string;reflection?:string};
export const normalizeText=(v='')=>toEnNum(v).replace(/ي|ى/g,'ی').replace(/ك/g,'ک').replace(/[\s‌ـًٌٍَُِّْ]+/g,'').toLowerCase();
export function taskSubject(text:string){
  const v=normalizeText(text);
  return SUBJECTS.find(s=>[s.name,s.short].some(name=>v.includes(normalizeText(name))))?.id;
}
export function clockMinutes(v=''){
  if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(v))return NaN;
  return Number(v.slice(0,2))*60+Number(v.slice(3));
}
export function sleepMinutes(entry?:Checkin){
  const duration=(clockMinutes(entry?.wake)-clockMinutes(entry?.bed)+1440)%1440;
  return duration>0?duration:null;
}
export function recentStudy(sessions:Session[],day:string){
  return sessions.filter(s=>!s.deleted_at&&normalizeStudyDay(s.day)<=day&&s.seconds>0)
    .sort((a,b)=>b.day.localeCompare(a.day)||b.created_at-a.created_at);
}
export function copySchedule(plan:DailyPlan,plans:DailyPlan[],off:string[],mode:string){
  const pending=[...new Set(plan.items.filter(t=>planItemStatus(t)!=='full').map(t=>t.text.trim()).filter(Boolean))];
  const blocked=new Set(off.map(normalizeStudyDay));
  const days=Array.from({length:off.length+3},(_,i)=>addDays(plan.day,i+1)).filter(d=>!blocked.has(d)).slice(0,mode==='next'?1:3);
  return days.map((day,index)=>{
    const seen=new Set(plans.filter(p=>!p.deleted_at&&normalizeStudyDay(p.day)===day).flatMap(p=>p.items.map(t=>t.text.trim())));
    return {day,wake_time:'',items:pending.filter((text,i)=>(mode!=='split'||i%3===index)&&!seen.has(text))};
  }).filter(p=>p.items.length);
}
export function nextStep(s:StudySnapshot,latest?:Session,detail='',entry?:Checkin){
  const t=s.today;
  const task=s.planToday?.items.find(i=>planItemStatus(i)!=='full'&&i.text.trim());
  if(t.timerRunning)return `الان ${[t.activeSubject,detail].filter(Boolean).join('، ')} می‌خوانی. همین پارت را ادامه بده و در پایان یک نکته را از حفظ توضیح بده.`;
  if(t.isDayOff)return 'امروز را برای استراحت کنار گذاشتی. کارهای فردا را فقط اگر لازم است مرتب کن.';
  const duration=faNum(Math.min(entry?.focus==='1'||entry?.energy==='1'?10:25,t.remainingGoalMinutes||15));
  if(task)return `کار بعدی برنامه: ${task.text.slice(0,140)}. با ${duration} دقیقه شروع کن؛ بعد مشخص کن کجای کار مانده.`;
  if(s.mistakes.dueToday)return `از ${faNum(s.mistakes.dueToday)} کارت موعددار، ${faNum(Math.min(5,s.mistakes.dueToday))} کارت را مرور کن. اول جواب را از حافظه بگو.`;
  if(!t.remainingGoalMinutes)return 'به هدف زمانی امروز رسیدی. یک مورد برای شروع فردا یادداشت کن و استراحت کن.';
  if(latest)return `آخرین پارتت ${getSubject(latest.subject).name} ${latest.chapter||''} بود. اگر اولویت دیگری نداری، ${duration} دقیقه همین مبحث را بدون نگاه به جزوه بازیابی کن.`;
  return 'برای انتخاب پارت بعدی هنوز داده‌ای ندارم. امروز کدام درس و فصل اولویت دارد؟';
}
export function coachBrief(s:StudySnapshot,sessions:Session[],exams:Exam[],detail:string,entry?:Checkin){
  const rows=recentStudy(sessions,s.today.day);
  const next=nextStep(s,rows[0],detail,entry);
  const results=exams.filter(e=>!e.deleted_at&&e.day<=s.today.day).sort((a,b)=>b.day.localeCompare(a.day)||b.created_at-a.created_at);
  const markRows=results.filter(written);
  const testRows=results.flatMap(e=>isComprehensiveExamSubject(e.subject)&&!written(e)?[e,...sectionsOf(e)]:sectionsOf(e));
  const examSummary=(subject?:string)=>{
    const recent=(list:Exam[],limit:number)=>list.filter(e=>!subject||e.subject===subject).slice(0,limit).map(e=>{
      const value=written(e)?e.percent/5:e.percent;
      return `${getSubject(e.subject).short} ${faNum(+value.toFixed(2))}${written(e)?' از ۲۰':'٪'} (${e.day})`;
    }).join('، ')||'ثبت نشده';
    return {written:recent(markRows,5),tests:recent(testRows,6)};
  };
  const scores=examSummary();
  const facts=[`امروز ${faNum(s.today.minutes)} دقیقه مطالعه و ${faNum(s.today.tests)} تست ثبت شده. تا هدف زمانی ${faNum(s.today.remainingGoalMinutes)} دقیقه مانده.`,
    s.today.timerRunning?`تایمر فعال: ${s.today.activeSubject} ${detail}`:'تایمر فعال نیست.',
    ...rows.slice(0,4).map(r=>`${r.day}، ${getSubject(r.subject).name}، ${[r.chapter,r.goftar].filter((x,i,a)=>x&&(!i||!a[0]?.includes(x))).join(' ')}، ${r.type}، ${faNum(Math.round(r.seconds/60))} دقیقه`),
    `تشریحی: ${scores.written}`,`تستی: ${scores.tests}`,
    entry?`بیداری واقعی: ${entry.wake||'نامعلوم'}، خواب به دقیقه: ${sleepMinutes(entry)??'نامعلوم'}، انرژی و تمرکز از ۵: ${entry.energy||'؟'} و ${entry.focus||'؟'}`:'',
  ].filter(Boolean);
  return {next,facts,rows,examSummary,lowEnergy:Number(entry?.energy||5)<=2||Number(entry?.focus||5)<=2,summary:[...facts,`پیشنهاد مشروط به سؤال کاربر: ${next}`].join('\n')};
}
export function localAnswer(message:string,s:StudySnapshot,brief:ReturnType<typeof coachBrief>){
  const intro='گزارش محلی از ثبت‌های خودت\n';
  if(/آزمون|تشریحی|نمره|درصد|کارنامه|امتحان|نهایی/.test(message)){
    const scores=brief.examSummary(taskSubject(message));
    if(/تشریحی|نهایی/.test(message))return intro+`تشریحی: ${scores.written}\nیک سؤال را بدون نگاه به کتاب کامل بنویس. کنار پاسخ‌نامه برای هر بخش جاافتاده مشخص کن کدام واژه یا مرحله کم بوده.`;
    return intro+(/درصد|تستی/.test(message)?'':`تشریحی: ${scores.written}\n`)+`تستی: ${scores.tests}\nاز درصد به‌تنهایی نمی‌شود علت غلط‌ها یا رتبه را تعیین کرد.`;
  }
  if(/لایتنر|کارت/.test(message))return intro+`${faNum(s.mistakes.dueToday)} کارت برای مرور داری؛ ${faNum(s.mistakes.overdue)} کارت از روزهای قبل مانده.`;
  if(/خواب|بیدار/.test(message))return intro+(brief.facts.find(f=>f.startsWith('بیداری'))||'دادهٔ خواب در این گفتگو در دسترس نیست.')+'\nبرای بیداری ۵ صبح، ساعت ۲۱ تا ۵ فرصت ۸ ساعت خواب می‌دهد. اگر دیر خوابیدی، اولویت با خواب کافی است.';
  const subject=taskSubject(message);
  if(/انگیزه|خسته|بی[‌ ]?حال|حواس|تمرکز|انرژی|حال ندارم/.test(message)||brief.lowEnergy&&/چی بخونم|بعدی/.test(message)){
    if(s.today.isDayOff&&!s.today.timerRunning)return intro+brief.next;
    const focus=subject?getSubject(subject).name:s.today.activeSubject||s.planToday?.items.find(i=>planItemStatus(i)!=='full')?.text||brief.rows[0]?.chapter||(brief.rows[0]&&getSubject(brief.rows[0].subject).name);
    return intro+brief.facts[0]+'\n'+(focus?`فقط روی «${focus}» بمان. `:'یک مبحث کوتاه انتخاب کن. ')+'اگر خواب‌آلودی اول استراحت کن. وگرنه اعلان‌ها را ببند و ۱۰ دقیقه فقط یک سؤال را حل کن. آخرش ببین می‌توانی راه‌حل را بدون جزوه توضیح بدهی یا به وقفه نیاز داری.';
  }
  if(subject){
    const row=brief.rows.find(r=>r.subject===subject);
    const name=getSubject(subject).name;
    const week=s.subjects.studiedLast7Days.find(r=>r.subject===subject)?.minutes||0;
    return intro+`${name} در ۷ روز اخیر: ${faNum(week)} دقیقه. `+(row?`آخرین ثبت: ${row.day} ${row.chapter||row.goftar||name}.\nاول ۱۰ دقیقه نکته‌های همین پارت را بدون جزوه بنویس. فقط بخش‌هایی را دوباره بخوان که جا افتاده‌اند.`:'برای این درس پارتی پیدا نکردم. کدام فصل را می‌خوانی؟');
  }
  if(/فردا/.test(message)){
    const pending=s.planToday?.items.filter(i=>planItemStatus(i)!=='full').slice(0,3).map(i=>i.text);
    return intro+(pending?.length?`برای فردا از این کارهای ناتمام امروز شروع کن، به شرطی که تا امشب تمام نشوند:\n${pending.join('\n')}\nبعد از اولین ۲۵ دقیقه، زمان لازم برای ادامه را بسنج.`:'برای پیشنهاد فردا، اولویت درسی و ساعت آزاد فردایت را مشخص کن.');
  }
  if(/هفته|هفتگی/.test(message))return intro+`در ۷ روز اخیر ${faNum(s.last7Days.minutes)} دقیقه در ${faNum(s.last7Days.activeDays)} روز فعال مطالعه کردی.\n`+s.subjects.studiedLast7Days.map(r=>`${getSubject(r.subject).name}: ${faNum(r.minutes)} دقیقه`).join('، ');
  if(/وضعیت|چی بخونم|بعدی|گزارش امروز|الان چ|چقدر خوندم|پارت بعد|برنامه|تمرکز/.test(message))return intro+brief.facts[0]+'\n'+brief.next;
  return '';
}

export function validSchedule(plan:ScheduleProposal,wake:string,limit:number){
  let previous=clockMinutes(wake),total=0;
  if(!Number.isFinite(previous)||!Array.isArray(plan?.blocks)||!plan.blocks.length)return false;
  for(const b of plan.blocks){
    if(!b||![b.subject,b.time,b.topic].every(v=>typeof v==='string'&&v.trim())||!['test','study','review'].includes(b.type))return false;
    const range=toEnNum(b.time).split(/\s*[-–—]\s*/).map(clockMinutes);
    const [start,end]=range;
    if(range.length!==2||!(start>=previous&&end>start&&end<=1260))return false;
    previous=end;total+=end-start;
  }
  return total<=limit&&[plan.title,plan.description].every(v=>typeof v==='string');
}

export function localSchedule(day:string,wake:string,limit:number,priority:string[],sessions:Session[],plans:DailyPlan[],cards:MistakeCard[],exams:Exam[]):ScheduleProposal{
  const blocks:ScheduleProposal['blocks']=[];
  let time=clockMinutes(wake)+30;
  const clock=(m:number)=>[Math.floor(m/60),m%60].map(n=>String(n).padStart(2,'0')).join(':');
  const add=(subject:string,topic:string,type:typeof blocks[number]['type'],minutes:number)=>{
    const duration=Math.min(minutes,limit,1260-time);
    if(!(duration>=10))return;
    blocks.push({subject,topic,time:`${clock(time)} - ${clock(time+duration)}`,type,color:type==='review'?'emerald':'blue'});
    time+=duration+10;limit-=duration;
  };
  const rows=recentStudy(sessions,addDays(day,-1));
  const pending=plans.filter(p=>!p.deleted_at&&[day,addDays(day,-1)].includes(p.day)).sort((a,b)=>b.day.localeCompare(a.day)).flatMap(p=>p.items.filter(t=>planItemStatus(t)!=='full').map(t=>t.text.trim()));
  for(const text of [...new Set(pending)].filter(Boolean).slice(0,3))add('برنامهٔ خودت',text,'study',45);
  const due=cards.filter(c=>!c.deleted_at&&!isArchivedCard(c)&&c.next_review&&c.next_review<=day).length;
  if(due)add('لایتنر',`مرور از میان ${faNum(due)} کارت موعددار`,'review',Math.min(30,Math.max(10,2*due)));
  const lastMark=exams.filter(e=>!e.deleted_at&&written(e)&&e.day<day).sort((a,b)=>b.day.localeCompare(a.day))[0];
  const ids=[...new Set([...priority.map(taskSubject),lastMark?.subject,...rows.map(r=>r.subject)])];
  for(const id of ids){
    if(!id)continue;
    const row=rows.find(r=>r.subject===id);
    const topic=row?.chapter||row?.goftar||'مبحث منتخب';
    add(getSubject(id).name,id===lastMark?.subject?'بازنویسی پاسخ‌های آخرین امتحان تشریحی و مقایسه با پاسخ‌نامه':`بازیابی و تمرین: ${topic}`,'study',45);
  }
  return {day,wake_time:wake,blocks,title:'پیش‌نویس محلی فردا',description:'بر پایهٔ کارهای ناتمام، مرورها، اولویت‌ها و ثبت‌های خودت. ساعت‌ها پیشنهادی‌اند؛ پیش از افزودن با زمان آزاد و برنامهٔ قبلی تطبیق بده.'};
}
