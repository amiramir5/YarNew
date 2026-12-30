import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chapterQueue,inferTask,studyInfo,timerFields} from '../src/lib/smartStudy';
import {createStudyPath} from '../src/lib/studyPaths';
import {movePlanItem} from '../src/lib/planMerge';
import {testTotals} from '../src/lib/sessionTotals';
import type {Session,DailyPlan,PlanItem} from '../src/types';

const day='2026-12-01';
test('durations distinguish decimals, fractional hours, durations and appointments',()=>{
  for (const text of ['زیست ۳ ۱.۵ ساعت','شیمی ۲ ۱ ساعت و نیم','۱٫۵ ساعت','فیزیک ۳۰ تست ۱:۳۰','یک ساعت و ۳۰ دقیقه']) {
    assert.equal(inferTask(text,[]).plannedMinutes,90,text);
  }
  assert.equal(inferTask('نیم ساعت',[]).plannedMinutes,30);
  for (const text of ['ساعت ۸:۳۰','از ۸:۳۰ تا ۱۰:۰۰','۱:۶۰']) assert.equal(inferTask(text,[]).plannedMinutes,undefined);
});

test('exceptions to completion do not schedule a whole chapter',()=>{
  for(const note of ['زیست دوازدهم اتمام فصل ۳ به جز گفتار آخر','زیست یازدهم اتمام فصل ۴ باقی ماند','پایان ف۳ بجز گ۲']) {
    assert.equal(studyInfo(note).finished,false);
  }
  assert.equal(studyInfo('زیست دوازدهم اتمام فصل ۳').finished,true);
});

test('volume and answer counts are distinct and never double counted',()=>{
  const note='زیست · حجم بدون تفکیک: 20 تست · مسیر: پایه';
  assert.deepEqual(testTotals([{correct:10,wrong:5,blank:15,note},{correct:0,wrong:0,blank:0,note}]),
    {total:50,answered:15,blank:15,unscored:20});
});
const session=(note:string,extra:Partial<Session>={})=>({subject:'bio',book:'دوازدهم',chapter:'فصل ۳',seconds:1200,day,note,...extra} as Session);
const plan=(item:PlanItem,date=day)=>({id:'a',day:date,items:[item],wake_time:''} as DailyPlan);

test('Persian shorthand prefills the matching book, chapter, topic and unambiguous path',()=>{
  const path=createStudyPath({subject:'bio',name:'زیست IQ'});
  const text='زیست ۳ اتمام ف۲ + ۶۰ تست IQ ۹۰ دقیقه';
  assert.deepEqual(inferTask(text,[path]),{subject:'bio',pathId:path.id,targetAmount:60,targetUnit:'تست',plannedMinutes:90});
  assert.equal(inferTask(text,[path,{...path,id:'other'}]).pathId,undefined);
  assert.equal(studyInfo('زیست ۳ تست').grade,undefined);
  const fields=timerFields('bio','زیست 3 شروع مطالعه گ3 فصل 4 + تست زنی گفتار بعدی');
  assert.match(fields.chapter,/دوازدهم: فصل ۴/);
  assert.match(fields.goftar,/گفتار ۳/);
});

test('a goal, a partial task, a single topic or a negative note never schedule a whole chapter',()=>{
  const notes=['اتمام گفتار ۲ فصل ۳','فصل ۴ شروع شد','اتمام فصل ۳ نشد','تا پایان فصل ۳','مرور فصل ۳','باید فصل ۳ رو تموم کنم','اتمام مرور فصل ۳'];
  const plans=[plan({text:'زیست ۳ اتمام ف۳',done:false,status:'partial'}),plan({text:'زیست ۳ اتمام ف۳',done:false})];
  assert.deepEqual(chapterQueue(notes.map(n=>session(n)),plans,{},day),[]);
  assert.deepEqual(chapterQueue([session('اتمام فصل ۳',{deleted_at:1})],[],{},day),[]);
});

test('chapter suggestions are distinct per grade, deduplicated, reversible and leave legacy data intact',()=>{
  const legacy=plan({id:'session-review-old',text:'مرور هفتگی زیست',done:false,status:'partial',progressAmount:5});
  const before=structuredClone(legacy);
  const sessions=[session('اتمام فصل ۳'),session('فصل سوم رو تموم کردم'),session('اتمام ف۳',{book:'دهم'})];
  const queue=chapterQueue(sessions,[legacy],{},day);
  assert.equal(queue.length,2);
  assert.equal(queue[0].due,'2026-12-08');
  assert.equal(chapterQueue(sessions,[],{[queue[0].key]:true},day)[0].ignored,true);
  assert.deepEqual(legacy,before);
});

test('combined reviews advance only after completion, including late reviews',()=>{
  const sessions=[session('اتمام فصل ۳'),session('اتمام فصل ۴')];
  const reviewKeys=chapterQueue(sessions,[],{},day).map(q=>q.key);
  const review={id:'x',text:'مرور',done:false,reviewKeys};
  assert.deepEqual(chapterQueue(sessions,[plan(review,'2026-12-08')],{},day),[]);
  const next=chapterQueue(sessions,[plan({...review,done:true,completedDay:'2026-12-10'},'2026-12-08')],{},'2026-12-10');
  assert.deepEqual(next.map(q=>q.due),['2026-12-24','2026-12-24']);
  const events=[sessions[0],session('اتمام مرور ف۳',{day:'2026-12-10'}),session('اتمام مرور ف۳',{day:'2026-12-24'})];
  assert.equal(chapterQueue(events,[],{},'2026-12-24')[0].due,'2027-01-17');
  assert.deepEqual(chapterQueue([...events,session('اتمام مرور ف۳',{day:'2027-01-17'})],[],{},'2027-01-17'),[]);
});

test('completed tasks can use a selected path for grade, and stale dragging cannot move a different item',()=>{
  const path=createStudyPath({subject:'bio',name:'زیست ۳'});
  const p=plan({id:'a',pathId:path.id,text:'اتمام ف۲',done:true});
  assert.equal(chapterQueue([],[p],{},day,[path])[0].due,'2026-12-08');
  assert.deepEqual(movePlanItem([p],{fromDay:day,toDay:day,fromIndex:0,toIndex:1,itemId:'missing'},{now:1,idFactory:()=>''}),[]);
});
