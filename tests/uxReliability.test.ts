import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chapterCoverage} from '../src/lib/chapterCoverage';
import {SUBJECT_CHAPTERS} from '../src/lib/constants';
import {studyMilestones} from '../src/lib/studyCompanions';
import {compatibleBaseUrl} from '../src/lib/compatibleAi';
import type {Session} from '../src/types';

test('chapter position keeps the current chapter incomplete and ignores deleted session progress',()=>{
  const chapter=SUBJECT_CHAPTERS.bio.filter(c=>c.includes('دوازدهم'))[1];
  assert.ok(chapter);
  const entry={id:'manual',subject:'bio',chapter,note:'گفتار اول',day:'2026-12-12',created_at:1,updated_at:1,device_id:'test',deleted_at:null};
  const row=chapterCoverage([entry],[],'2026-12-13').find(r=>r.subject==='bio'&&r.grade==='دوازدهم')!;
  assert.equal(row.total,8);
  assert.equal(row.remaining,7);
  assert.ok(row.percent<25);
  const stale={...entry,id:'session-progress-deleted'};
  assert.equal(chapterCoverage([stale],[],'2026-12-13').find(r=>r.subject==='bio'&&r.grade==='دوازدهم')!.known,false);
});

test('earned study milestones survive removed history while future and deleted rows do not unlock them',()=>{
  const session={id:'study',day:'2026-12-12',seconds:10*3600,created_at:1,updated_at:1,deleted_at:null} as Session;
  const earned=studyMilestones([session],'2026-12-13');
  assert.equal(earned[1].earnedOn,'2026-12-12');
  assert.equal(earned[2].earnedOn,null);
  assert.equal(studyMilestones([],'2026-12-13',{ten:'2026-12-12'})[1].earnedOn,'2026-12-12');
  assert.equal(studyMilestones([{...session,deleted_at:2},{...session,id:'future',day:'2027-01-01'}],'2026-12-13')[0].earnedOn,null);
});

test('compatible endpoint normalization supports root URLs without exposing credentials or accepting insecure remote URLs',()=>{
  assert.equal(compatibleBaseUrl('https://models.example/'),'https://models.example/v1');
  assert.equal(compatibleBaseUrl('https://models.example/api/v2/chat/completions/'),'https://models.example/api/v2');
  assert.throws(()=>compatibleBaseUrl('https://user:secret@models.example/v1'));
  assert.throws(()=>compatibleBaseUrl('http://models.example/v1'));
  assert.equal(compatibleBaseUrl('http://localhost:3000'),'http://localhost:3000/v1');
});
