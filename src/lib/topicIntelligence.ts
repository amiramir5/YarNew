/**
 * YarNew Topic & Subject Intelligence Engine
 * 
 * Provides rigorous, evidence-based topic mastery classification, neglected topic detection,
 * and progress consistency analysis using real study sessions, progress entries, and exams.
 * 
 * Strictly distinguishes measured facts from AI/heuristic estimates.
 */

import { Session, ProgressEntry, Exam } from '../types';
import { KONKOOR_SUBJECTS, getSubject } from './constants';
import { studyDayKey, normalizeStudyDay } from './jalali';

export type TopicStatus =
  | 'mastered'          // High accuracy on tests/exams, multiple spaced sessions
  | 'reviewed'          // Multiple sessions across different days
  | 'studied'           // Studied recently with reasonable time/test investment
  | 'partially_studied' // Minimum study time or low test count (<20 tests)
  | 'weak'              // Low accuracy (<50% on exams/sessions) or high mistake rate
  | 'neglected';        // Key subject/topic not studied in 14+ days

export interface TopicMetrics {
  subject: string;
  subjectName: string;
  topic: string;
  chapter?: string;
  status: TopicStatus;
  
  // Measured Facts (Pure Data)
  totalMinutes: number;
  totalTests: number;
  correctTests: number;
  wrongTests: number;
  blankTests: number;
  testAccuracyPercent: number | null; // (correct / attempted) * 100
  sessionCount: number;
  lastStudiedDay: string | null;
  daysSinceLastStudy: number | null;

  // Evidence Evaluation
  evidenceStrength: 'high' | 'moderate' | 'insufficient';
  isInconsistent: boolean;
  inconsistencyReason?: string;
  neglectedReason?: string;
}

export interface SubjectIntelligenceSummary {
  subject: string;
  subjectName: string;
  totalMinutes: number;
  totalTests: number;
  accuracyPercent: number | null;
  status: 'strong' | 'balanced' | 'needs_attention' | 'neglected';
  topicCount: number;
  topics: TopicMetrics[];
  weakTopics: string[];
  neglectedTopics: string[];
}

export interface StudyIntelligenceReport {
  generatedAt: number;
  today: string;
  overallStatus: 'balanced' | 'needs_attention' | 'critical_gaps';
  measuredFacts: {
    totalStudyHours: number;
    totalTestsAttempted: number;
    overallAccuracy: number | null;
    activeSubjectsCount: number;
  };
  subjects: Record<string, SubjectIntelligenceSummary>;
  neglectedSubjects: string[];
  topWeakTopics: Array<{ subject: string; topic: string; reason: string }>;
  inconsistentRecords: Array<{ subject: string; topic: string; issue: string }>;
  actionableInsights: string[];
}

/**
 * Calculates day difference between two YYYY-MM-DD Jalali or ISO day keys.
 */
function estimateDayDiff(dayA: string, dayB: string): number {
  if (dayA === dayB) return 0;
  try {
    const parse = (d: string) => {
      const parts = d.split('-').map(Number);
      return parts[0] * 365 + parts[1] * 30 + parts[2];
    };
    return Math.abs(parse(dayA) - parse(dayB));
  } catch {
    return 0;
  }
}

/**
 * Evaluates topic intelligence purely from real stored data.
 */
export function computeTopicIntelligence(
  sessions: Session[],
  progressList: ProgressEntry[] = [],
  exams: Exam[] = [],
  currentDayKey = studyDayKey()
): StudyIntelligenceReport {
  const activeSessions = sessions.filter((s) => !s.deleted_at);
  const activeProgress = progressList.filter((p) => !p.deleted_at);
  const activeExams = exams.filter((e) => !e.deleted_at);

  // Group sessions by subject + topic/chapter
  const topicMap = new Map<string, {
    subject: string;
    topic: string;
    chapter?: string;
    sessions: Session[];
    progressEntries: ProgressEntry[];
  }>();

  for (const s of activeSessions) {
    const topic = (s.goftar || s.chapter || s.note || 'مباحث عمومی').trim();
    const key = `${s.subject}:::${topic}`;
    if (!topicMap.has(key)) {
      topicMap.set(key, {
        subject: s.subject,
        topic,
        chapter: s.chapter,
        sessions: [],
        progressEntries: [],
      });
    }
    topicMap.get(key)!.sessions.push(s);
  }

  // Also include progress entries that might not have sessions
  for (const p of activeProgress) {
    const topic = (p.chapter || p.note || 'سرفصل ثبت‌شده').trim();
    const key = `${p.subject}:::${topic}`;
    if (!topicMap.has(key)) {
      topicMap.set(key, {
        subject: p.subject,
        topic,
        chapter: p.chapter,
        sessions: [],
        progressEntries: [],
      });
    }
    topicMap.get(key)!.progressEntries.push(p);
  }

  const subjectSummaries: Record<string, SubjectIntelligenceSummary> = {};

  // Initialize all known Konkor subjects
  for (const subj of KONKOOR_SUBJECTS) {
    subjectSummaries[subj.id] = {
      subject: subj.id,
      subjectName: subj.name,
      totalMinutes: 0,
      totalTests: 0,
      accuracyPercent: null,
      status: 'neglected',
      topicCount: 0,
      topics: [],
      weakTopics: [],
      neglectedTopics: [],
    };
  }

  const inconsistentRecords: Array<{ subject: string; topic: string; issue: string }> = [];
  const topWeakTopics: Array<{ subject: string; topic: string; reason: string }> = [];

  // Evaluate each topic
  for (const item of topicMap.values()) {
    const totalMinutes = Math.round(item.sessions.reduce((acc, s) => acc + s.seconds, 0) / 60);
    const correctTests = item.sessions.reduce((acc, s) => acc + (s.correct || 0), 0);
    const wrongTests = item.sessions.reduce((acc, s) => acc + (s.wrong || 0), 0);
    const blankTests = item.sessions.reduce((acc, s) => acc + (s.blank || 0), 0);
    const totalTests = correctTests + wrongTests + blankTests;
    const attempted = correctTests + wrongTests;
    const accuracy = attempted > 0 ? Math.round((correctTests / attempted) * 100) : null;

    // Find latest study day
    let lastStudiedDay: string | null = null;
    for (const s of item.sessions) {
      const day = normalizeStudyDay(s.day);
      if (day && (!lastStudiedDay || day > lastStudiedDay)) {
        lastStudiedDay = day;
      }
    }
    for (const p of item.progressEntries) {
      const day = normalizeStudyDay(p.day);
      if (day && (!lastStudiedDay || day > lastStudiedDay)) {
        lastStudiedDay = day;
      }
    }

    const daysSince = lastStudiedDay ? estimateDayDiff(currentDayKey, lastStudiedDay) : null;

    // Evidence strength evaluation
    const sessionCount = item.sessions.length;
    let evidenceStrength: 'high' | 'moderate' | 'insufficient' = 'insufficient';
    if (sessionCount >= 3 && totalTests >= 40) {
      evidenceStrength = 'high';
    } else if (sessionCount >= 1 || totalMinutes >= 45) {
      evidenceStrength = 'moderate';
    }

    // Status classification based purely on evidence
    let status: TopicStatus = 'partially_studied';
    let isInconsistent = false;
    let inconsistencyReason: string | undefined;
    let neglectedReason: string | undefined;

    if (daysSince !== null && daysSince >= 14) {
      status = 'neglected';
      neglectedReason = `بیش از ۱۴ روز (${daysSince} روز) از آخرین مطالعه یا مرور این مبحث گذشته است.`;
    } else if (evidenceStrength === 'high' && accuracy !== null && accuracy >= 75) {
      status = 'mastered';
    } else if (accuracy !== null && accuracy < 50 && attempted >= 15) {
      status = 'weak';
      topWeakTopics.push({
        subject: item.subject,
        topic: item.topic,
        reason: `درصد پاسخگویی ضعیف (${accuracy}٪) از مجموع ${attempted} تست حل‌شده`,
      });
    } else if (sessionCount >= 2 && totalMinutes >= 90) {
      status = 'reviewed';
    } else if (totalMinutes >= 45 || totalTests >= 20) {
      status = 'studied';
    } else {
      status = 'partially_studied';
    }

    // Inconsistency detection
    // e.g., Progress entry logged as complete, but zero tests or under 15 minutes studied
    if (item.progressEntries.length > 0 && totalMinutes < 15 && totalTests === 0) {
      isInconsistent = true;
      inconsistencyReason = 'سرفصل در لیست پیشرفت ثبت شده اما جلسه مطالعاتی یا تست مؤثری برای آن ثبت نگردیده است.';
      inconsistentRecords.push({
        subject: item.subject,
        topic: item.topic,
        issue: inconsistencyReason,
      });
    }

    const metric: TopicMetrics = {
      subject: item.subject,
      subjectName: getSubject(item.subject).name || item.subject,
      topic: item.topic,
      chapter: item.chapter,
      status,
      totalMinutes,
      totalTests,
      correctTests,
      wrongTests,
      blankTests,
      testAccuracyPercent: accuracy,
      sessionCount,
      lastStudiedDay,
      daysSinceLastStudy: daysSince,
      evidenceStrength,
      isInconsistent,
      inconsistencyReason,
      neglectedReason,
    };

    if (!subjectSummaries[item.subject]) {
      subjectSummaries[item.subject] = {
        subject: item.subject,
        subjectName: getSubject(item.subject).name || item.subject,
        totalMinutes: 0,
        totalTests: 0,
        accuracyPercent: null,
        status: 'needs_attention',
        topicCount: 0,
        topics: [],
        weakTopics: [],
        neglectedTopics: [],
      };
    }

    const subj = subjectSummaries[item.subject];
    subj.topics.push(metric);
    subj.totalMinutes += totalMinutes;
    subj.totalTests += totalTests;
    subj.topicCount += 1;
    if (status === 'weak') subj.weakTopics.push(item.topic);
    if (status === 'neglected') subj.neglectedTopics.push(item.topic);
  }

  // Update subject-level accuracies and overall statuses
  let grandTotalMinutes = 0;
  let grandTotalTests = 0;
  let grandTotalCorrect = 0;
  let activeSubjectsCount = 0;
  const neglectedSubjects: string[] = [];

  for (const sKey of Object.keys(subjectSummaries)) {
    const s = subjectSummaries[sKey];
    grandTotalMinutes += s.totalMinutes;
    grandTotalTests += s.totalTests;

    const sSessions = activeSessions.filter((sess) => sess.subject === s.subject);
    const sCorrect = sSessions.reduce((acc, sess) => acc + (sess.correct || 0), 0);
    const sWrong = sSessions.reduce((acc, sess) => acc + (sess.wrong || 0), 0);
    const sAttempted = sCorrect + sWrong;
    grandTotalCorrect += sCorrect;

    s.accuracyPercent = sAttempted > 0 ? Math.round((sCorrect / sAttempted) * 100) : null;

    if (s.totalMinutes > 0) {
      activeSubjectsCount++;
      if (s.weakTopics.length > 0 || (s.accuracyPercent !== null && s.accuracyPercent < 55)) {
        s.status = 'needs_attention';
      } else if (s.accuracyPercent !== null && s.accuracyPercent >= 70 && s.totalMinutes >= 180) {
        s.status = 'strong';
      } else {
        s.status = 'balanced';
      }
    } else {
      s.status = 'neglected';
      neglectedSubjects.push(s.subjectName);
    }
  }

  const grandAttempted = activeSessions.reduce((acc, s) => acc + (s.correct || 0) + (s.wrong || 0), 0);
  const overallAccuracy = grandAttempted > 0 ? Math.round((grandTotalCorrect / grandAttempted) * 100) : null;

  // Synthesize actionable insights
  const actionableInsights: string[] = [];
  if (neglectedSubjects.length > 0) {
    actionableInsights.push(`دروس [${neglectedSubjects.slice(0, 3).join('، ')}] هیچ مطالعه ثبت‌شده‌ای ندارند و نیازمند ورود به برنامه هستند.`);
  }
  if (topWeakTopics.length > 0) {
    const top = topWeakTopics[0];
    actionableInsights.push(`مبحث «${top.topic}» در درس ${getSubject(top.subject).name} به دلیل درصد پایین، نیازمند تست آموزشی و مرور مجدد است.`);
  }
  if (inconsistentRecords.length > 0) {
    actionableInsights.push(`${inconsistentRecords.length} سرفصل بدون ثبت تایمر مطالعه در لیست پیشرفت وجود دارد که نیازمند تثبیت است.`);
  }

  return {
    generatedAt: Date.now(),
    today: currentDayKey,
    overallStatus: topWeakTopics.length > 2 || neglectedSubjects.length > 1 ? 'critical_gaps' : 'balanced',
    measuredFacts: {
      totalStudyHours: Math.round((grandTotalMinutes / 60) * 10) / 10,
      totalTestsAttempted: grandTotalTests,
      overallAccuracy,
      activeSubjectsCount,
    },
    subjects: subjectSummaries,
    neglectedSubjects,
    topWeakTopics: topWeakTopics.slice(0, 5),
    inconsistentRecords,
    actionableInsights,
  };
}
