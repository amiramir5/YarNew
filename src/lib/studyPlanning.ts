/**
 * YarNew Intelligent Study Planning Assistant
 * 
 * Generates balanced, realistic daily and weekly study plans grounded in the student's
 * actual historical capacity, exam countdown, overdue Leitner reviews, and weak subjects.
 * 
 * Strict Rule: Never overwrites existing plans without explicit user approval.
 */

import { DailyPlan, PlanItem, Session, Exam, MistakeCard, AppSettings, ProgressEntry } from '../types';
import { calcDaysLeft, studyDayKey, addDays, normalizeStudyDay } from './jalali';
import { getSubject, KONKOOR_SUBJECTS } from './constants';
import { computeTopicIntelligence } from './topicIntelligence';
import { analyzeExams } from './examAnalysis';
import { isArchivedCard } from './recall';
import { planItemStatus } from './planMerge';

export interface PlannedStudyBlock {
  subject: string;
  subjectName: string;
  topic: string;
  type: 'آموزش' | 'تست آموزشی' | 'تست سنجشی' | 'مرور و لایتنر' | 'جمع‌بندی';
  suggestedDurationMinutes: number;
  rationale: string;
  priority: 'high' | 'medium' | 'normal';
}

export interface IntelligentDailyProposal {
  day: string;
  wakeTime: string;
  targetTotalMinutes: number;
  targetTotalTests: number;
  blocks: PlannedStudyBlock[];
  isWorkloadRealistic: boolean;
  workloadWarning?: string;
  rationale: string;
  daysToTargetExam: number | null;
  overdueTasksDetected: string[];
}

/**
 * Calculates historical daily average minutes over the last N days.
 */
function calculateHistoricalDailyAverage(sessions: Session[], end:string, days = 7): number {
  const start=addDays(end,1-days);
  const activeSessions = sessions.filter((s) => !s.deleted_at && normalizeStudyDay(s.day)>=start && normalizeStudyDay(s.day)<=end);
  const totalMins = activeSessions.reduce((acc, s) => acc + s.seconds, 0) / 60;
  return Math.round(totalMins / Math.max(1, days));
}

/**
 * Generates an intelligent, grounded daily plan proposal.
 */
export function generateIntelligentDailyPlan(params: {
  targetDay?: string;
  settings: AppSettings;
  sessions: Session[];
  exams: Exam[];
  mistakes: MistakeCard[];
  plans: DailyPlan[];
  progressList?: ProgressEntry[];
}): IntelligentDailyProposal {
  const {
    targetDay = studyDayKey(),
    settings,
    sessions,
    exams,
    mistakes,
    plans,
    progressList = [],
  } = params;
  const normalizedTargetDay = normalizeStudyDay(targetDay) || studyDayKey();

  const daysToExam = settings.examDate ? calcDaysLeft(settings.examDate) : null;
  const historicalAvgMinutes = calculateHistoricalDailyAverage(sessions, addDays(normalizedTargetDay,-1));
  const goalMinutes = settings.dailyGoalMinutes || 360; // 6 hours default

  const existing=plans.find(p=>!p.deleted_at&&normalizeStudyDay(p.day)===normalizedTargetDay);
  const off=settings.daysOff?.some(d=>normalizeStudyDay(d)===normalizedTargetDay);
  const recentPeak=sessions.reduce((peak,s)=>!s.deleted_at&&s.day>=addDays(normalizedTargetDay,-7)&&s.day<normalizedTargetDay?Math.max(peak,s.seconds/60):peak,0);
  const spent=Math.round(sessions.reduce((total,s)=>!s.deleted_at&&normalizeStudyDay(s.day)===normalizedTargetDay?total+(s.seconds||0):total,0)/60);
  const realisticTargetMinutes = off?0:Math.min(Math.max(0,goalMinutes-spent),Math.max(0,720-spent),Math.max(90,Math.min(180,Math.round(recentPeak*1.5)),Math.round(historicalAvgMinutes*1.25)));

  // Overdue tasks from previous plans
  const previousPlans = plans
    .filter((p) => {
      const planDay = normalizeStudyDay(p.day);
      return !p.deleted_at && planDay && planDay < normalizedTargetDay;
    })
    .sort((a, b) => normalizeStudyDay(b.day).localeCompare(normalizeStudyDay(a.day)))
    .slice(0, 3);

  const overdueTasks: string[] = [];
  for (const prev of previousPlans) {
    for (const item of prev.items || []) {
      if (planItemStatus(item) !== 'full' && item.text) {
        overdueTasks.push(item.text);
      }
    }
  }

  // Study intelligence diagnostics
  const topicIntel = computeTopicIntelligence(sessions, progressList, exams.filter(e=>e.assessment?.kind!=='written'), normalizedTargetDay);
  const examIntel = analyzeExams(exams);
  const dueMistakes = mistakes.filter((m) => {
    const reviewDay = normalizeStudyDay(m.next_review);
    return !m.deleted_at && !isArchivedCard(m) && reviewDay && reviewDay <= normalizedTargetDay;
  });

  const blocks: PlannedStudyBlock[] = [];
  let allocatedMinutes = 0;

  // Block 1: Mandatory Leitner & Mistake Review (30-45m)
  if (dueMistakes.length > 0) {
    const dur = Math.min(45, Math.max(25, dueMistakes.length * 2));
    blocks.push({
      subject: 'general',
      subjectName: 'مرور جعبه لایتنر',
      topic: `${dueMistakes.length} کارت آماده مرور`,
      type: 'مرور و لایتنر',
      suggestedDurationMinutes: dur,
      rationale: 'مرور فاصله‌دار لایتنر قبل از مطالعه جدید از افت اطلاعات در حافظه بلندمدت جلوگیری می‌کند.',
      priority: 'high',
    });
    allocatedMinutes += dur;
  }

  // Block 2: Weakest Exam Subject (75-90m)
  if (examIntel.weakestSubject) {
    const dur = 90;
    blocks.push({
      subject: examIntel.weakestSubject.subject,
      subjectName: examIntel.weakestSubject.subjectName,
      topic: 'رفع اشکال مباحث پرخطا و تست آموزشی',
      type: 'تست آموزشی',
      suggestedDurationMinutes: dur,
      rationale: `میانگین درصد تستی ${examIntel.weakestSubject.subjectName} در آزمون‌های ثبت‌شده ${examIntel.weakestSubject.avgPercent}٪ است.`,
      priority: 'high',
    });
    allocatedMinutes += dur;
  }

  const recent=sessions.filter(s=>!s.deleted_at&&s.day<=normalizedTargetDay&&s.seconds>0).sort((a,b)=>b.day.localeCompare(a.day)||b.created_at-a.created_at)[0];
  if(recent){
    const duration=Math.min(75,Math.max(25,Math.round(recent.seconds/60)));
    blocks.push({subject:recent.subject,subjectName:getSubject(recent.subject).name,topic:`بازیابی از حافظه و بررسی پاسخ‌ها: ${recent.chapter||recent.goftar||'آخرین پارت'}`,type:'جمع‌بندی',suggestedDurationMinutes:duration,rationale:`آخرین پارت ثبت‌شده در ${recent.day}`,priority:'high'});
    allocatedMinutes+=duration;
  }
  const neglected=KONKOOR_SUBJECTS.find(subject=>topicIntel.neglectedSubjects.includes(subject.name)&&sessions.some(s=>!s.deleted_at&&s.subject===subject.id&&s.day<=addDays(normalizedTargetDay,-14)));
  if (recent && neglected) {
    const subjName = neglected.name;
    const subjId = neglected.id;
    const dur = 75;
    blocks.push({
      subject: subjId,
      subjectName: subjName,
      topic: 'شروع سرفصل جدید و آموزش مفهومی',
      type: 'آموزش',
      suggestedDurationMinutes: dur,
      rationale: `درس ${subjName} در دو هفته گذشته مطالعه‌ای نداشته و در معرض فراموشی است.`,
      priority: 'high',
    });
    allocatedMinutes += dur;
  } else if (topicIntel.topWeakTopics.length > 0) {
    const topWeak = topicIntel.topWeakTopics[0];
    const dur = 75;
    blocks.push({
      subject: topWeak.subject,
      subjectName: getSubject(topWeak.subject).name || topWeak.subject,
      topic: topWeak.topic,
      type: 'تست آموزشی',
      suggestedDurationMinutes: dur,
      rationale: topWeak.reason,
      priority: 'high',
    });
    allocatedMinutes += dur;
  }

  // Fill remaining capacity with core rotation (Biology, Chemistry, Math/Physics)
  const rotationPool = [...new Set(sessions.filter(s=>!s.deleted_at&&s.day<normalizedTargetDay).sort((a,b)=>b.day.localeCompare(a.day)).map(s=>s.subject))];
  for (const sId of rotationPool) {
    if (allocatedMinutes + 75 > realisticTargetMinutes) break;
    // Don't duplicate subjects already in plan
    if (blocks.some((b) => b.subject === sId)) continue;

    const sName = getSubject(sId).name || sId;
    const dur = 75;
    blocks.push({
      subject: sId,
      subjectName: sName,
      topic: 'تثبیت مبحث جاری و تست‌زنی سنجشی',
      type: 'تست سنجشی',
      suggestedDurationMinutes: dur,
      rationale: `حفظ پیوستگی مطالعه درس ${sName} در بودجه‌بندی استاندارد کنکور.`,
      priority: 'normal',
    });
    allocatedMinutes += dur;
  }

  allocatedMinutes=0;
  for(const [index,block] of blocks.entries()){
    const remaining=realisticTargetMinutes-allocatedMinutes;
    if(remaining<5){blocks.splice(index);break;}
    block.suggestedDurationMinutes=Math.min(remaining,block.suggestedDurationMinutes);
    allocatedMinutes+=block.suggestedDurationMinutes;
  }
  // Check workload realism
  let isWorkloadRealistic = true;
  let workloadWarning: string | undefined;

  if (allocatedMinutes > 720) {
    isWorkloadRealistic = false;
    workloadWarning = 'برنامه پیشنهادی بیش از ۱۲ ساعت است و باعث فرسودگی ذهنی می‌شود؛ ساعت مطالعه تعدیل شد.';
  } else if (historicalAvgMinutes > 0 && allocatedMinutes > historicalAvgMinutes * 1.8) {
    workloadWarning = `ساعت مطالعه پیشنهادی (${Math.round(allocatedMinutes / 60)} ساعت) جهش زیادی نسبت به میانگین هفته گذشته شما (${Math.round(historicalAvgMinutes / 60)} ساعت) دارد. پیشنهاد می‌شود گام‌به‌گام افزایش دهید.`;
  }

  const rationale = `برنامه روز ${normalizedTargetDay} بر پایه ${Math.round(allocatedMinutes / 60)} ساعت و ${blocks.length} پارت مطالعاتی هدفمند تنظیم شده است؛ اولویت با تثبیت لایتنر و رفع نقاط ضعف آزمون‌ها است.`;

  return {
    day: normalizedTargetDay,
    wakeTime: existing?.wake_time || '05:00',
    targetTotalMinutes: allocatedMinutes,
    targetTotalTests: Math.round(allocatedMinutes * 0.35),
    blocks,
    isWorkloadRealistic,
    workloadWarning,
    rationale,
    daysToTargetExam: daysToExam,
    overdueTasksDetected: overdueTasks.slice(0, 5),
  };
}

/**
 * Converts an IntelligentDailyProposal into PlanItem array for the DailyPlan model.
 */
export function proposalToPlanItems(proposal: IntelligentDailyProposal): PlanItem[] {
  return proposal.blocks.map((b) => ({
    text: `[${b.subjectName}] ${b.topic} (${b.type} - ${b.suggestedDurationMinutes} دقیقه)`,
    done: false,
  }));
}
