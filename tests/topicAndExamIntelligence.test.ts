import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeTopicIntelligence } from '../src/lib/topicIntelligence';
import { analyzeExams, classifyExamErrors } from '../src/lib/examAnalysis';
import { analyzeMistakesAndLeitner } from '../src/lib/mistakeIntelligence';
import { Session, Exam, ProgressEntry, MistakeCard } from '../src/types';

describe('Study Intelligence: Topic & Exam Intelligence (Milestone 2)', () => {
  it('classifies mastered topics based on high test accuracy and multiple sessions', () => {
    const sessions: Session[] = [
      {
        id: 's1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        chapter: 'قلب و گردش مواد',
        seconds: 3600,
        correct: 20,
        wrong: 2,
        blank: 0,
        day: '1403-08-20',
        note: '',
        type: 'آموزش',
      },
      {
        id: 's2',
        created_at: 2000,
        updated_at: 2000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        chapter: 'قلب و گردش مواد',
        seconds: 3600,
        correct: 18,
        wrong: 2,
        blank: 0,
        day: '1403-08-22',
        note: '',
        type: 'تست سنجشی',
      },
      {
        id: 's3',
        created_at: 3000,
        updated_at: 3000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        chapter: 'قلب و گردش مواد',
        seconds: 3600,
        correct: 15,
        wrong: 1,
        blank: 0,
        day: '1403-08-24',
        note: '',
        type: 'مرور',
      },
    ];

    const intel = computeTopicIntelligence(sessions, [], [], '1403-08-25');
    const bioTopics = intel.subjects.bio.topics;
    assert.equal(bioTopics.length, 1);
    assert.equal(bioTopics[0].status, 'mastered');
    assert.equal(bioTopics[0].evidenceStrength, 'high');
    assert.ok(bioTopics[0].testAccuracyPercent! >= 80);
  });

  it('detects neglected topics when no study occurred in past 14 days', () => {
    const sessions: Session[] = [
      {
        id: 's-old',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'chem',
        chapter: 'سینتیک شیمیایی',
        seconds: 3600,
        correct: 10,
        wrong: 2,
        blank: 0,
        day: '1403-08-01',
        note: '',
        type: 'آموزش',
      },
    ];

    // Current day is 1403-08-25 (24 days later)
    const intel = computeTopicIntelligence(sessions, [], [], '1403-08-25');
    const chemTopics = intel.subjects.chem.topics;
    assert.equal(chemTopics.length, 1);
    assert.equal(chemTopics[0].status, 'neglected');
    assert.ok(chemTopics[0].daysSinceLastStudy! >= 14);
    assert.match(chemTopics[0].neglectedReason || '', /۱۴ روز/);
  });

  it('detects inconsistent progress entries that lack actual study sessions', () => {
    const progress: ProgressEntry[] = [
      {
        id: 'p1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'math',
        chapter: 'مشتق و کاربرد',
        day: '1403-08-20',
        note: 'فصل تمام شد',
      },
    ];

    const intel = computeTopicIntelligence([], progress, [], '1403-08-25');
    assert.ok(intel.inconsistentRecords.length > 0);
    assert.equal(intel.inconsistentRecords[0].subject, 'math');
    assert.match(intel.inconsistentRecords[0].issue, /جلسه مطالعاتی/);
  });

  it('accurately classifies exam errors into time management, careless mistakes, and knowledge gaps', () => {
    // 1. Time management: 75% accuracy on attempts, but 35% unanswered
    const timeErr = classifyExamErrors(25, 5, 20); // total 50, 20 blank (40%), correct 25/30 = 83%
    assert.equal(timeErr.classification, 'time_management');

    // 2. Careless mistake: high correct, but excessive wrong answers (12 wrong, 22 correct)
    const carelessErr = classifyExamErrors(22, 12, 1);
    assert.equal(carelessErr.classification, 'careless_mistake');

    // 3. Knowledge gap: accuracy below 45%
    const knowErr = classifyExamErrors(8, 16, 10); // correct 8/24 = 33%
    assert.equal(knowErr.classification, 'knowledge_gap');
  });

  it('analyzes exam trends over time and identifies weakest subjects', () => {
    const exams: Exam[] = [
      {
        id: 'e1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'phys',
        day: '1403-08-01',
        correct: 10,
        wrong: 10,
        blank: 10,
        duration: 40,
        percent: 22,
        note: '',
      },
      {
        id: 'e2',
        created_at: 2000,
        updated_at: 2000,
        deleted_at: null,
        device_id: 'test',
        subject: 'phys',
        day: '1403-08-15',
        correct: 15,
        wrong: 8,
        blank: 7,
        duration: 40,
        percent: 41,
        note: '',
      },
      {
        id: 'e3',
        created_at: 3000,
        updated_at: 3000,
        deleted_at: null,
        device_id: 'test',
        subject: 'phys',
        day: '1403-08-25',
        correct: 20,
        wrong: 4,
        blank: 6,
        duration: 40,
        percent: 62,
        note: '',
      },
    ];

    const report = analyzeExams(exams);
    assert.equal(report.totalExamsAnalyzed, 3);
    assert.ok(report.subjectTrends.phys);
    assert.equal(report.subjectTrends.phys.trend, 'improving');
    assert.equal(report.subjectTrends.phys.bestPercent, 62);
  });

  it('analyzes mistake notebook patterns, dominant causes, and stalled Leitner cards', () => {
    const mistakes: MistakeCard[] = [
      {
        id: 'm1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'chem',
        cause: 'محاسبه',
        question: 'استوکیومتری واکنش زنجیره‌ای',
        importance: 4,
        box: 1,
        next_review: '1403-08-20',
        history: [
          { ts: 1000, right: false, box: 1, interval: 1 },
          { ts: 2000, right: false, box: 1, interval: 1 },
        ],
      },
      {
        id: 'm2',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'chem',
        cause: 'محاسبه',
        question: 'تعادل شیمیایی pH',
        importance: 3,
        box: 2,
        next_review: '1403-08-25',
        history: [],
      },
    ];

    const report = analyzeMistakesAndLeitner(mistakes, '1403-08-25');
    assert.equal(report.totalCards, 2);
    assert.equal(report.dominantCause, 'محاسبه');
    assert.equal(report.dueCardsCount, 2);
    assert.equal(report.overdueCardsCount, 1); // m1 was due on 1403-08-20
    assert.equal(report.stalledCards.length, 1);
    assert.equal(report.stalledCards[0].cardId, 'm1');
  });
});
