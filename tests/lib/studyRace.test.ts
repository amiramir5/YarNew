import test from 'node:test';
import assert from 'node:assert/strict';
import { finishTime, studyRace } from '../../src/lib/studyRace';

const h = 3600;
const race = (a:number,b:number,left:number) => studyRace(a*h,b*h,left*h,Infinity,Infinity);
test('no early loss; eight hours qualifies; equality stays open until close', () => {
  assert.equal(race(7,1,1),'pull');
  assert.equal(race(7,7.99,0),'loss');
  assert.equal(race(8,7,0),'me');
  assert.equal(race(8,8,0),'tie');
  assert.equal(race(9,8,1),'pull');
  assert.equal(race(7,9,1),'partner');
});
test('ten hours wins immediately, independent of the gap', () => {
  assert.equal(race(9,10,12),'partner');
  assert.equal(race(10,9.999,12),'me');
});
test('later sessions and overtaking cannot change first place', () => {
  const hour = h*1000;
  const a = finishTime([{seconds:2*h,created_at:16*hour},{seconds:10*h,created_at:12*hour}],12*h,20*hour);
  const b = finishTime([{seconds:11*h,created_at:12*hour}],11*h,20*hour);
  assert.equal(a,12*hour);
  assert.equal(b,11*hour);
  assert.equal(studyRace(12*h,11*h,0,a,b),'partner');
  assert.equal(studyRace(10*h,10*h,1,a,a),'tie');
  assert.equal(finishTime([],11*h,12*hour),b);
});
