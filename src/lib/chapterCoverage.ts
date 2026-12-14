import type {ProgressEntry,Session} from '../types';
import {SUBJECT_CHAPTERS,getChapterGrade} from './constants';
import {sessionProgress} from './studyWorkflow';
import {normalizeStudyDay} from './jalali';
/** Book position is an estimate, never a claim of mastery or completion. */
export function chapterCoverage(entries:ProgressEntry[],sessions:Session[],throughDay:string) {
  const through=normalizeStudyDay(throughDay);
  const records=[...entries.filter(e=>!e.id.startsWith('session-progress-')),...sessions.map(sessionProgress).filter((e):e is ProgressEntry=>!!e)].filter(e=>!e.deleted_at && normalizeStudyDay(e.day) && normalizeStudyDay(e.day)<=through).sort((a,b)=>normalizeStudyDay(b.day).localeCompare(normalizeStudyDay(a.day))||b.updated_at-a.updated_at);
  return Object.entries(SUBJECT_CHAPTERS).flatMap(([subject,chapters])=>(['دهم','یازدهم','دوازدهم'] as const).map(grade=>{
    const book=chapters.filter(c=>getChapterGrade(c)===grade);
    const latest=records.find(e=>e.subject===subject && getChapterGrade(e.chapter)===grade);
    const index=latest ? book.findIndex(c=>c===latest.chapter) : -1;
    return {subject,grade,total:book.length,chapter:latest?.chapter || '',note:latest?.note || '',percent:index<0?0:Math.floor(index/book.length*100),remaining:index<0?book.length:book.length-index,known:index>=0};
  })).filter(row=>row.total>0);
}
