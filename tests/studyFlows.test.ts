import {test} from 'node:test';
import assert from 'node:assert/strict';
import {gradeCard, needsAnswer, recallSides, answerMarker} from '../src/lib/recall';

test('ordinary and image-only notes are readable immediately while explicit prompts need recall', () => {
  for (const note of ['', 'نکتهٔ مهم؟\nخط دوم', '{{}}', 'x {a}']) assert.equal(needsAnswer(note),false);
  for (const prompt of ['آب در {{صد}} درجه', 'سؤال'+answerMarker+'پاسخ']) assert.equal(needsAnswer(prompt),true);
});
import {weightedScore, weekSummary} from '../src/lib/studyReport';
import {createSheet,stepSheet,sanitizeSimulatorState,scoreSheet} from '../src/lib/simulator';
import type {Session} from '../src/types';
import {editedDuration} from '../src/lib/sessionDuration';

test('editing unrelated details preserves exact elapsed seconds even after a long interruption',()=>{
  assert.equal(editedDuration(1,17),17);
  assert.equal(editedDuration(1020,61213),61213);
  assert.equal(editedDuration(45,61213),2700);
});

test('old notes and cloze cards keep solutions off the front',()=>{
  assert.deepEqual(recallSides('old note','title'),{front:'title',back:'old note'});
  assert.deepEqual(recallSides('Q'+answerMarker+'A','title'),{front:'Q',back:'A'});
  const card=recallSides('{{A}} plus {{B}}','title');
  assert.doesNotMatch(card.front,/A|B/);
  assert.equal(card.back,'A plus B');
});

test('all five boxes handle success, difficulty and forgetting over year boundaries',()=>{
  const today='2026-12-31';
  for(let box=1;box<=5;box++){
    assert.deepEqual(gradeCard(box,false,today),{box:1,day:'2027-01-01',interval:1});
    assert.deepEqual(gradeCard(box,'hard',today),{box,day:'2027-01-01',interval:1});
    const next=gradeCard(box,true,today);
    assert.equal(next.box,Math.min(5,box+1));
    assert.equal(next.interval,[3,7,14,30,30][box-1]);
  }
});

test('restoring a sheet counts time away and permits correction before submission',()=>{
  const sheet=stepSheet(createSheet('12341',1000),1,2000,3);
  const raw={sheet,subject:'bio',questionCount:5,startedAt:1000,deadlineAt:61000};
  const resumed=sanitizeSimulatorState(JSON.parse(JSON.stringify(raw)))!.sheet!;
  const corrected=stepSheet(stepSheet(resumed,0,42000,4),2,45000,1);
  assert.deepEqual(scoreSheet(corrected),{correct:1,wrong:1,blank:3});
  assert.deepEqual(corrected.milliseconds,[4000,40000,0,0,0]);
  assert.equal(sanitizeSimulatorState({...raw,sheet:{...sheet,key:'10341'}}),null);
});

test('weighted report requires explicit positive weights for every subject',()=>{
  const rows=[{subject:'a',percent:-10},{subject:'b',percent:90}];
  assert.equal(weightedScore(rows,{a:'1'}),null);
  assert.equal(weightedScore(rows,{a:'1',b:'3'}),65);
});

test('weekly summary excludes future and deleted sessions and separates previous week',()=>{
  const rows=['05','06','12','13','11'].map((d,i)=>({subject:'bio',day:`2026-12-${d}`,seconds:600,correct:2,wrong:1,blank:1,deleted_at:i===4?1:null})) as Session[];
  assert.deepEqual(weekSummary(rows,'2026-12-06'),{seconds:1200,previous:600,tests:8,correct:4,bySubject:[['bio',1200]]});
});
