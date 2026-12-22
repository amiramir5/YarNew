import {test} from 'node:test';
import assert from 'node:assert/strict';
import {scoreNumber,pasokhResults,sectionsOf,readExamNote} from '../src/lib/assessment';
import {mapDatabaseToExam,mapExamToDatabase} from '../src/lib/schemaValidator';
import {localSchedule,validSchedule,coachBrief,localAnswer,copySchedule,sleepMinutes,normalizeText} from '../src/lib/rhythm';
import {periodReport} from '../src/lib/period';
import {buildStudySnapshot} from '../src/lib/studySnapshot';
import {generateIntelligentDailyPlan} from '../src/lib/studyPlanning';
import {createSheet,sheetBreakdown} from '../src/lib/simulator';
import type {Exam,DailyPlan,Session,AppSettings} from '../src/types';

const day='2026-12-22';
const next='2026-12-23';
const session={day,subject:'chem',chapter:'محلول‌ها',seconds:3600,created_at:+new Date(day+'T12:00:00'),correct:7,wrong:2,blank:1} as Session;
const mark={id:'e',day,subject:'chem',percent:93.75,note:'خط اول\nخط دوم',assessment:{kind:'written'}} as Exam;
const paper={...mark,subject:'comprehensive',percent:40,assessment:{kind:'sections',scores:{chem:70,phy:10}}} as Exam;
const plan={day,items:[{text:'فیزیک'},{text:'شیمی'},{text:'شیمی'},{text:'ریاضی',done:true}]} as DailyPlan;
const settings={dailyGoalMinutes:600} as AppSettings;

test('Persian decimal scores and normalized search',()=>{
  assert.equal(scoreNumber('۱۸٫۷۵'),18.75);assert.equal(scoreNumber('-۲۵٪'),-25);
  assert.ok(Number.isNaN(scoreNumber('')));assert.equal(normalizeText('فيزيك ۱'),normalizeText('فیزیک۱'));
});
test('wire metadata round trips; malformed old notes preserved',()=>{
  for(const exam of [mark,paper]){
    const back=mapDatabaseToExam(mapExamToDatabase(exam,'user'));
    assert.deepEqual(back.assessment,exam.assessment);assert.equal(back.note,exam.note);assert.equal(back.percent,exam.percent);
  }
  const note='KY:assessment:1\ninvalid\nlegacy';assert.deepEqual(readExamNote(note),{note});
  assert.deepEqual(sectionsOf(mark),[]);assert.deepEqual(sectionsOf(paper).map(e=>e.percent),[70,10]);
});
test('Pasokhname scores only complete papers with valid keys and unique numbers',()=>{
  const questions=[1,2,3].map(questionNumber=>({questionNumber,selectedOption:questionNumber,correctOption:1,timeSpentSeconds:20}));
  const p={questions,title:'تجربی',status:'completed',subject:'',sections:[{subject:'شیمی',questionCount:2},{subject:'فیزیک',questionCount:1}]};
  const rows=pasokhResults({exams:[p,{...p,status:'in_progress'},{...p,questions:[questions[0],...questions.slice(0,2)]},{...p,questions:questions.map(q=>({...q,correctOption:null}))}]});
  assert.equal(rows.length,1);assert.equal(rows[0].duration,1);assert.deepEqual(rows[0].scores,{chem:'33.3',phy:'-33.3'});
});
test('sleep across midnight, missing values and equal clocks',()=>{
  assert.equal(sleepMinutes({bed:'21:00',wake:'05:00'}),480);assert.equal(sleepMinutes({wake:'05:00'}),null);assert.equal(sleepMinutes({bed:'05:00',wake:'05:00'}),null);
});
test('period separates written and section grades and excludes deleted rows',()=>{
  const report=periodReport([session,{...session,deleted_at:1}],[mark,paper],{[day]:{bed:'21:00',wake:'05:00',focus:'4'}},day,7,'chem');
  assert.equal(report.seconds,3600);assert.equal(report.tests,10);assert.equal(report.mark,18.75);assert.equal(report.score,70);assert.equal(report.focus[1].mean,4);
});
test('task distribution skips days off, duplicates and completed work',()=>{
  const rows=copySchedule(plan,[],[next],'split');assert.deepEqual(rows.map(x=>x.items),[['فیزیک'],['شیمی']]);assert.equal(rows[0].day,'2026-12-24');
  assert.deepEqual(copySchedule(plan,[{...plan,day:next}],[],'next'),[]);
});
test('local agenda respects time budget; invalid model schedules rejected',()=>{
  const draft=localSchedule(next,'05:00',60,[],[session],[plan],[],[]);
  assert.equal(draft.blocks[0].topic,'فیزیک');assert.ok(validSchedule(draft,'05:00',60));assert.ok(!validSchedule(draft,'05:00',59));
  assert.ok(!validSchedule({...draft,blocks:[draft.blocks[0],draft.blocks[0]]},'05:00',120));
  assert.equal(localSchedule(next,'05:00',60,[],[],[],[],[]).blocks.length,0);
});
test('assistant uses live subject, separates written evidence and omits private reflection',()=>{
  const snapshot=buildStudySnapshot({sessions:[session],exams:[mark,paper],mistakes:[],plans:[plan],settings,isTimerRunning:true,activeTimerSubject:'phy'});
  snapshot.today.day=day;
  const brief=coachBrief(snapshot,[session],[mark,paper],'موج',{reflection:'محرمانه'});
  assert.match(brief.next,/موج/);assert.doesNotMatch(brief.summary,/محرمانه/);assert.match(localAnswer('امتحان تشریحی',snapshot,brief),/از ۲۰/);
  assert.match(localAnswer('شیمی',snapshot,brief),/محلول/);
  assert.doesNotMatch(localAnswer('درصد فیزیک',snapshot,brief),/شیمی|از ۲۰/);
  assert.match(localAnswer('درصد فیزیک',snapshot,brief),/۱۰٪/);
  assert.match(localAnswer('درصد آزمون',snapshot,brief),/جامع ۴۰٪/);
});
test('old hours do not inflate capacity and day off stays empty',()=>{
  const input={targetDay:next,settings,exams:[],plans:[],mistakes:[],sessions:[session,{...session,day:'2025-12-01',seconds:999999}]};
  assert.ok(generateIntelligentDailyPlan(input).targetTotalMinutes<=90);
  assert.equal(generateIntelligentDailyPlan({...input,settings:{...settings,daysOff:[next]}}).blocks.length,0);
  assert.equal(generateIntelligentDailyPlan({...input,targetDay:day,settings:{...settings,dailyGoalMinutes:60}}).blocks.length,0);
});
test('low energy suggests one short task using the recent chapter and respects a rest day',()=>{
  const snapshot=buildStudySnapshot({sessions:[session],exams:[],mistakes:[],plans:[],settings});
  snapshot.today.day=day;
  const brief=coachBrief(snapshot,[session],[],'',{energy:'2'});
  assert.match(localAnswer('الان چی بخونم؟',snapshot,brief),/محلول‌ها.*۱۰ دقیقه/);
  snapshot.today.isDayOff=true;
  assert.match(localAnswer('تمرکز ندارم',snapshot,coachBrief(snapshot,[session],[],'')),/استراحت کنار گذاشتی/);
});
test('sheet thirds count every response exactly once',()=>{
  const parts=sheetBreakdown({...createSheet('12341',0),answers:[1,0,2,4,1],milliseconds:[1000,2000,3000,4000,5000]});
  assert.deepEqual(parts.map(p=>p.correct),[1,0,2]);assert.equal(parts.reduce((n,p)=>n+p.seconds,0),15);
});
