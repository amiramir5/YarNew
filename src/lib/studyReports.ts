/**
 * YarNew Intelligent Reports Engine
 * 
 * Generates structured, evidence-backed Daily and Weekly study reports.
 * All statistics, percentages, and trends are derived strictly from real database rows.
 * Zero fabricated numbers or generic motivational fluff.
 */

import { Session, Exam, MistakeCard, DailyPlan, ProgressEntry, AppSettings, PlanItem } from '../types';
import { getSubject } from './constants';
import { studyDayKey, addDays, normalizeStudyDay } from './jalali';
import { countPlanStatuses, mergePlansForDay } from './planMerge';
import { analyzeExams } from './examAnalysis';
import { analyzeMistakesAndLeitner } from './mistakeIntelligence';
import { isArchivedCard } from './recall';
import { computeTopicIntelligence } from './topicIntelligence';

export interface SubjectShare {
  subject: string;
  subjectName: string;
  minutes: number;
  tests: number;
  sharePercentage: number;
}

export interface DailyStudyReport {
  day: string;
  generatedAt: number;
  studyTime: {
    totalMinutes: number;
    totalHours: number;
    sessionsCount: number;
    goalMinutes: number;
    goalCompletionPercent: number;
  };
  testing: {
    totalTests: number;
    correct: number;
    wrong: number;
    blank: number;
    accuracyPercent: number | null;
  };
  subjectDistribution: SubjectShare[];
  planExecution: {
    plannedItemsCount: number;
    completedItemsCount: number;
    completionPercent: number;
    uncompletedTasks: string[];
  };
  leitnerStatus: {
    cardsReviewedToday: number;
    remainingDue: number;
  };
  topAchievement: string;
  primaryAreaForImprovement: string;
  nextDayAction: string;
}

export interface WeeklyStudyReport {
  startDay: string;
  endDay: string;
  generatedAt: number;
  studyTime: {
    totalMinutes: number;
    totalHours: number;
    dailyAverageMinutes: number;
    activeDaysCount: number;
  };
  testing: {
    totalTests: number;
    accuracyPercent: number | null;
  };
  subjectDistribution: SubjectShare[];
  examSummary: {
    examsTaken: number;
    averagePercent: number | null;
    bestSubject: string | null;
    weakestSubject: string | null;
  };
  mistakePatterns: {
    newMistakesLogged: number;
    dominantCause: string | null;
    leitnerDuePending: number;
  };
  planExecution: {
    totalItems: number;
    full: number;
    partial: number;
    unread: number;
    completionPercent: number;
    daysWithPlan: number;
  };
  keyWeaknesses: string[];
  recommendedStrategyForNextWeek: string[];
}

/**
 * Generates an intelligent, factual Daily Study Report.
 */
export function generateDailyReport(params: {
  day?: string;
  sessions: Session[];
  plans: DailyPlan[];
  mistakes: MistakeCard[];
  settings: AppSettings;
}): DailyStudyReport {
  const day = normalizeStudyDay(params.day || studyDayKey()) || studyDayKey();
  const todaySessions = params.sessions.filter(
    (s) => !s.deleted_at && normalizeStudyDay(s.day) === day
  );
  const todayPlan = mergePlansForDay(params.plans, day);

  const totalMinutes = Math.round(todaySessions.reduce((acc, s) => acc + s.seconds, 0) / 60);
  const correct = todaySessions.reduce((acc, s) => acc + (s.correct || 0), 0);
  const wrong = todaySessions.reduce((acc, s) => acc + (s.wrong || 0), 0);
  const blank = todaySessions.reduce((acc, s) => acc + (s.blank || 0), 0);
  const totalTests = correct + wrong + blank;
  const attempted = correct + wrong;
  const accuracyPercent = attempted > 0 ? Math.round((correct / attempted) * 100) : null;

  const goalMinutes = params.settings.dailyGoalMinutes || 360;
  const goalCompletionPercent = Math.min(100, Math.round((totalMinutes / goalMinutes) * 100));

  // Subject distribution
  const subMap = new Map<string, { minutes: number; tests: number }>();
  for (const s of todaySessions) {
    if (!subMap.has(s.subject)) {
      subMap.set(s.subject, { minutes: 0, tests: 0 });
    }
    const entry = subMap.get(s.subject)!;
    entry.minutes += Math.round(s.seconds / 60);
    entry.tests += (s.correct || 0) + (s.wrong || 0) + (s.blank || 0);
  }

  const subjectDistribution: SubjectShare[] = [];
  for (const [subj, data] of subMap.entries()) {
    const share = totalMinutes > 0 ? Math.round((data.minutes / totalMinutes) * 100) : 0;
    subjectDistribution.push({
      subject: subj,
      subjectName: getSubject(subj).name || subj,
      minutes: data.minutes,
      tests: data.tests,
      sharePercentage: share,
    });
  }
  subjectDistribution.sort((a, b) => b.minutes - a.minutes);

  // Plan execution
  const plannedItems = todayPlan?.items || [];
  const completedItems = plannedItems.filter((i) => i.done);
  const completionPercent = plannedItems.length > 0
    ? Math.round((completedItems.length / plannedItems.length) * 100)
    : 100;
  const uncompletedTasks = plannedItems.filter((i) => !i.done).map((i) => i.text);

  // Leitner status
  const dueCount = params.mistakes.filter(
    (m) => !m.deleted_at && !isArchivedCard(m) && normalizeStudyDay(m.next_review) <= day
  ).length;

  let topAchievement = `ثبت ${Math.round(totalMinutes / 60)} ساعت و ${totalMinutes % 60} دقیقه مطالعه مفید`;
  if (totalTests >= 50 && accuracyPercent && accuracyPercent >= 75) {
    topAchievement = `حل ${totalTests} تست با دقت عالی ${accuracyPercent}٪`;
  }

  let primaryAreaForImprovement = 'افزایش پیوستگی و تعداد تست‌های آموزشی';
  if (uncompletedTasks.length > 0) {
    primaryAreaForImprovement = `${uncompletedTasks.length} آیتم از برنامه روزانه ناتمام مانده است.`;
  } else if (wrong > correct && attempted > 0) {
    primaryAreaForImprovement = 'تعداد پاسخ‌های نادرست بیش از درست‌هاست؛ نیازمند تحلیل عمیق دام‌های تستی هستید.';
  }

  const nextDayAction = dueCount > 0
    ? `شروع روز کاری با مرور ${dueCount} کارت لایتنر آماده`
    : 'پیگیری بودجه‌بندی و پارت اول مطالعه طبق برنامه مصوب';

  return {
    day,
    generatedAt: Date.now(),
    studyTime: {
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      sessionsCount: todaySessions.length,
      goalMinutes,
      goalCompletionPercent,
    },
    testing: {
      totalTests,
      correct,
      wrong,
      blank,
      accuracyPercent,
    },
    subjectDistribution,
    planExecution: {
      plannedItemsCount: plannedItems.length,
      completedItemsCount: completedItems.length,
      completionPercent,
      uncompletedTasks,
    },
    leitnerStatus: {
      cardsReviewedToday: todaySessions.filter((s) => s.type === 'مرور').length,
      remainingDue: dueCount,
    },
    topAchievement,
    primaryAreaForImprovement,
    nextDayAction,
  };
}

/**
 * Generates an intelligent, factual Weekly Study Report.
 */
export function generateWeeklyReport(params: {
  sessions: Session[];
  exams: Exam[];
  mistakes: MistakeCard[];
  plans: DailyPlan[];
  progressList?: ProgressEntry[];
  settings: AppSettings;
  currentDay?: string;
}): WeeklyStudyReport {
  const endDay = normalizeStudyDay(params.currentDay || studyDayKey()) || studyDayKey();
  const startDay = addDays(endDay, -6);

  const weekSessions = params.sessions.filter((s) => {
    if (!s || s.deleted_at) return false;
    const sessionDay = normalizeStudyDay(s.day);
    return Boolean(sessionDay) && sessionDay >= startDay && sessionDay <= endDay;
  });

  const totalMinutes = Math.round(weekSessions.reduce((acc, s) => acc + s.seconds, 0) / 60);
  const activeDays = new Set(weekSessions.map((s) => normalizeStudyDay(s.day))).size;
  const dailyAverageMinutes = Math.round(totalMinutes / 7);

  const correct = weekSessions.reduce((acc, s) => acc + (s.correct || 0), 0);
  const wrong = weekSessions.reduce((acc, s) => acc + (s.wrong || 0), 0);
  const totalTests = correct + wrong + weekSessions.reduce((acc, s) => acc + (s.blank || 0), 0);
  const attempted = correct + wrong;
  const accuracyPercent = attempted > 0 ? Math.round((correct / attempted) * 100) : null;

  // Subject distribution
  const subMap = new Map<string, { minutes: number; tests: number }>();
  for (const s of weekSessions) {
    if (!subMap.has(s.subject)) {
      subMap.set(s.subject, { minutes: 0, tests: 0 });
    }
    const entry = subMap.get(s.subject)!;
    entry.minutes += Math.round(s.seconds / 60);
    entry.tests += (s.correct || 0) + (s.wrong || 0) + (s.blank || 0);
  }

  const subjectDistribution: SubjectShare[] = [];
  for (const [subj, data] of subMap.entries()) {
    const share = totalMinutes > 0 ? Math.round((data.minutes / totalMinutes) * 100) : 0;
    subjectDistribution.push({
      subject: subj,
      subjectName: getSubject(subj).name || subj,
      minutes: data.minutes,
      tests: data.tests,
      sharePercentage: share,
    });
  }
  subjectDistribution.sort((a, b) => b.minutes - a.minutes);

  // Exam analysis for the week
  const weekExams = params.exams.filter((e) => {
    if (!e || e.deleted_at) return false;
    const examDay = normalizeStudyDay(e.day);
    return Boolean(examDay) && examDay >= startDay && examDay <= endDay;
  });
  const examIntel = analyzeExams(params.exams);
  const mistakeIntel = analyzeMistakesAndLeitner(params.mistakes, endDay);
  const topicIntel = computeTopicIntelligence(params.sessions, params.progressList || [], params.exams, endDay);

  const keyWeaknesses: string[] = [];
  if (examIntel.weakestSubject) {
    keyWeaknesses.push(`درس ${examIntel.weakestSubject.subjectName} با میانگین درصد ${examIntel.weakestSubject.avgPercent}٪`);
  }
  if (topicIntel.topWeakTopics.length > 0) {
    keyWeaknesses.push(`مبحث «${topicIntel.topWeakTopics[0].topic}» در ${getSubject(topicIntel.topWeakTopics[0].subject).name}`);
  }
  if (mistakeIntel.dominantCause) {
    keyWeaknesses.push(`الگوی خطای غالب: ${mistakeIntel.dominantCause}`);
  }

  // Plan execution across the week, including full/partial/unread statuses.
  const planItems: PlanItem[] = [];
  let daysWithPlan = 0;
  for (let offset = 0; offset < 7; offset += 1) {
    const plan = mergePlansForDay(params.plans, addDays(startDay, offset));
    const items = (plan?.items || []).filter((item) => item && (item.text || '').trim());
    if (items.length) {
      daysWithPlan += 1;
      planItems.push(...items);
    }
  }
  const planStatusCounts = countPlanStatuses(planItems);
  const planTotal = planItems.length;

  const recommendations: string[] = [];
  if (planTotal > 0 && planStatusCounts.unread + planStatusCounts.partial > planStatusCounts.full) {
    recommendations.push('بیشترِ برنامهٔ هفتگی ناقص یا خوانده‌نشده مانده؛ تعداد پارت‌های هر روز را واقع‌بینانه‌تر تنظیم کن.');
  }
  if (dailyAverageMinutes < 240) {
    recommendations.push('میانگین روزانه زیر ۴ ساعت است؛ افزایش زمان مطالعه پایه اولویت دارد.');
  }
  if (mistakeIntel.dueCardsCount > 0) {
    recommendations.push(`تثبیت جعبه لایتنر (${mistakeIntel.dueCardsCount} کارت آماده) جهت جلوگیری از ریزش درصدها`);
  }
  if (topicIntel.neglectedSubjects.length > 0) {
    recommendations.push(`تعیین حداقل ۲ پارت هفتگی برای دروس فراموش‌شده: ${topicIntel.neglectedSubjects.join('، ')}`);
  }

  return {
    startDay,
    endDay,
    generatedAt: Date.now(),
    studyTime: {
      totalMinutes,
      totalHours: Math.round((totalMinutes / 60) * 10) / 10,
      dailyAverageMinutes,
      activeDaysCount: activeDays,
    },
    testing: {
      totalTests,
      accuracyPercent,
    },
    subjectDistribution,
    examSummary: {
      examsTaken: weekExams.length,
      averagePercent: examIntel.averageOverallPercent,
      bestSubject: examIntel.strongestSubject?.subjectName || null,
      weakestSubject: examIntel.weakestSubject?.subjectName || null,
    },
    mistakePatterns: {
      newMistakesLogged: params.mistakes.filter((m) => {
        if (!m || m.deleted_at || isArchivedCard(m)) return false;
        const reviewDay = normalizeStudyDay(m.next_review);
        return Boolean(reviewDay) && reviewDay >= startDay && reviewDay <= endDay;
      }).length,
      dominantCause: mistakeIntel.dominantCause,
      leitnerDuePending: mistakeIntel.dueCardsCount,
    },
    planExecution: {
      totalItems: planTotal,
      full: planStatusCounts.full,
      partial: planStatusCounts.partial,
      unread: planStatusCounts.unread,
      completionPercent: planTotal > 0 ? Math.round((planStatusCounts.full / planTotal) * 100) : 0,
      daysWithPlan,
    },
    keyWeaknesses,
    recommendedStrategyForNextWeek: recommendations,
  };
}
