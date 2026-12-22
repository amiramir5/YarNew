import type { Exam, Session } from '../types';
import {addDays, normalizeStudyDay} from './jalali';

export function studyTotals(rows: Session[], day: string, timerDay: string, elapsed: number) {
  let totalSecs = timerDay === day ? elapsed : 0;
  let totalTests = 0;
  for (const row of rows) {
    if (!row || row.deleted_at || normalizeStudyDay(row.day) !== day) continue;
    totalSecs += row.seconds || 0;
    totalTests += (row.correct || 0) + (row.wrong || 0) + (row.blank || 0);
  }
  return {totalSecs, totalTests};
}

export function weightedScore(rows: Pick<Exam,'percent'|'subject'>[], weights: Record<string,string>) {
  let sum=0, total=0;
  for(const row of rows){
    const weight=Number(weights[row.subject]);
    if(!Number.isFinite(weight) || weight<=0 || !Number.isFinite(row.percent)) return null;
    sum+=weight*row.percent;
    total+=weight;
  }
  return total ? sum/total : null;
}

export function weekSummary(rows:Session[],start:string){
  let seconds=0, previous=0, correct=0, tests=0;
  const bySubject=new Map<string,number>();
  for(const row of rows){
    if(row.deleted_at) continue;
    const day=normalizeStudyDay(row.day);
    if(day>=addDays(start,-7) && day<start) previous+=row.seconds;
    if(!day || day<start || day>=addDays(start,7)) continue;
    seconds+=row.seconds;
    correct+=row.correct||0;
    tests+=(row.correct||0)+(row.wrong||0)+(row.blank||0);
    bySubject.set(row.subject,(bySubject.get(row.subject)||0)+row.seconds);
  }
  return {seconds,previous,correct,tests,bySubject:[...bySubject].sort((a,b)=>a[1]-b[1])};
}
