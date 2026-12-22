import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rememberCoachFacts, withoutCoachHistory} from '../src/lib/coachMemory';
import {loadSettings, saveSettings, getDefaultSettings} from '../src/lib/storage';
import {installLocalStorage} from './idbMockHarness';

test('extracts lasting facts from Persian messages and updates changed values', () => {
  const first = rememberCoachFacts('یادداشت دستی', 'من پشت کنکوریم، هدفم پزشکیه و روزی ۶ ساعت وقت دارم. تو فیزیک ضعیفم. امروز خسته‌ام، یه برنامه بده');
  for (const word of ['پشت کنکوری','پزشکی','۶ ساعت','فیزیک','یادداشت دستی']) assert.ok(first.includes(word));
  assert.doesNotMatch(first, /خسته|برنامه بده/);
  assert.equal(rememberCoachFacts(first, 'تو فیزیک ضعیفم'), first);
  const changed = rememberCoachFacts(first, 'هدفم دندانپزشکیه، روزی ۷ ساعت می‌خونم و فیزیک خوبم');
  assert.doesNotMatch(changed, /۶ ساعت|ضعیفم|هدفم پزشکیه/);
  assert.match(changed, /۷ ساعت/);
  assert.match(changed, /دندانپزشکی/);
});

test('honours explicit notes and ignores temporary requests and common sensitive data', () => {
  const memory = rememberCoachFacts('', 'یادت باشه که جمعه‌ها تعطیلم. صبح زود رو پیشنهاد نده');
  assert.match(memory, /جمعه/);
  assert.match(memory, /پیشنهاد نده/);
  for (const text of ['یادت باشه رمز من ۱۲۳۴ است', 'هدفم مهندسیه، ذخیره نکن', 'روزی ۳ ساعت کافیه؟', 'فردا شیمی سخته', 'یادت باشه ۰۹۱۲۱۲۳۴۵۶۷', 'چرا بارون میاد؟']) {
    assert.equal(rememberCoachFacts(memory,text),memory);
  }
  const full = 'ی'.repeat(5999);
  assert.equal(rememberCoachFacts(full,'هدفم پزشکیه'),full);
});

test('migrates user facts once, omitting replies, transient text and old transcripts', () => {
  installLocalStorage();
  const message = 'صبح زود پیشنهاد نده، این تمرین را حل کن';
  const old = {...getDefaultSettings(), coachMemory:'تقویم شمسی\n'+message, coachConversation:[
    {role:'user' as const,text:message}, {role:'assistant' as const,text:'هدفم رتبه یک است'},
    {role:'user' as const,text:'عصرها بهتر تمرکز می‌کنم'},
  ]};
  localStorage.setItem('ky_settings_v2',JSON.stringify(old));
  const clean = loadSettings();
  assert.equal(clean.coachConversation, undefined);
  assert.match(clean.coachMemory!, /تقویم شمسی/);
  assert.match(clean.coachMemory!, /پیشنهاد نده/);
  assert.match(clean.coachMemory!, /عصرها/);
  assert.doesNotMatch(localStorage.getItem('ky_settings_v2')!, /تمرین|رتبه یک|coachConversation/);
  assert.equal(withoutCoachHistory(clean), clean);
  assert.equal(loadSettings('other@example.org').coachMemory,'');
  saveSettings({...clean,coachMemory:''});
  assert.equal(loadSettings().coachMemory,'');
});
