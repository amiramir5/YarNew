import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installLocalStorage } from './idbMockHarness';
import { loadTimerState, saveTimerState } from '../src/lib/storage';
import { formatSessionTimeRange } from '../src/lib/jalali';
import { buildStudyTimeline } from '../src/lib/studyTimeline';
import { cloudSessionNote, readSessionWindow } from '../src/lib/sessionWindow';
import { markSleepAsked, sleepDue, saveDay } from '../src/lib/checkins';
import type {Session} from '../src/types';
import { localTimers, mergeTimers, reconcileTimers, saveTimerChange } from '../src/lib/timerSync';
import { loadSavedTimerMode, loadSavedTargetMinutes, TIMER_MODE_STORAGE_KEY, TIMER_TARGET_STORAGE_KEY } from '../src/lib/timerDisplay';

const state = { subject: 'bio', day:'2026-12-28', started_at: 2000, accumulated_ms: 1500,
  status:'running' as const, chapter:'فصل ۳', planContext:{itemId:'a',pathId:'p',text:'زیست'} };
function device() {
  installLocalStorage();
  window.dispatchEvent = () => true;
  localStorage.setItem('ky_authenticated_user_v2', JSON.stringify({email:'a@example.com'}));
}

test('original start survives pause, sync and resume; wall time and study time stay independent',()=>{
  device();
  const start = new Date(2026,11,30,13,1).getTime(), end = new Date(2026,11,30,15).getTime();
  saveTimerChange({...state,started_at:start,accumulated_ms:0});
  saveTimerChange({...state,status:'paused',started_at:null,paused_at:start+1800000,accumulated_ms:1800000});
  const data = localTimers(); device(); reconcileTimers(data,new Set());
  saveTimerChange({...state,started_at:end-2700000,accumulated_ms:1800000});
  const first = loadTimerState()?.first_started_at;
  assert.equal(first,start);
  const row={id:'study',subject:'bio',first_started_at:first,created_at:end,seconds:4500,note:'فصل ۱'} as Session;
  const restored=readSessionWindow({...row,first_started_at:undefined,note:cloudSessionNote(row)});
  assert.deepEqual(restored,row);
  assert.equal(formatSessionTimeRange(end,4500,first),'۱۳:۰۱ تا ۱۵:۰۰');
  const [item]=buildStudyTimeline([restored]);
  assert.deepEqual([item.start,item.end,item.durationMs],[start,end,4500000]);
  assert.equal(formatSessionTimeRange(end,4500),'۱۳:۴۵ تا ۱۵:۰۰');
});

test('first daily entry asks once even if skipped, with separate users and existing journal entries',()=>{
  device(); const d='2026-12-30';
  assert.ok(sleepDue(d)); markSleepAsked(d); assert.ok(!sleepDue(d));
  assert.ok(sleepDue('2026-12-31'));
  localStorage.removeItem('ky_authenticated_user_v2'); assert.ok(sleepDue(d));
  saveDay(d,{bed:'23:30',wake:'07:00'}); assert.ok(!sleepDue(d));
});

test('phone start, desktop pause, fresh login, resume, finish and offline replay share one identity', () => {
  device();
  localStorage.setItem(TIMER_MODE_STORAGE_KEY,'custom');
  localStorage.setItem(TIMER_TARGET_STORAGE_KEY,'90');
  assert.ok(saveTimerChange(state));
  const phone = localTimers();
  const id = loadTimerState()!.session_id;
  device();
  assert.equal(reconcileTimers(phone,new Set()), false);
  assert.equal(loadTimerState()?.started_at,2000);
  assert.equal(loadTimerState()?.planContext?.pathId,'p');
  assert.equal(loadSavedTimerMode(),'custom');
  assert.equal(loadSavedTargetMinutes(),90);
  assert.ok(saveTimerChange({...loadTimerState()!,status:'paused',started_at:null,paused_at:9000,accumulated_ms:8500}));
  const desktop = localTimers();
  device();
  reconcileTimers(mergeTimers(phone,desktop),new Set());
  assert.equal(loadTimerState()?.accumulated_ms,8500);
  assert.equal(loadTimerState()?.chapter,state.chapter);
  assert.ok(saveTimerChange({...loadTimerState()!,status:'running',started_at:11000}));
  assert.equal(loadTimerState()?.session_id,id);
  assert.ok(saveTimerChange(null));
  reconcileTimers([{...phone[0],at:Date.now()+60000}],new Set());
  assert.equal(loadTimerState(),null);
  assert.equal(localTimers()[0].state,null);
});

test('switching accounts isolates current timers and returning restores the same part', () => {
  device();
  saveTimerChange(state);
  const phone = localTimers();
  localStorage.removeItem('ky_authenticated_user_v2');
  assert.deepEqual(localTimers(),[]);
  localStorage.setItem('ky_authenticated_user_v2', JSON.stringify({email:'b@example.com'}));
  assert.deepEqual(localTimers(),[]);
  assert.equal(loadTimerState(),null);
  localStorage.setItem('ky_authenticated_user_v2', JSON.stringify({email:'a@example.com'}));
  assert.deepEqual(localTimers(),phone);
});

test('legacy running timer survives an empty cloud; saved sessions prevent revival', () => {
  device();
  saveTimerState(state);
  const id = loadTimerState()!.session_id!;
  assert.ok(reconcileTimers([],new Set()));
  assert.equal(localTimers()[0].id,id);
  assert.ok(reconcileTimers(localTimers(),new Set([id])));
  assert.equal(loadTimerState(),null);
});

test('invalid snapshots ignored, independent offline starts remain recoverable', () => {
  device();
  saveTimerChange(state);
  const other = {id:'second',at:1,state:{...state,session_id:'second'}};
  assert.deepEqual(mergeTimers([null,{...other,state:{...other.state,started_at:0}}]),[]);
  reconcileTimers(mergeTimers([other]),new Set());
  assert.equal(localTimers().length,2);
  saveTimerChange(null);
  reconcileTimers([],new Set());
  assert.equal(loadTimerState()?.session_id,'second');
});
