import {test} from 'node:test';
import assert from 'node:assert/strict';
import {rankedModels,saveModelTrials,savedModelTrials,modelCandidates} from '../src/lib/modelRouting';
import {planImagePrompt} from '../src/lib/planImagePrompt';
import {getDefaultSettings,saveSettings,loadSettings,buildBackupPayload} from '../src/lib/storage';
import {installLocalStorage} from './idbMockHarness';
import {parsePlanFromImage} from '../src/lib/ai';
import {getWeekDays,studyDayKey} from '../src/lib/jalali';

test('auto routing uses recent successful models and requires a successful image probe for photos',()=>{
  installLocalStorage();
  const testedAt=Date.now();
  const trials=[{id:'slow-vision',ms:900,ok:true,vision:true,testedAt},{id:'fast-text',ms:100,ok:true,vision:false,testedAt},{id:'broken',ms:1,ok:false,vision:true,testedAt},{id:'expired',ms:2,ok:true,vision:true,testedAt:testedAt-8*86400000}];
  saveModelTrials('groq','',trials);
  assert.deepEqual(rankedModels(savedModelTrials('groq'),false),['fast-text','slow-vision']);
  assert.deepEqual(rankedModels(trials,true),['slow-vision']);
  assert.deepEqual(rankedModels([...trials,{id:'chosen-backup',ms:1500,ok:true,vision:true,testedAt,fallback:true}],false),['fast-text','chosen-backup','slow-vision']);
  assert.deepEqual(savedModelTrials('custom','https://other.example'),[]);
  saveModelTrials('custom','https://private.example/v1',[{id:'faster-custom',ms:20,ok:true,vision:true,testedAt}]);
  const configured={...getDefaultSettings().ai,globalAuto:true,groqKey:'test-only',groqModel:'auto',customKey:'test-only',customBaseUrl:'https://private.example/v1',customModel:'auto',geminiKey:'',openrouterKey:''};
  assert.deepEqual(modelCandidates(configured,true).slice(0,2),[{provider:'custom',model:'faster-custom'},{provider:'groq',model:'slow-vision'}]);
});

test('preferences survive settings and backup without retaining the chat transcript',()=>{
  installLocalStorage();
  const settings={...getDefaultSettings(),coachMemory:'صبح زود را پیشنهاد نده',coachConversation:[{role:'user' as const,text:'این مسئله را حل کن'}]};
  saveSettings(settings);
  assert.equal(loadSettings().coachMemory,settings.coachMemory);
  assert.equal(loadSettings().coachConversation, undefined);
  const backup=buildBackupPayload();
  assert.ok(backup);
  assert.equal((backup.data.settings as any).coachMemory,settings.coachMemory);
  assert.equal((backup.data.settings as any).coachConversation,undefined);
  const prompt=planImagePrompt('2026-12-12','شنبه=2026-12-12');
  assert.match(prompt,/تنها منبع محتوا پیکسل‌های عکس/);
  assert.match(prompt,/evidence/);
  assert.match(prompt,/خانه خالی را خالی بگذار/);
});

test('automatic photo routing retries a failed fast candidate with a successful vision model',async()=>{
  installLocalStorage();
  const current=getDefaultSettings();
  saveSettings({...current,ai:{...current.ai,provider:'custom',customBaseUrl:'https://routing.example/v1',customKey:'test-key',customModel:'auto'}});
  saveModelTrials('custom','https://routing.example/v1',[{id:'fast',ms:10,ok:true,vision:true,testedAt:Date.now()},{id:'stronger',ms:200,ok:true,vision:true,testedAt:Date.now()}]);
  const original=globalThis.fetch;
  const attempts:string[]=[];
  try {
    globalThis.fetch=async(_url,init)=>{
      const body=JSON.parse(String(init?.body));attempts.push(body.model);
      if(body.model==='fast')return new Response('',{status:429});
      return Response.json({choices:[{message:{content:JSON.stringify({days:[{weekday:'شنبه',items:[{text:'زیست فصل ۳',evidence:'زیست',confidence:'clear'}]}]})}}]});
    };
    const plan=await parsePlanFromImage('data:image/png;base64,YWJj',{weekStart:getWeekDays(studyDayKey())[0].iso});
    assert.deepEqual(attempts,['fast','stronger']);
    assert.equal(plan.days[0].items[0],'زیست فصل ۳');
    assert.equal(plan.days[0].wake_time,'');
  }finally{globalThis.fetch=original;}
});
