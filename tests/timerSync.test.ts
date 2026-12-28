import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installLocalStorage } from './idbMockHarness';
import { loadTimerState, saveTimerState } from '../src/lib/storage';
import { localTimers, mergeTimers, reconcileTimers, saveTimerChange } from '../src/lib/timerSync';
import { loadSavedTimerMode, loadSavedTargetMinutes, TIMER_MODE_STORAGE_KEY, TIMER_TARGET_STORAGE_KEY } from '../src/lib/timerDisplay';

const state = { subject: 'bio', day:'2026-12-28', started_at: 2000, accumulated_ms: 1500,
  status:'running' as const, chapter:'فصل ۳', planContext:{itemId:'a',pathId:'p',text:'زیست'} };
function device() {
  installLocalStorage();
  window.dispatchEvent = () => true;
  localStorage.setItem('ky_authenticated_user_v2', JSON.stringify({email:'a@example.com'}));
}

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
