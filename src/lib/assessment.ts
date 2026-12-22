import type {Exam} from '../types';
import {SUBJECTS, isComprehensiveExamSubject} from './constants';
import {calcKonkoorPercent, toEnNum, studyDayKey} from './jalali';

export type Assessment = {kind:'written'|'percent'|'raw'|'sections'; scores?:Record<string,number>};
export const written = (e:Exam) => e.assessment?.kind === 'written';
export const scoreNumber = (value:string) => {
  const v = toEnNum(value.trim()).replace(/[٫,/]/g,'.').replace(/٪|%/g,'');
  return /^-?\d+(\.\d+)?$/.test(v) ? Number(v) : NaN;
};
export const validPercent = (n:number) => Number.isFinite(n) && n>=-33.34 && n<=100;
export function sectionsOf(e:Exam):Exam[] {
  if (written(e)) return [];
  if (!isComprehensiveExamSubject(e.subject)) return [e];
  return Object.entries(e.assessment?.scores || {}).map(([subject,percent])=>({
    ...e, subject, percent, correct:0, wrong:0, blank:0, duration:0, assessment:{kind:'percent'},
  }));
}

// Only the wire format uses the existing text column. Plain legacy notes stay untouched.
const marker = 'KY:assessment:1\n';
export function examWireNote(e:Exam) {
  return e.assessment ? marker+JSON.stringify(e.assessment)+'\n'+(e.note||'') : e.note || '';
}
export function readExamNote(note:string):Pick<Exam,'note'|'assessment'> {
  if (typeof note!=='string' || !note.startsWith(marker)) return {note:note||''};
  const end=note.indexOf('\n',marker.length);
  if(end<0) return {note};
  try {
    const data=JSON.parse(note.slice(marker.length,end));
    if(['written','percent','raw'].includes(data.kind)) return {note:note.slice(end+1),assessment:{kind:data.kind}};
    if(data.kind==='sections' && data.scores && Object.entries(data.scores).every(([id,n])=>SUBJECTS.some(s=>s.id===id)&&validPercent(n as number)))
      return {note:note.slice(end+1),assessment:{kind:'sections',scores:data.scores}};
  } catch { /* preserve unrecognized notes */ }
  return {note};
}

type Question={questionNumber:number;correctOption:number|null;selectedOption:number|null;timeSpentSeconds?:number};
type Paper={title:string;subject:string;status:string;completedAt?:string;questions:Question[];sections?:{subject:string;questionCount:number}[]};
export function pasokhResults(data:{exams?:Paper[]}) {
  if(!Array.isArray(data?.exams)) return [];
  return data.exams.flatMap(p=>{
    if(p?.status!=='completed'||!Array.isArray(p.questions)||!p.questions.length||p.questions.some(q=>!Number.isInteger(q?.questionNumber))||p.sections!=null&&!Array.isArray(p.sections)) return [];
    const groups=p.sections?.length?p.sections:[{subject:p.subject,questionCount:p.questions.length}];
    const stats=new Map<string,{correct:number;wrong:number;blank:number}>();
    let count=0,seconds=0;
    for(const group of groups){
      if(!Number.isInteger(group?.questionCount)||group.questionCount<=0) return [];
      const label=String(group.subject||'').replace(/[‌\s]/g,'');
      const subject=SUBJECTS.find(s=>label.includes(s.name.replace(/[‌\s]/g,''))||label===s.short||label===s.id)?.id;
      if(!subject) return [];
      const row=stats.get(subject)||{correct:0,wrong:0,blank:0};
      const qs=p.questions.filter(q=>q.questionNumber>count&&q.questionNumber<=count+group.questionCount);
      if(qs.length!==group.questionCount) return [];
      for(const q of qs){
        if(![1,2,3,4].includes(q.correctOption as number)||![null,1,2,3,4].includes(q.selectedOption))return [];
        row[q.selectedOption===null?'blank':q.selectedOption===q.correctOption?'correct':'wrong']++;
        if(Number.isFinite(q.timeSpentSeconds)) seconds+=Math.max(0,q.timeSpentSeconds!);
      }
      count+=group.questionCount;
      stats.set(subject,row);
    }
    if(count!==p.questions.length || new Set(p.questions.map(q=>q.questionNumber)).size!==count)return [];
    const scores=Object.fromEntries([...stats].map(([id,s])=>[id,String(calcKonkoorPercent(s.correct,s.wrong,s.blank))]));
    const date=new Date(p.completedAt||'');
    return [{title:String(p.title||'پاسخنامه').slice(0,120),day:Number.isFinite(+date)?studyDayKey(date):'',duration:Math.round(seconds/60),scores,first:[...stats][0]}];
  });
}
