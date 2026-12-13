import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  getChapterGrade,
  getChaptersForGrade,
  getChaptersForSubjectAndBook,
} from '../src/lib/constants';

describe('Grade-aware chapter lists', () => {
  it('detects grades in both prefixed and labelled chapter names', () => {
    assert.equal(getChapterGrade('دهم: فصل ۱ — دنیای زنده'), 'دهم');
    assert.equal(getChapterGrade('قواعد دوازدهم: حروف مشبهه'), 'دوازدهم');
    assert.equal(getChapterGrade('یازدهم: فصل ۱ — تنظیم عصبی'), 'یازدهم');
    assert.equal(getChapterGrade('ترجمه، تعریب و مفهوم'), null);
  });

  it('does not confuse دهم with the end of یازدهم/دوازدهم', () => {
    assert.equal(getChapterGrade('یازدهم: فصل ۱'), 'یازدهم');
    assert.equal(getChapterGrade('قواعد دوازدهم: حال'), 'دوازدهم');
  });

  it('keeps shared Arabic chapters and only the selected grade grammar', () => {
    const grade12 = getChaptersForGrade('ar', 'دوازدهم');
    assert.ok(grade12.includes('ترجمه، تعریب و مفهوم'));
    assert.ok(grade12.includes('تحلیل صرفی و اعراب‌گذاری'));
    assert.ok(grade12.some((ch) => ch.includes('قواعد دوازدهم')));
    assert.ok(!grade12.some((ch) => ch.includes('قواعد دهم')));
    assert.ok(!grade12.some((ch) => ch.includes('قواعد یازدهم')));
  });

  it('returns shared English skills plus grade-specific book lessons', () => {
    for (const grade of ['دهم', 'یازدهم', 'دوازدهم']) {
      const chapters = getChaptersForGrade('eng', grade);
      const lessonCount = grade === 'دهم' ? 4 : 3;
      assert.equal(chapters.length, 4 + lessonCount);
      assert.ok(chapters.includes('درک مطلب (Reading Comprehension)'));
      assert.ok(chapters.includes('کلوز تست (Cloze Test)'));
      assert.equal(chapters.filter((chapter) => chapter.startsWith(`${grade}: درس `)).length, lessonCount);
    }
  });

  it('still filters fully grade-prefixed subjects exactly', () => {
    const grade12 = getChaptersForGrade('bio', 'دوازدهم');
    assert.ok(grade12.length > 0);
    assert.ok(grade12.every((ch) => ch.startsWith('دوازدهم:')));
  });

  it('uses the same grade rules when a book/grade is selected elsewhere', () => {
    assert.deepEqual(
      getChaptersForSubjectAndBook('ar', 'دوازدهم'),
      getChaptersForGrade('ar', 'دوازدهم')
    );
    assert.deepEqual(
      getChaptersForSubjectAndBook('bio', 'all'),
      getChaptersForGrade('bio', 'all')
    );
  });
});
