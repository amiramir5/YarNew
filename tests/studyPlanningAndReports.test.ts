import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateIntelligentDailyPlan, proposalToPlanItems } from '../src/lib/studyPlanning';
import { generateDailyReport, generateWeeklyReport } from '../src/lib/studyReports';
import { Session, Exam, MistakeCard, DailyPlan, AppSettings } from '../src/types';
import { getDefaultSettings } from '../src/lib/storage';

describe('Intelligent Planning & Grounded Reports (Milestone 3)', () => {
  const dummySettings: AppSettings = {
    ...getDefaultSettings(),
    examDate: '1404-04-10',
    examTitle: 'کنکور تجربی ۱۴۰۴',
    dailyGoalMinutes: 360,
  };

  it('generates an intelligent daily plan prioritizing due Leitner cards and weak subjects', () => {
    const sessions: Session[] = [
      {
        id: 's1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        seconds: 7200,
        correct: 40,
        wrong: 10,
        blank: 0,
        day: '1403-08-20',
        note: '',
        type: 'آموزش',
      },
    ];

    const exams: Exam[] = [
      {
        id: 'e1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'phys',
        day: '1403-08-20',
        correct: 5,
        wrong: 15,
        blank: 10,
        duration: 40,
        percent: 10, // Very weak
        note: '',
      },
    ];

    const mistakes: MistakeCard[] = [
      {
        id: 'm1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        cause: 'مفهوم',
        question: 'نکته غشای سلولی',
        importance: 4,
        box: 1,
        next_review: '1403-08-25',
      },
    ];

    const proposal = generateIntelligentDailyPlan({
      targetDay: '1403-08-25',
      settings: dummySettings,
      sessions,
      exams,
      mistakes,
      plans: [],
    });

    assert.equal(proposal.day, '1403-08-25');
    assert.ok(proposal.targetTotalMinutes >= 180);
    assert.ok(proposal.blocks.length >= 2);

    // Block 1 must be Leitner review
    assert.equal(proposal.blocks[0].type, 'مرور و لایتنر');
    assert.match(proposal.blocks[0].topic, /کارت آماده مرور/);

    // One of the primary blocks must target weak subject 'phys'
    const hasPhys = proposal.blocks.some((b) => b.subject === 'phys');
    assert.equal(hasPhys, true);

    // Verify clean conversion to PlanItems
    const planItems = proposalToPlanItems(proposal);
    assert.equal(planItems.length, proposal.blocks.length);
    assert.equal(planItems[0].done, false);
    assert.match(planItems[0].text, /مرور/);
  });

  it('detects unrealistic workloads and issues a workload warning', () => {
    // Student historically only studied 60 minutes per day
    const lightSessions: Session[] = [
      {
        id: 's1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        seconds: 3600,
        correct: 10,
        wrong: 0,
        blank: 0,
        day: '1403-08-20',
        note: '',
        type: 'آموزش',
      },
    ];

    const ambitiousSettings: AppSettings = {
      ...dummySettings,
      dailyGoalMinutes: 720, // 12 hours
    };

    const proposal = generateIntelligentDailyPlan({
      targetDay: '1403-08-25',
      settings: ambitiousSettings,
      sessions: lightSessions,
      exams: [],
      mistakes: [],
      plans: [],
    });

    // Should guard against sudden jumping from 1h to 12h
    assert.ok(proposal.targetTotalMinutes <= 600);
  });

  it('generates a factual Daily Study Report based on real sessions and plan execution', () => {
    const sessions: Session[] = [
      {
        id: 's-rep-1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'chem',
        seconds: 5400, // 90 min
        correct: 30,
        wrong: 6,
        blank: 4,
        day: '1403-08-25',
        note: '',
        type: 'آموزش',
      },
      {
        id: 's-rep-2',
        created_at: 2000,
        updated_at: 2000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        seconds: 3600, // 60 min
        correct: 25,
        wrong: 5,
        blank: 0,
        day: '1403-08-25',
        note: '',
        type: 'تست سنجشی',
      },
    ];

    const plans: DailyPlan[] = [
      {
        id: 'p-today',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        day: '1403-08-25',
        wake_time: '06:30',
        items: [
          { text: 'پارت شیمی', done: true },
          { text: 'پارت زیست', done: true },
          { text: 'پارت فیزیک', done: false },
        ],
      },
    ];

    const report = generateDailyReport({
      day: '1403-08-25',
      sessions,
      plans,
      mistakes: [],
      settings: dummySettings,
    });

    assert.equal(report.day, '1403-08-25');
    assert.equal(report.studyTime.totalMinutes, 150); // 90 + 60
    assert.equal(report.studyTime.totalHours, 2.5);
    assert.equal(report.testing.totalTests, 70);
    assert.equal(report.testing.correct, 55);
    assert.equal(report.testing.accuracyPercent, 83); // 55 / (55 + 11) = 83%

    assert.equal(report.planExecution.plannedItemsCount, 3);
    assert.equal(report.planExecution.completedItemsCount, 2);
    assert.equal(report.planExecution.completionPercent, 67);
    assert.deepEqual(report.planExecution.uncompletedTasks, ['پارت فیزیک']);

    assert.equal(report.subjectDistribution.length, 2);
    assert.equal(report.subjectDistribution[0].subject, 'chem');
    assert.equal(report.subjectDistribution[0].sharePercentage, 60);
  });

  it('generates a factual Weekly Study Report aggregating across 7-day window', () => {
    const sessions: Session[] = [
      {
        id: 'w1',
        created_at: 1000,
        updated_at: 1000,
        deleted_at: null,
        device_id: 'test',
        subject: 'bio',
        seconds: 7200,
        correct: 40,
        wrong: 10,
        blank: 0,
        day: '1403-08-20',
        note: '',
        type: 'آموزش',
      },
      {
        id: 'w2',
        created_at: 2000,
        updated_at: 2000,
        deleted_at: null,
        device_id: 'test',
        subject: 'math',
        seconds: 7200,
        correct: 20,
        wrong: 10,
        blank: 0,
        day: '1403-08-22',
        note: '',
        type: 'آموزش',
      },
    ];

    const weekly = generateWeeklyReport({
      sessions,
      exams: [],
      mistakes: [],
      plans: [],
      settings: dummySettings,
      currentDay: '1403-08-25',
    });

    assert.equal(weekly.endDay, '1403-08-25');
    assert.equal(weekly.studyTime.totalMinutes, 240); // 120 + 120
    assert.equal(weekly.studyTime.totalHours, 4);
    assert.equal(weekly.studyTime.activeDaysCount, 2);
    assert.equal(weekly.testing.totalTests, 80);
    assert.ok(weekly.keyWeaknesses.length > 0 || weekly.recommendedStrategyForNextWeek.length > 0);
  });
});
