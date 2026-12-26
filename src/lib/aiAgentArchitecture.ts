/**
 * YarNew AI Architecture & Tool Calling Subsystem
 * 
 * Central AI engine powering agentic capabilities across YarNew:
 * - Structured Tool Calling contracts (Read vs Write segregation with mandatory user confirmation)
 * - Event-Driven proactive analysis pipeline
 * - Audit-logged mutations
 * - Study Intelligence & Report Tool dispatchers
 */

import { Session, Exam, MistakeCard, DailyPlan, ProgressEntry, AppSettings } from '../types';
import {
  loadSessions,
  loadExams,
  loadMistakes,
  loadPlans,
  loadProgress,
  loadSettings,
  savePlans,
  saveMistakes,
  saveProgress,
  loadTimerState,
  getActiveUserEmail,
} from './storage';
import { studyDayKey, normalizeStudyDay } from './jalali';
import { mergePlansForDay } from './planMerge';
import { buildStudySnapshot, formatSnapshotForPrompt } from './studySnapshot';
import { computeTopicIntelligence } from './topicIntelligence';
import { analyzeExams } from './examAnalysis';
import { analyzeMistakesAndLeitner } from './mistakeIntelligence';
import { isArchivedCard } from './recall';
import { generateDailyReport, generateWeeklyReport } from './studyReports';
import { generateIntelligentDailyPlan, proposalToPlanItems } from './studyPlanning';
import { logAiActionProposed, updateAiAuditRecord } from './aiAuditLog';

export interface ToolDefinition {
  name: string;
  description: string;
  isMutation: boolean;
  requiresUserConfirmation: boolean;
  parameters: {
    type: 'object';
    properties: Record<string, { type: string; description: string; enum?: string[] }>;
    required?: string[];
  };
}

export interface ToolCallRequest {
  toolName: string;
  callId: string;
  arguments: Record<string, any>;
}

export interface ToolCallResult {
  callId: string;
  success: boolean;
  data?: any;
  error?: string;
  needsConfirmation?: boolean;
}

/**
 * Standard Tool Registry for YarNew AI Agent
 */
export const YARNEW_AI_TOOLS: Record<string, ToolDefinition> = {
  // --- READ TOOLS (Zero Risk, Autonomous Execution) ---
  getDailyStudySummary: {
    name: 'getDailyStudySummary',
    description: 'خلاصه دقیق عملکرد امروز دانش‌آموز (دقایق مطالعه، تعداد تست، درصد تحقق هدف و تایمر جاری)',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {
        day: { type: 'string', description: 'تاریخ روز مورد نظر به فرمت ایزو یا شمسی (اختیاری)' },
      },
    },
  },

  getStudyHistory: {
    name: 'getStudyHistory',
    description: 'دریافت تاریخچه جلسات مطالعاتی دانش‌آموز بر اساس تعداد روز مشخص (پیش‌فرض ۷ روز اخیر)',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {
        days: { type: 'number', description: 'تعداد روزهای گذشته برای استخراج آمار (مثلاً ۷ یا ۱۴)' },
        subject: { type: 'string', description: 'نام اختصاصی درس (اختیاری: bio, chem, math, phys)' },
      },
    },
  },

  getExamResults: {
    name: 'getExamResults',
    description: 'دریافت نتایج و درصدهای آزمون‌های آزمایشی دانش‌آموز با تفکیک درست، غلط و نزده',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {
        limit: { type: 'number', description: 'تعداد آخرین آزمون‌ها' },
        subject: { type: 'string', description: 'نام درس خاص (اختیاری)' },
      },
    },
  },

  getLeitnerStatistics: {
    name: 'getLeitnerStatistics',
    description: 'بررسی وضعیت جعبه لایتنر: تعداد کارت‌های نیازمند مرور، کارت‌های عقب‌افتاده و توزیع جعبه‌ها',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  getSubjectProgress: {
    name: 'getSubjectProgress',
    description: 'دریافت وضعیت پیشرفت فصول، تست‌های حل‌شده و درصد پوشش سرفصل‌های درسی',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {
        subject: { type: 'string', description: 'نام درس مورد نظر' },
      },
    },
  },

  getTopicIntelligence: {
    name: 'getTopicIntelligence',
    description: 'تحلیل هوشمند وضعیت تسلط مباحث (مسلط، مرور شده، مطالعه‌شده، ضعیف و مباحث رهاشده)',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  getExamAnalysis: {
    name: 'getExamAnalysis',
    description: 'تحلیل پیشرفته آزمون‌ها: روند تغییر درصدها، تفکیک خطای محاسباتی، ضعف علمی و کمبود زمان',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  getMistakeIntelligence: {
    name: 'getMistakeIntelligence',
    description: 'تحلیل هوشمند دفترچه اشتباهات: فراوانی علل خطا (مفهوم، محاسبه، زمان) و کارت‌های قفل‌شده',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {},
    },
  },

  getStudyReport: {
    name: 'getStudyReport',
    description: 'دریافت گزارش دقیق و مستند عملکرد تحصیلی (روزانه یا هفتگی) بر پایه داده‌های واقعی',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {
        period: { type: 'string', enum: ['daily', 'weekly'], description: 'بازه گزارش: روزانه یا هفتگی' },
        day: { type: 'string', description: 'تاریخ روز مورد نظر (اختیاری)' },
      },
    },
  },

  getStudyPlan: {
    name: 'getStudyPlan',
    description: 'مشاهده برنامه مطالعاتی ثبت‌شده برای روز جاری یا یک تاریخ مشخص',
    isMutation: false,
    requiresUserConfirmation: false,
    parameters: {
      type: 'object',
      properties: {
        day: { type: 'string', description: 'تاریخ روز مورد نظر (اختیاری)' },
      },
    },
  },

  // --- WRITE / MUTATION TOOLS (Require Explicit User Confirmation) ---
  suggestStudyPlan: {
    name: 'suggestStudyPlan',
    description: 'پیشنهاد و ثبت برنامه مطالعاتی جدید در تقویم کاری دانش‌آموز (نیازمند تأیید صریح کاربر)',
    isMutation: true,
    requiresUserConfirmation: true,
    parameters: {
      type: 'object',
      properties: {
        day: { type: 'string', description: 'روز مورد نظر' },
        wake_time: { type: 'string', description: 'ساعت بیداری' },
        items: { type: 'string', description: 'آرایه‌ای از پارت‌های مطالعه با زمان و مبحث' },
      },
      required: ['day', 'items'],
    },
  },

  updateSubjectProgress: {
    name: 'updateSubjectProgress',
    description: 'به‌روزرسانی درصد یا وضعیت مطالعه یک فصل/گفتار در سیستم پیشرفت درسی (نیازمند تأیید)',
    isMutation: true,
    requiresUserConfirmation: true,
    parameters: {
      type: 'object',
      properties: {
        subject: { type: 'string', description: 'نام درس' },
        chapter: { type: 'string', description: 'عنوان فصل یا گفتار' },
        note: { type: 'string', description: 'یادداشت یا توضیحات پیشرفت' },
      },
      required: ['subject', 'chapter'],
    },
  },

  createLeitnerCardFromMistake: {
    name: 'createLeitnerCardFromMistake',
    description: 'ایجاد خودکار یک کارت لایتنر از نکته یا دام تستی کشف‌شده (نیازمند تأیید کاربر)',
    isMutation: true,
    requiresUserConfirmation: true,
    parameters: {
      type: 'object',
      properties: {
        subject: { type: 'string', description: 'درس' },
        question: { type: 'string', description: 'متن سؤال یا نکته دام‌دار' },
        cause: { type: 'string', description: 'علت خطا (مفهوم، محاسبه، زمان، بی‌دقتی)' },
        importance: { type: 'number', description: 'درجه اهمیت از ۱ تا ۵' },
        chapter: { type: 'string', description: 'فصل یا مبحث درسی (اختیاری)' },
      },
      required: ['subject', 'question', 'cause'],
    },
  },
};

/**
 * Tool Execution Dispatcher
 */
export async function executeAiToolCall(
  request: ToolCallRequest,
  userConfirmed = false,
  auditRecordId?: string
): Promise<ToolCallResult> {
  const tool = YARNEW_AI_TOOLS[request.toolName];
  if (!tool) {
    return { callId: request.callId, success: false, error: `ابزار ${request.toolName} تعریف نشده است.` };
  }

  // Intercept mutations if not yet confirmed by user
  if (tool.isMutation && tool.requiresUserConfirmation && !userConfirmed) {
    const auditRecord = logAiActionProposed(
      request.toolName,
      tool.description,
      request.arguments
    );
    return {
      callId: request.callId,
      success: false,
      needsConfirmation: true,
      data: {
        auditId: auditRecord.id,
        actionDescription: tool.description,
        proposedChanges: request.arguments,
      },
    };
  }

  try {
    switch (request.toolName) {
      case 'getDailyStudySummary': {
        const day = normalizeStudyDay(String(request.arguments.day || studyDayKey())) || studyDayKey();
        const sessions = loadSessions().filter((s) => !s.deleted_at && normalizeStudyDay(s.day) === day);
        const timerState = loadTimerState();
        let activeSeconds = 0;
        let isRunning = false;
        if (timerState && timerState.status === 'running' && timerState.started_at) {
          isRunning = true;
          activeSeconds = Math.round((Date.now() - timerState.started_at + (timerState.accumulated_ms || 0)) / 1000);
        }
        const totalMinutes = Math.round((sessions.reduce((acc, s) => acc + s.seconds, 0) + activeSeconds) / 60);
        const totalTests = sessions.reduce((acc, s) => acc + (s.correct || 0) + (s.wrong || 0) + (s.blank || 0), 0);
        const settings = loadSettings();
        const goalMinutes = settings.dailyGoalMinutes || 360;

        return {
          callId: request.callId,
          success: true,
          data: {
            day,
            totalMinutes,
            totalTests,
            sessionCount: sessions.length,
            goalMinutes,
            goalCompletionPercent: Math.min(100, Math.round((totalMinutes / goalMinutes) * 100)),
            isTimerActive: isRunning,
          },
        };
      }

      case 'getStudyHistory': {
        const days = Number(request.arguments.days) || 7;
        const subject = request.arguments.subject;
        let sessions = loadSessions().filter((s) => !s.deleted_at);
        if (subject) {
          sessions = sessions.filter((s) => s.subject === subject);
        }
        return { callId: request.callId, success: true, data: sessions.slice(0, days * 10) };
      }

      case 'getExamResults': {
        const limit = Number(request.arguments.limit) || 10;
        const subject = request.arguments.subject;
        let exams = loadExams().filter((e) => !e.deleted_at);
        if (subject) {
          exams = exams.filter((e) => e.subject === subject);
        }
        return { callId: request.callId, success: true, data: exams.slice(0, limit) };
      }

      case 'getLeitnerStatistics': {
        const liveMistakes = loadMistakes().filter((m) => !m.deleted_at);
        const mistakes = liveMistakes.filter((m) => !isArchivedCard(m));
        const today = studyDayKey();
        const due = mistakes.filter((m) => {
          const reviewDay = normalizeStudyDay(m.next_review);
          return reviewDay && reviewDay <= today;
        });
        const overdue = mistakes.filter((m) => {
          const reviewDay = normalizeStudyDay(m.next_review);
          return reviewDay && reviewDay < today;
        });
        return {
          callId: request.callId,
          success: true,
          data: {
            totalCards: mistakes.length,
            archivedCount: liveMistakes.length - mistakes.length,
            dueCount: due.length,
            overdueCount: overdue.length,
            boxDistribution: [1, 2, 3, 4, 5].map((b) => ({
              box: b,
              count: mistakes.filter((m) => m.box === b).length,
            })),
          },
        };
      }

      case 'getSubjectProgress': {
        const progress = loadProgress();
        const subject = request.arguments.subject;
        const filtered = subject ? progress.filter((p) => p.subject === subject) : progress;
        return { callId: request.callId, success: true, data: filtered };
      }

      case 'getTopicIntelligence': {
        const sessions = loadSessions();
        const progress = loadProgress();
        const exams = loadExams();
        const intel = computeTopicIntelligence(sessions, progress, exams);
        return { callId: request.callId, success: true, data: intel };
      }

      case 'getExamAnalysis': {
        const exams = loadExams();
        const analysis = analyzeExams(exams);
        return { callId: request.callId, success: true, data: analysis };
      }

      case 'getMistakeIntelligence': {
        const mistakes = loadMistakes();
        const analysis = analyzeMistakesAndLeitner(mistakes);
        return { callId: request.callId, success: true, data: analysis };
      }

      case 'getStudyReport': {
        const period = request.arguments.period === 'weekly' ? 'weekly' : 'daily';
        const sessions = loadSessions();
        const exams = loadExams();
        const mistakes = loadMistakes();
        const plans = loadPlans();
        const settings = loadSettings();
        const day = request.arguments.day || studyDayKey();

        if (period === 'weekly') {
          const rep = generateWeeklyReport({ sessions, exams, mistakes, plans, settings, currentDay: day });
          return { callId: request.callId, success: true, data: rep };
        } else {
          const rep = generateDailyReport({ day, sessions, plans, mistakes, settings });
          return { callId: request.callId, success: true, data: rep };
        }
      }

      case 'getStudyPlan': {
        const day = normalizeStudyDay(String(request.arguments.day || studyDayKey())) || studyDayKey();
        const plans = loadPlans();
        const found = mergePlansForDay(plans, day);
        return { callId: request.callId, success: true, data: found };
      }

      // --- MUTATIONS (Executed only after user approval) ---
      case 'suggestStudyPlan': {
        const day = normalizeStudyDay(String(request.arguments.day || studyDayKey())) || studyDayKey();
        const wakeTime = String(request.arguments.wake_time || '05:00');
        let parsedItems: Array<{ text: string; done?: boolean }> = [];
        try {
          parsedItems = typeof request.arguments.items === 'string'
            ? JSON.parse(request.arguments.items)
            : request.arguments.items;
        } catch {
          parsedItems = [{ text: String(request.arguments.items), done: false }];
        }

        const planItems = (Array.isArray(parsedItems) ? parsedItems : []).map((it) => ({
          text: String(it.text || it),
          done: !!it.done,
          status: it.done ? ('full' as const) : ('unread' as const),
        }));

        const existingPlans = loadPlans();
        const prevIdx = existingPlans.findIndex((p) => !p.deleted_at && normalizeStudyDay(p.day) === day);
        const previousSnapshot = prevIdx !== -1 ? existingPlans[prevIdx] : null;
        const existing=existingPlans.filter(p=>!p.deleted_at&&normalizeStudyDay(p.day)===day).flatMap(p=>p.items);
        const seen=new Set(existing.map(i=>i.text.trim()));
        const additions=planItems.filter(i=>{
          const text=i.text.trim();
          if(!text||seen.has(text))return false;
          seen.add(text);return true;
        });
        if(!additions.length)throw new Error('کار تازه‌ای برای افزودن وجود ندارد.');

        const newPlan: DailyPlan = {
          id: previousSnapshot?.id || 'plan-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
          day,
          wake_time: previousSnapshot?.wake_time||wakeTime,
          items: [...existing,...additions],
          created_at: previousSnapshot?.created_at || Date.now(),
          updated_at: Date.now(),
          device_id: 'local_ai',
          deleted_at: null,
        };

        if (prevIdx !== -1) {
          existingPlans[prevIdx] = newPlan;
        } else {
          existingPlans.push(newPlan);
        }
        if(!savePlans(existingPlans).ok)throw new Error('ذخیرهٔ برنامه انجام نشد.');

        if (auditRecordId) {
          updateAiAuditRecord(auditRecordId, {
            status: 'applied',
            previousState: previousSnapshot,
            newState: newPlan,
          });
        }

        return {
          callId: request.callId,
          success: true,
          data: { message: `برنامه روز ${day} با موفقیت در اپلیکیشن ذخیره شد.`, plan: newPlan },
        };
      }

      case 'createLeitnerCardFromMistake': {
        const { subject, question, cause, importance = 3, chapter } = request.arguments;
        const existingMistakes = loadMistakes();

        const newCard: MistakeCard = {
          id: 'card-ai-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
          created_at: Date.now(),
          updated_at: Date.now(),
          deleted_at: null,
          device_id: 'local_ai',
          subject: String(subject),
          chapter: chapter ? String(chapter) : undefined,
          cause: String(cause),
          question: String(question),
          importance: Number(importance) || 3,
          box: 1,
          next_review: studyDayKey(),
          history: [],
        };

        existingMistakes.unshift(newCard);
        saveMistakes(existingMistakes);

        if (auditRecordId) {
          updateAiAuditRecord(auditRecordId, {
            status: 'applied',
            newState: newCard,
          });
        }

        return {
          callId: request.callId,
          success: true,
          data: { message: 'کارت لایتنر جدید با موفقیت در جعبه شماره ۱ ثبت گردید.', card: newCard },
        };
      }

      case 'updateSubjectProgress': {
        const { subject, chapter, note = '' } = request.arguments;
        const existingProgress = loadProgress();

        const newEntry: ProgressEntry = {
          id: 'prog-ai-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6),
          created_at: Date.now(),
          updated_at: Date.now(),
          deleted_at: null,
          device_id: 'local_ai',
          day: studyDayKey(),
          subject: String(subject),
          chapter: String(chapter),
          note: String(note),
        };

        existingProgress.push(newEntry);
        saveProgress(existingProgress);

        if (auditRecordId) {
          updateAiAuditRecord(auditRecordId, {
            status: 'applied',
            newState: newEntry,
          });
        }

        return {
          callId: request.callId,
          success: true,
          data: { message: `پیشرفت مبحث «${chapter}» با موفقیت ذخیره شد.`, entry: newEntry },
        };
      }

      default:
        return { callId: request.callId, success: false, error: 'این ابزار در سیستم پشتیبانی نمی‌شود.' };
    }
  } catch (err: any) {
    if (auditRecordId) {
      updateAiAuditRecord(auditRecordId, { status: 'failed', error: err?.message });
    }
    return { callId: request.callId, success: false, error: err?.message || 'خطا در اجرای ابزار' };
  }
}

/**
 * Event-Driven Proactive Analysis Dispatcher
 */
export type StudyEventType =
  | 'SESSION_FINISHED'
  | 'EXAM_COMPLETED'
  | 'SUBJECT_PROGRESS_CHANGED'
  | 'STUDY_GAP_DETECTED'
  | 'LEITNER_DUE';

export interface StudyEvent {
  type: StudyEventType;
  timestamp: number;
  payload: any;
}

// Memory cache for proactive advice & responses to avoid duplicate token billing
const analysisResultCache = new Map<string, { timestamp: number; result: any }>();
const CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes

export class ProactiveEventDispatcher {
  private static isPaused = false;
  private static totalTokensTracked = 0;

  static pause(): void {
    this.isPaused = true;
  }

  static resume(): void {
    this.isPaused = false;
  }

  static isAnalysisPaused(): boolean {
    return this.isPaused;
  }

  static trackTokens(tokens: number): void {
    this.totalTokensTracked += tokens;
  }

  static getTotalTokens(): number {
    return this.totalTokensTracked;
  }

  static async handleEvent(event: StudyEvent): Promise<{ shouldAnalyze: boolean; reason?: string }> {
    if (this.isPaused) {
      return { shouldAnalyze: false, reason: 'تحلیل پس‌زمینه موقتاً توسط کاربر متوقف شده است.' };
    }

    // Cache key based on event type and day
    const cacheKey = `${event.type}_${studyDayKey()}`;
    const cached = analysisResultCache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
      return { shouldAnalyze: false, reason: 'نتیجه تحلیل اخیر در کش موجود است و نیاز به تکرار درخواست نیست.' };
    }

    // Cost-effective filter: small sessions under 5 minutes don't trigger AI
    if (event.type === 'SESSION_FINISHED' && (event.payload?.seconds || 0) < 300) {
      return { shouldAnalyze: false, reason: 'مدت پارت کمتر از ۵ دقیقه است؛ نیازی به تحلیل مدل نیست.' };
    }

    return { shouldAnalyze: true };
  }
}
