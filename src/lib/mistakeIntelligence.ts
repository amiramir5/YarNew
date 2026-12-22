/**
 * YarNew Mistake Notebook & Leitner Intelligence Engine
 * 
 * Analyzes mistake patterns, categorizes error causes, identifies stalled cards in the Leitner box,
 * and proposes targeted review interventions while strictly preserving card history and scheduling.
 */

import { MistakeCard } from '../types';
import { getSubject } from './constants';
import { studyDayKey, normalizeStudyDay } from './jalali';
import { isArchivedCard } from './recall';

export interface MistakePatternSummary {
  cause: string;
  count: number;
  percentage: number;
  subjectsAffected: string[];
}

export interface StalledCardInsight {
  cardId: string;
  subject: string;
  subjectName: string;
  question: string;
  cause: string;
  box: number;
  failureCount: number;
  lastReviewDate?: string;
  recommendation: string;
}

export interface LeitnerIntelligenceReport {
  generatedAt: number;
  today: string;
  totalCards: number;
  activeCards: number;
  dueCardsCount: number;
  overdueCardsCount: number;
  boxDistribution: Array<{ box: number; count: number; percentage: number }>;
  causePatterns: MistakePatternSummary[];
  dominantCause: string | null;
  stalledCards: StalledCardInsight[];
  subjectMistakeDensity: Array<{ subject: string; subjectName: string; count: number; highPriorityCount: number }>;
  recommendedActions: string[];
}

/**
 * Analyzes stored mistake cards to extract recurring patterns and Leitner insights.
 */
export function analyzeMistakesAndLeitner(
  mistakes: MistakeCard[],
  currentDay = studyDayKey()
): LeitnerIntelligenceReport {
  const activeCards = mistakes.filter((m) => !m.deleted_at && !isArchivedCard(m));
  const total = activeCards.length;

  // Box distribution
  const boxCounts = [0, 0, 0, 0, 0, 0]; // index 1..5
  const causeMap = new Map<string, { count: number; subjects: Set<string> }>();
  const subjectMap = new Map<string, { count: number; highPriority: number }>();
  const stalledCards: StalledCardInsight[] = [];

  let dueCount = 0;
  let overdueCount = 0;

  for (const card of activeCards) {
    const b = Math.max(1, Math.min(5, card.box || 1));
    boxCounts[b]++;

    // Check due / overdue
    const reviewDay = normalizeStudyDay(card.next_review);
    if (reviewDay && reviewDay <= currentDay) {
      dueCount++;
      if (reviewDay < currentDay) {
        overdueCount++;
      }
    }

    // Cause aggregation
    const cause = (card.cause || 'سایر').trim();
    if (!causeMap.has(cause)) {
      causeMap.set(cause, { count: 0, subjects: new Set() });
    }
    const cEntry = causeMap.get(cause)!;
    cEntry.count++;
    cEntry.subjects.add(getSubject(card.subject).name || card.subject);

    // Subject density
    if (!subjectMap.has(card.subject)) {
      subjectMap.set(card.subject, { count: 0, highPriority: 0 });
    }
    const sEntry = subjectMap.get(card.subject)!;
    sEntry.count++;
    if ((card.importance || 0) >= 4) {
      sEntry.highPriority++;
    }

    // Stalled cards detection:
    // A card in Box 1 or 2 with 2 or more incorrect reviews in its history
    const history = card.history || [];
    const wrongReviews = history.filter((h) => !h.right).length;
    if (b <= 2 && wrongReviews >= 2) {
      stalledCards.push({
        cardId: card.id,
        subject: card.subject,
        subjectName: getSubject(card.subject).name || card.subject,
        question: card.question.slice(0, 80) + (card.question.length > 80 ? '...' : ''),
        cause: card.cause,
        box: b,
        failureCount: wrongReviews,
        recommendation: 'این نکته مکرراً فراموش شده است؛ پیشنهاد می‌شود توضیح مفهومی جدید یا تست متناظر با آن مطالعه شود.',
      });
    }
  }

  // Format causes
  const causePatterns: MistakePatternSummary[] = [];
  let dominantCause: string | null = null;
  let maxCauseCount = 0;

  for (const [cause, entry] of causeMap.entries()) {
    const percentage = total > 0 ? Math.round((entry.count / total) * 100) : 0;
    causePatterns.push({
      cause,
      count: entry.count,
      percentage,
      subjectsAffected: Array.from(entry.subjects),
    });
    if (entry.count > maxCauseCount) {
      maxCauseCount = entry.count;
      dominantCause = cause;
    }
  }
  causePatterns.sort((a, b) => b.count - a.count);

  // Format subjects
  const subjectDensity: Array<{ subject: string; subjectName: string; count: number; highPriorityCount: number }> = [];
  for (const [subj, entry] of subjectMap.entries()) {
    subjectDensity.push({
      subject: subj,
      subjectName: getSubject(subj).name || subj,
      count: entry.count,
      highPriorityCount: entry.highPriority,
    });
  }
  subjectDensity.sort((a, b) => b.count - a.count);

  // Recommendations
  const recommendedActions: string[] = [];
  if (dueCount > 0) {
    recommendedActions.push(`امروز ${dueCount} کارت لایتنر آماده مرور دارید (از جمله ${overdueCount} کارت عقب‌افتاده)؛ حتماً قبل از مطالعه جدید مرور شوند.`);
  }
  if (dominantCause && dominantCause.includes('مفهوم')) {
    recommendedActions.push('علت اصلی خطاهای شما «ضعف مفهومی» است؛ به‌جای تست‌زنی سرعتی، روی مطالعه دقیق متن کتاب درسی و درسنامه تمرکز کنید.');
  } else if (dominantCause && dominantCause.includes('محاسبه')) {
    recommendedActions.push('خطای محاسباتی عامل بیشترین اشتباهات است؛ از چک‌نویس تمیز و محاسبات عددی مرحله‌به‌مرحله روی کاغذ استفاده کنید.');
  }
  if (stalledCards.length > 0) {
    recommendedActions.push(`${stalledCards.length} کارت در جعبه‌های ابتدایی قفل شده‌اند؛ بازنویسی صورت نکته و ایجاد کلیدواژه ذهنی توصیه می‌شود.`);
  }

  return {
    generatedAt: Date.now(),
    today: currentDay,
    totalCards: total,
    activeCards: total,
    dueCardsCount: dueCount,
    overdueCardsCount: overdueCount,
    boxDistribution: [1, 2, 3, 4, 5].map((b) => ({
      box: b,
      count: boxCounts[b],
      percentage: total > 0 ? Math.round((boxCounts[b] / total) * 100) : 0,
    })),
    causePatterns,
    dominantCause,
    stalledCards: stalledCards.slice(0, 5),
    subjectMistakeDensity: subjectDensity,
    recommendedActions,
  };
}
