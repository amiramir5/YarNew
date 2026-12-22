/**
 * YarNew Exam Analysis Engine
 * 
 * Provides in-depth, mathematically sound analysis of stored exams.
 * Analyzes net percentage trends, mistake patterns, and classifies errors into
 * knowledge gaps, careless mistakes, and time-management issues based on real data.
 */

import { Exam } from '../types';
import { getSubject, isComprehensiveExamSubject } from './constants';
import { calcKonkoorPercent, normalizeStudyDay } from './jalali';

export type ErrorClassification =
  | 'knowledge_gap'    // Low accuracy (<40%) or heavy blanks with low attempts
  | 'careless_mistake' // Good correct count but high negative marking from wrong answers
  | 'time_management'  // High blank count (>30%) despite high accuracy on attempted questions (>75%)
  | 'balanced';        // Normal balanced distribution

export interface ExamAnalysisItem {
  examId: string;
  day: string;
  subject: string;
  subjectName: string;
  correct: number;
  wrong: number;
  blank: number;
  totalQuestions: number;
  durationMinutes: number;
  calculatedPercent: number;
  recordedPercent: number;
  accuracyRate: number; // correct / (correct + wrong)
  attemptRate: number;  // (correct + wrong) / total
  classification: ErrorClassification;
  classificationReason: string;
  note?: string;
}

export interface SubjectExamTrend {
  subject: string;
  subjectName: string;
  examCount: number;
  averagePercent: number;
  bestPercent: number;
  worstPercent: number;
  trend: 'improving' | 'declining' | 'stable' | 'volatile';
  primaryIssue: ErrorClassification;
  exams: ExamAnalysisItem[];
}

export interface ComprehensiveExamReport {
  generatedAt: number;
  totalExamsAnalyzed: number;
  averageOverallPercent: number;
  strongestSubject: { subject: string; subjectName: string; avgPercent: number } | null;
  weakestSubject: { subject: string; subjectName: string; avgPercent: number } | null;
  subjectTrends: Record<string, SubjectExamTrend>;
  errorClassificationBreakdown: Record<ErrorClassification, number>;
  recurringMistakeSubjects: string[];
  recommendations: string[];
}

/**
 * Classifies an individual exam's error profile from real question counts.
 */
export function classifyExamErrors(
  correct: number,
  wrong: number,
  blank: number
): { classification: ErrorClassification; reason: string } {
  const total = correct + wrong + blank;
  if (total === 0) {
    return { classification: 'balanced', reason: 'سؤالی در آزمون ثبت نشده است.' };
  }

  const attempted = correct + wrong;
  const accuracy = attempted > 0 ? (correct / attempted) * 100 : 0;
  const blankRate = (blank / total) * 100;

  // Case 1: Time management
  // High blanks (>30%), but high accuracy on what was answered (>75%)
  if (blankRate >= 30 && accuracy >= 75) {
    return {
      classification: 'time_management',
      reason: `دقت سؤالات حل‌شده عالی است (${Math.round(accuracy)}٪)، اما ${Math.round(blankRate)}٪ سؤالات بی‌پاسخ مانده که نشانه کمبود زمان در جلسه آزمون است.`,
    };
  }

  // Case 2: Knowledge gap
  // Accuracy is low (<50%) or combined with high blanks
  if (accuracy < 50 || (blankRate >= 40 && accuracy < 60)) {
    return {
      classification: 'knowledge_gap',
      reason: `درصد پاسخگویی (${Math.round(accuracy)}٪) نشانه ضعف در تسلط مفهومی و عدم یادگیری کامل پیش‌نیازهای این مبحث است.`,
    };
  }

  // Case 3: Careless mistakes
  // Answered a lot of questions, accuracy is reasonably high (>=50%), but wrong answers are dragging down score
  if (attempted >= 8 && wrong >= 3 && (wrong / attempted) >= 0.22) {
    return {
      classification: 'careless_mistake',
      reason: `تعداد غلط‌ها (${wrong} سؤال نادرست از ${attempted} پاسخ) نمره منفی سنگینی وارد کرده است. نشانه بی‌دقتی محاسباتی یا شتاب‌زدگی در گزینه‌زنی.`,
    };
  }

  return {
    classification: 'balanced',
    reason: 'توزیع سؤالات درست، نادرست و نزده در حد تعادل و قابل قبول است.',
  };
}

/**
 * Evaluates performance trends across multiple exams for a given subject.
 */
function evaluateTrend(percentages: number[]): 'improving' | 'declining' | 'stable' | 'volatile' {
  if (percentages.length < 2) return 'stable';

  // Check if consistently improving or declining
  let isMonotonicUp = true;
  let isMonotonicDown = true;
  for (let i = 1; i < percentages.length; i++) {
    if (percentages[i] < percentages[i - 1]) isMonotonicUp = false;
    if (percentages[i] > percentages[i - 1]) isMonotonicDown = false;
  }

  if (isMonotonicUp && percentages[percentages.length - 1] - percentages[0] >= 10) {
    return 'improving';
  }
  if (isMonotonicDown && percentages[0] - percentages[percentages.length - 1] >= 10) {
    return 'declining';
  }

  const firstHalf = percentages.slice(0, Math.ceil(percentages.length / 2));
  const secondHalf = percentages.slice(Math.ceil(percentages.length / 2));

  const avg1 = firstHalf.reduce((a, b) => a + b, 0) / firstHalf.length;
  const avg2 = secondHalf.reduce((a, b) => a + b, 0) / secondHalf.length;

  const diff = avg2 - avg1;

  // Check direction reversals (volatility: sharp changes in opposite directions)
  let reversals = 0;
  for (let i = 2; i < percentages.length; i++) {
    const d1 = percentages[i - 1] - percentages[i - 2];
    const d2 = percentages[i] - percentages[i - 1];
    if ((d1 >= 15 && d2 <= -15) || (d1 <= -15 && d2 >= 15)) {
      reversals++;
    }
  }
  if (reversals >= 1) return 'volatile';

  if (diff >= 7) return 'improving';
  if (diff <= -7) return 'declining';
  return 'stable';
}

/**
 * Comprehensive analysis of all stored exams.
 */
import {sectionsOf,written} from './assessment';
export function analyzeExams(exams: Exam[]): ComprehensiveExamReport {
  const activeExams = exams
    .filter((e) => !e.deleted_at && !written(e))
    .sort((a, b) => normalizeStudyDay(a.day).localeCompare(normalizeStudyDay(b.day)));

  const subjectMap = new Map<string, ExamAnalysisItem[]>();
  const errorCounts: Record<ErrorClassification, number> = {
    knowledge_gap: 0,
    careless_mistake: 0,
    time_management: 0,
    balanced: 0,
  };

  let grandPercentSum = 0;

  for (const e of activeExams) {
    const totalQ = (e.correct || 0) + (e.wrong || 0) + (e.blank || 0);
    const calculatedP = calcKonkoorPercent(e.correct || 0, e.wrong || 0, e.blank || 0);
    const recordedP = Number.isFinite(e.percent) ? e.percent : calculatedP;
    grandPercentSum += recordedP;

    const attempted = (e.correct || 0) + (e.wrong || 0);
    const accuracy = attempted > 0 ? Math.round(((e.correct || 0) / attempted) * 100) : 0;
    const attemptRate = totalQ > 0 ? Math.round((attempted / totalQ) * 100) : 0;

    const { classification, reason } = classifyExamErrors(e.correct || 0, e.wrong || 0, e.blank || 0);
    if(totalQ>0) errorCounts[classification]++;

    const item: ExamAnalysisItem = {
      examId: e.id,
      day: e.day,
      subject: e.subject,
      subjectName: getSubject(e.subject).name || e.subject,
      correct: e.correct || 0,
      wrong: e.wrong || 0,
      blank: e.blank || 0,
      totalQuestions: totalQ,
      durationMinutes: e.duration || 0,
      calculatedPercent: e.assessment?.kind==='raw'&&totalQ?100*e.correct/totalQ:totalQ?calculatedP:recordedP,
      recordedPercent: recordedP,
      accuracyRate: accuracy,
      attemptRate,
      classification,
      classificationReason: totalQ?reason:'فقط درصد ثبت شده است.',
      note: e.note,
    };

    // Comprehensive exams count toward overall totals and error patterns, but
    // they are not a single subject: keep them out of per-subject trends and
    // strongest/weakest subject analysis.
    for(const part of sectionsOf(e)) {
      const rows=subjectMap.get(part.subject)||[];
      rows.push(part===e ? item : {...item,subject:part.subject,subjectName:getSubject(part.subject).name,
        calculatedPercent:part.percent,recordedPercent:part.percent,classificationReason:'فقط درصد ثبت شده است.'});
      subjectMap.set(part.subject,rows);
    }
  }

  const subjectTrends: Record<string, SubjectExamTrend> = {};
  let strongestSubj: { subject: string; subjectName: string; avgPercent: number } | null = null;
  let weakestSubj: { subject: string; subjectName: string; avgPercent: number } | null = null;
  const recurringMistakeSubjects: string[] = [];

  for (const [subject, list] of subjectMap.entries()) {
    const pList = list.map((item) => item.recordedPercent);
    const avgP = Math.round(pList.reduce((a, b) => a + b, 0) / pList.length);
    const bestP = Math.max(...pList);
    const worstP = Math.min(...pList);
    const trend = evaluateTrend(pList);

    // Primary issue
    const issueFreq: Record<ErrorClassification, number> = {
      knowledge_gap: 0,
      careless_mistake: 0,
      time_management: 0,
      balanced: 0,
    };
    list.filter(i=>i.totalQuestions>0).forEach((i) => issueFreq[i.classification]++);
    let primaryIssue: ErrorClassification = 'balanced';
    let maxFreq = 0;
    for (const [iss, count] of Object.entries(issueFreq)) {
      if (iss !== 'balanced' && count > maxFreq) {
        maxFreq = count;
        primaryIssue = iss as ErrorClassification;
      }
    }

    if (primaryIssue === 'careless_mistake' || primaryIssue === 'knowledge_gap') {
      recurringMistakeSubjects.push(getSubject(subject).name || subject);
    }

    const sTrend: SubjectExamTrend = {
      subject,
      subjectName: getSubject(subject).name || subject,
      examCount: list.length,
      averagePercent: avgP,
      bestPercent: bestP,
      worstPercent: worstP,
      trend,
      primaryIssue,
      exams: list,
    };
    subjectTrends[subject] = sTrend;

    if (!strongestSubj || avgP > strongestSubj.avgPercent) {
      strongestSubj = { subject, subjectName: sTrend.subjectName, avgPercent: avgP };
    }
    if (!weakestSubj || avgP < weakestSubj.avgPercent) {
      weakestSubj = { subject, subjectName: sTrend.subjectName, avgPercent: avgP };
    }
  }

  // Recommendations
  const recommendations: string[] = [];
  if (weakestSubj) {
    recommendations.push(
      `کمترین میانگین درصد تستی مربوط به ${weakestSubj.subjectName} با ${weakestSubj.avgPercent}٪ است. پیش از انتخاب مبحث، سؤال‌های غلط را بررسی کن.`
    );
  }
  if (errorCounts.careless_mistake >= 2) {
    recommendations.push(
      'تعداد خطاهای بی‌دقتی در آزمون‌ها بالاست؛ از تکنیک ضربدر منها (× -) و خواندن کامل صورت سؤال تا کلمه پایانی استفاده کنید.'
    );
  }
  if (errorCounts.time_management >= 2) {
    recommendations.push(
      'کمبود زمان در آزمون‌ها مکرراً ثبت شده؛ در آزمون‌های تک‌درس زمان‌دار شرکت کنید و تکنیک زمان‌های نقصانی را اجرا نمایید.'
    );
  }

  return {
    generatedAt: Date.now(),
    totalExamsAnalyzed: activeExams.length,
    averageOverallPercent:
      activeExams.length > 0 ? Math.round(grandPercentSum / activeExams.length) : 0,
    strongestSubject: strongestSubj,
    weakestSubject: weakestSubj,
    subjectTrends,
    errorClassificationBreakdown: errorCounts,
    recurringMistakeSubjects,
    recommendations,
  };
}
