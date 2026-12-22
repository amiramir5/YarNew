import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  COMPREHENSIVE_EXAM_SUBJECT_ID,
  COMPREHENSIVE_EXAM_SUBJECT,
  FINAL_SUBJECTS,
  KONKOOR_SUBJECTS,
  SUBJECTS,
  getSubject,
  isComprehensiveExamSubject,
} from '../src/lib/constants';
import { analyzeExams } from '../src/lib/examAnalysis';
import { buildStudySnapshot } from '../src/lib/studySnapshot';
import { sessionProgress, sessionReview } from '../src/lib/studyWorkflow';
import { getDefaultSettings } from '../src/lib/storage';
import { studyDayKey } from '../src/lib/jalali';
import type { Exam, Session } from '../src/types';

function makeExam(
  id: string,
  subject: string,
  stats: { correct: number; wrong: number; blank: number; percent: number },
  day: string
): Exam {
  return {
    id,
    created_at: 1000,
    updated_at: 1000,
    deleted_at: null,
    device_id: 'test',
    subject,
    day,
    correct: stats.correct,
    wrong: stats.wrong,
    blank: stats.blank,
    duration: 30,
    percent: stats.percent,
    note: '',
  };
}

test('comprehensive exam is a registered pseudo-subject outside regular subject lists', () => {
  assert.equal(COMPREHENSIVE_EXAM_SUBJECT_ID, 'comprehensive');
  assert.equal(getSubject(COMPREHENSIVE_EXAM_SUBJECT_ID).name, 'آزمون جامع');
  assert.equal(getSubject(COMPREHENSIVE_EXAM_SUBJECT_ID).short, COMPREHENSIVE_EXAM_SUBJECT.short);
  assert.equal(isComprehensiveExamSubject(COMPREHENSIVE_EXAM_SUBJECT_ID), true);
  assert.equal(isComprehensiveExamSubject('bio'), false);
  assert.equal(isComprehensiveExamSubject(undefined), false);

  assert.equal(SUBJECTS.some((s) => s.id === COMPREHENSIVE_EXAM_SUBJECT_ID), false);
  assert.equal(KONKOOR_SUBJECTS.some((s) => s.id === COMPREHENSIVE_EXAM_SUBJECT_ID), false);
  assert.equal(FINAL_SUBJECTS.some((s) => s.id === COMPREHENSIVE_EXAM_SUBJECT_ID), false);
});

test('comprehensive exams count in overall analytics without becoming strongest or weakest subject', () => {
  const report = analyzeExams([
    makeExam('chem', 'chem', { correct: 32, wrong: 4, blank: 4, percent: 80 }, '2026-12-18'),
    makeExam('bio', 'bio', { correct: 22, wrong: 5, blank: 13, percent: 55 }, '2026-12-19'),
    makeExam(
      'comprehensive',
      COMPREHENSIVE_EXAM_SUBJECT_ID,
      { correct: 10, wrong: 20, blank: 40, percent: 10 },
      '2026-12-20'
    ),
  ]);

  assert.equal(report.totalExamsAnalyzed, 3);
  assert.equal(report.averageOverallPercent, 48);
  assert.deepEqual(Object.keys(report.subjectTrends).sort(), ['bio', 'chem']);
  assert.equal(report.subjectTrends[COMPREHENSIVE_EXAM_SUBJECT_ID], undefined);
  assert.equal(report.strongestSubject?.subject, 'chem');
  assert.equal(report.weakestSubject?.subject, 'bio');
  assert.equal(report.recommendations.some((r) => r.includes('آزمون جامع')), false);
});

test('comprehensive exams stay in recent exam history but are excluded from weak subjects', () => {
  const today = studyDayKey();
  const snap = buildStudySnapshot({
    settings: getDefaultSettings(),
    exams: [
      makeExam('bio', 'bio', { correct: 16, wrong: 3, blank: 1, percent: 80 }, today),
      makeExam('math-1', 'math', { correct: 6, wrong: 3, blank: 1, percent: 30 }, today),
      makeExam('math-2', 'math', { correct: 8, wrong: 3, blank: 1, percent: 40 }, today),
      makeExam(
        'comprehensive',
        COMPREHENSIVE_EXAM_SUBJECT_ID,
        { correct: 5, wrong: 10, blank: 5, percent: 15 },
        today
      ),
    ],
  });

  assert.equal(snap.exams.count, 4);
  assert.equal(
    snap.exams.weakSubjects.some((w) => w.subject === COMPREHENSIVE_EXAM_SUBJECT_ID),
    false
  );
  assert.equal(snap.exams.weakSubjects[0].subject, 'math');
  assert.equal(snap.exams.weakSubjects[0].avgPercent, 35);
  assert.ok(snap.exams.recent.some((e) => e.subject === COMPREHENSIVE_EXAM_SUBJECT_ID));
});

test('a chapter-only session becomes progress and schedules a review without any goftar', () => {
  const session: Session = {
    id: 'chapter-only',
    created_at: 1000,
    updated_at: 1000,
    deleted_at: null,
    device_id: 'test',
    subject: 'bio',
    book: 'دهم',
    chapter: 'دهم: فصل ۱ — دنیای زنده',
    goftar: undefined,
    seconds: 1800,
    correct: 0,
    wrong: 0,
    blank: 0,
    note: 'خواندن کل فصل',
    day: '2026-12-20',
    type: 'آموزش و مطالعه',
  };

  const progress = sessionProgress(session);
  assert.ok(progress, 'chapter-only session must produce a progress entry');
  assert.equal(progress.chapter, 'دهم: فصل ۱ — دنیای زنده');
  assert.doesNotMatch(progress.note, /گفتار/);

  const review = sessionReview(session, [], 5000);
  assert.ok(review, 'chapter-only session must schedule a one-week review');
  assert.equal(review.items.length, 1);
  assert.match(review.items[0].text, /زیست‌شناسی.*دهم.*ف۱/);
  assert.doesNotMatch(review.items[0].text, /گفتار|گ۱/);
});
