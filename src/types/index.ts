export type ViewId =
  | 'home'
  | 'timer'
  | 'companions'
  | 'exams'
  | 'mistakes'
  | 'sim'
  | 'plan'
  | 'stats'
  | 'monthly'
  | 'ai'
  | 'couple'
  | 'settings'
  | 'diag';

export interface SubjectInfo {
  id: string;
  name: string;
  short: string;
  color: string;
  c1: string;
  c2: string;
  category?: 'konkoor' | 'final';
  categoryLabel?: string;
  icon3d?: string;
}

export interface Session {
  /** Original wall-clock start, independent of net study seconds. */
  first_started_at?: number;
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  device_id: string;
  user_email?: string;
  subject: string;
  book?: string; // مثلا: 'زیست ۱ (دهم)' یا 'دهم'
  chapter?: string;
  goftar?: string; // گفتار درسی یا زیرمبحث موضوعی
  seconds: number;
  correct: number;
  wrong: number;
  blank: number;
  note: string;
  day: string; // YYYY-MM-DD
  type: string; // آموزش | تست آموزشی | تست سنجشی | مرور | جمع‌بندی
  /** Optional link to the planned task this session was started from. */
  planItemId?: string;
  planDay?: string;
  /** Optional independent study path and the position reached in this part. */
  pathId?: string;
  pathName?: string;
  pathPosition?: string;
  /** Whether the reached position should replace the path's saved position. */
  updatePathPosition?: boolean;
  /** Outcome of the planned part this session was started from. */
  planOutcome?: PlanTaskStatus | 'keep';
  planAchievedAmount?: number;
}

export interface Exam {
  assessment?: import('../lib/assessment').Assessment;
  sheet?: import('../lib/simulator').Sheet;
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  device_id: string;
  user_email?: string;
  subject: string;
  day: string;
  correct: number;
  wrong: number;
  blank: number;
  duration: number; // minutes
  percent: number;
  note: string;
}

export interface MistakeCard {
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  device_id: string;
  user_email?: string;
  subject: string;
  chapter?: string;
  cause: string; // مفهوم | حفظ | محاسبه | زمان | بی‌دقتی | خواندن اشتباه سؤال
  question: string;
  source?: string;
  importance: number; // 1 to 5
  image_data?: string | null;
  box: number; // 1 to 5
  next_review: string; // YYYY-MM-DD
  history?: Array<{
    ts: number;
    right: boolean;
    hard?: boolean;
    box: number;
    interval: number;
  }>;
}

/** Status of one planned study task inside a day's plan. */
export type PlanTaskStatus = 'full' | 'partial' | 'unread';

export type PlanPriority = 'essential' | 'extra';

/** A user-named, independent study resource for a subject (e.g. IQ base, class videos). */
export interface StudyPath {
  id: string;
  subject: string;
  name: string;
  /** Free-form last explicit position: test number, page, lecture minute, session, note… */
  lastPosition: string;
  lastUpdatedAt: number;
  defaultMinutes?: number;
  archivedAt?: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface PlanItem {
  reviewKeys?: string[];
  completedDay?: string;
  id?: string;
  text: string;
  done: boolean;
  /** Single source of truth for task status; older rows only have `done`. */
  status?: PlanTaskStatus;
  /** On a day marked as off, only boxes explicitly opted in stay active. */
  holidayStudy?: boolean;
  /** Optional planning metadata. All fields stay optional for quick text-only entry. */
  subject?: string;
  pathId?: string;
  targetAmount?: number;
  targetUnit?: string;
  progressAmount?: number;
  plannedMinutes?: number;
  priority?: PlanPriority;
  /** Set when a timer is started from this planned part. */
  startedAt?: number;
}

/** Snapshot of the planned part / study path that the running timer belongs to. */
export interface TimerPlanContext {
  planDay?: string;
  itemId?: string;
  text?: string;
  subject?: string;
  pathId?: string;
  pathName?: string;
  targetAmount?: number;
  targetUnit?: string;
  plannedMinutes?: number;
  priority?: PlanPriority;
}

export interface DailyPlan {
  id: string;
  day: string;
  wake_time: string; // HH:mm
  items: PlanItem[];
  created_at: number;
  updated_at: number;
  device_id: string;
  deleted_at: number | null;
}

/** A day of a plan that was extracted from a photo of a handwritten/printed planner. */
export interface ImportedPlanDay {
  day: string; // ISO YYYY-MM-DD
  wake_time: string; // HH:mm
  items: string[];
}

export interface ImportedPlan {
  title: string;
  days: ImportedPlanDay[];
  warnings?: string[];
}

export interface ProgressEntry {
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  device_id: string;
  day: string;
  subject: string;
  chapter: string;
  note: string;
}

export interface QuickNote {
  id: string;
  created_at: number;
  updated_at: number;
  deleted_at: number | null;
  device_id: string;
  day: string;
  text: string;
  ts: number;
}

export interface StudyResource {
  id: string;
  name: string;
  subject: string;
  grade?: string;
  chapter?: string;
  file_name: string;
  file_size: number;
  mime_type: string;
  extracted_text?: string;
  created_at: number;
  updated_at: number;
}

export interface ScheduleTimeBlock {
  time: string;
  subject: string;
  topic: string;
  type: 'study' | 'test' | 'review';
  color: string;
}

export interface ScheduleProposal {
  title: string;
  day: string;
  wake_time: string;
  description: string;
  blocks: ScheduleTimeBlock[];
}

export interface ProactiveAdvice {
  id: string;
  type: 'balance' | 'grade_warning' | 'study_volume' | 'leitner_due' | 'encouragement' | 'exam_prep';
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'alert' | 'success';
  suggestedAction?: {
    type: 'open_plan' | 'view_leitner' | 'start_timer' | 'create_schedule';
    label: string;
    payload?: any;
  };
  scheduleProposal?: ScheduleProposal;
  created_at: number;
}

export type AccentThemeId = 'royal-blue' | 'emerald' | 'amber' | 'crimson' | 'violet' | 'teal' | 'slate';

export type AvatarId =
  | 'scholar-boy'
  | 'scholar-girl'
  | 'smart-owl'
  | 'glasses-fox'
  | 'cozy-cat'
  | 'happy-panda'
  | 'cool-rabbit'
  | 'calm-bear';

export type SeasonPreference = 'auto' | 'spring' | 'summer' | 'autumn' | 'winter';
export type StudyCompanionCollection = 'boy' | 'girl';

export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  updatedAt?: number;
  accentTheme?: AccentThemeId;
  customAccent?: string;
  avatarId?: AvatarId;
  seasonPreference?: SeasonPreference;
  studyCompanionCollection?: StudyCompanionCollection;
  studyCompanionAchievements?: { steadyWeekEarnedOn?: string; milestones?: Record<string,string> };
  examDate: string; // YYYY-MM-DD
  examTitle: string;
  dailyGoalMinutes: number;
  dailyGoalTests: number;
  soundEnabled: boolean;
  vibrationEnabled: boolean;
  deviceId: string;
  /** Study days the student explicitly marked as a day off (ISO YYYY-MM-DD). */
  daysOff?: string[];
  /** Canonical chapter labels the student deliberately skipped for later. */
  skippedChapters?: string[];
  /** Configurable reasons shown when resuming study after a rest. */
  restReasons?: string[];
  /** Independent user-named study paths; stored here so they sync with settings. */
  studyPaths?: StudyPath[];
  coachMemory?: string;
  /** Legacy backups only. A live coach conversation stays in React state. */
  coachConversation?: Array<{ role: 'user' | 'assistant'; text: string }>;
  ai: {
    geminiKey: string;
    geminiModel: string;
    coachPlanGoal?: string;
    provider?: 'gemini' | 'openrouter' | 'groq' | 'custom';
    globalAuto?: boolean;
    groqKey?: string;
    groqModel?: string;
    customKey?: string;
    customBaseUrl?: string;
    customModel?: string;
    openrouterKey?: string;
    openrouterModel?: string;
    autoRotation?: boolean;
    proactiveEnabled?: boolean;
    studyHints?: boolean;
    poofyMode?: 'dynamic' | 'quiet' | 'hidden';
    poofyPosition?: 'left' | 'right';
  };
  partnerLinkBackup?: {
    partner_id: string;
    partner_email: string;
    saved_at: number;
  };
}

export interface QuizQuestion {
  stem: string;
  options: string[];
  correct_index: number;
  explanation: string;
  source?: string;
}

export interface TopicExplanation {
  title: string;
  intro: string;
  key_points: Array<{ heading: string; explanation: string }>;
  formulas: string[];
  pitfalls: string[];
  study_tip: string;
}

export interface SlideDeck {
  deck_title: string;
  slides: Array<{
    title: string;
    bullets: string[];
    image_prompt?: string;
  }>;
}

export interface MistakesAnalysis {
  categories: string[];
  patterns: string[];
  actions: string[];
  honest: string;
}

export interface CoupleLiveState {
  user_id: string;
  online: boolean;
  status: 'studying' | 'resting' | 'online';
  is_studying: boolean;
  subject: string | null;
  started_at: number | null;
  session_elapsed_seconds: number;
  today_seconds: number;
  study_day: string;
  updated_at: number;
}
