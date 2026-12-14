import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chapterCoverage} from '../src/lib/chapterCoverage';
import {findChapterIndex, parseChapterPosition} from '../src/lib/chapterPosition';
import {SUBJECT_CHAPTERS, getGoftarsForChapter} from '../src/lib/constants';
import {sessionProgress} from '../src/lib/studyWorkflow';
import type {ProgressEntry, Session} from '../src/types';

const bio12 = SUBJECT_CHAPTERS.bio.filter((chapter) => chapter.includes('دوازدهم'));

function entry(chapter: string, note = '', day = '2026-12-12'): ProgressEntry {
  return {id:`entry-${chapter}-${note}`,subject:'bio',chapter,note,day,created_at:1,updated_at:1,device_id:'test',deleted_at:null};
}

test('shorthand positions parse chapter, goftar and grade', () => {
  assert.deepEqual(parseChapterPosition('گ۳ ف۴ زیست دوازدهم'), {grade:'دوازدهم',chapter:4,goftar:3});
  assert.deepEqual(parseChapterPosition('فصل چهارم، گفتار ۲'), {grade:null,chapter:4,goftar:2});
  assert.deepEqual(parseChapterPosition('فصل دهم'), {grade:null,chapter:10,goftar:null});
  assert.deepEqual(parseChapterPosition('زیست ۳ (دوازدهم) گ۲ ف۴'), {grade:'دوازدهم',chapter:4,goftar:2});
  assert.equal(findChapterIndex(bio12, 'ف1'), 0);
  assert.equal(findChapterIndex(bio12, 'گ3 ف4'), 3);
  const allBio = SUBJECT_CHAPTERS.bio;
  assert.equal(allBio[findChapterIndex(allBio, 'دوازدهم: ف4')], bio12[3]);
  assert.equal(allBio[findChapterIndex(allBio, 'دهم: ف4')].startsWith('دهم:'), true);
});

test('a recorded chapter makes every earlier chapter count as read', () => {
  const row = chapterCoverage([entry(bio12[3])], [], '2026-12-13').find((r) => r.subject === 'bio' && r.grade === 'دوازدهم')!;
  assert.equal(row.known, true);
  assert.equal(row.total, 8);
  assert.equal(row.completed, 4);
  assert.equal(row.percent, 50);
  assert.deepEqual(row.readChapters, bio12.slice(0, 4));
});

test('a recorded goftar makes only that part of the current chapter count', () => {
  const goftars = getGoftarsForChapter(bio12[3]);
  assert.ok(goftars.length >= 3);
  const row = chapterCoverage([entry(bio12[3], 'گفتار ۱')], [], '2026-12-13').find((r) => r.subject === 'bio' && r.grade === 'دوازدهم')!;
  assert.equal(row.goftarNumber, 1);
  assert.equal(row.goftarTotal, goftars.length);
  assert.equal(row.completed, 3);
  assert.equal(row.percent, Math.round((3 + 1 / goftars.length) / 8 * 100));
  assert.equal(row.readChapters.includes(bio12[3]), false);
});

test('skipped chapters stay out of completed progress but remain manageable', () => {
  const row = chapterCoverage([entry(bio12[3])], [], '2026-12-13', [bio12[2]]).find((r) => r.subject === 'bio' && r.grade === 'دوازدهم')!;
  assert.equal(row.completed, 3);
  assert.equal(row.remaining, 5);
  assert.deepEqual(row.skippedChapters, [bio12[2]]);
  assert.equal(row.readChapters.includes(bio12[2]), false);
});

test('biology 12 is separated from base grades and keeps Session.book grade', () => {
  const session: Session = {
    id:'s1',created_at:1,updated_at:1,deleted_at:null,device_id:'test',subject:'bio',
    book:'زیست ۳ (دوازدهم)',chapter:'فصل ۴',goftar:'گفتار ۱',seconds:3600,correct:0,wrong:0,blank:0,note:'',day:'2026-12-12',type:'آموزش',
  };
  assert.equal(sessionProgress(session)!.chapter, 'فصل ۴');
  const rows = chapterCoverage([], [session], '2026-12-13');
  const row12 = rows.find((r) => r.subject === 'bio' && r.grade === 'دوازدهم')!;
  const row10 = rows.find((r) => r.subject === 'bio' && r.grade === 'دهم')!;
  const row11 = rows.find((r) => r.subject === 'bio' && r.grade === 'یازدهم')!;
  assert.equal(row12.known, true);
  assert.equal(row10.known, false);
  assert.equal(row11.known, false);
});
