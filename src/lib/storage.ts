import {withoutCoachHistory} from './coachMemory';
import {
  AppSettings,
  DailyPlan,
  Exam,
  MistakeCard,
  ProgressEntry,
  QuickNote,
  Session,
  StudyResource,
  TimerPlanContext,
} from '../types';
import { normalizeStudyPaths } from './studyPaths';
import { DEFAULT_EXAM_DATE, DEFAULT_EXAM_TITLE } from './constants';
import { studyDayKey } from './jalali';
import { sanitizeSimulatorState, type SimulatorPersistedState } from './simulator';
import {
  idbPutBulk,
  idbSetVal,
  idbGetVal,
  idbGetAll,
  idbApplyScopedRestore,
  isIndexedDbSupported,
  IDB_STORES,
  PersistenceResult,
  PersistenceError,
  StoreName,
  isQuotaError,
} from './indexedDb';

export const STORAGE_ERROR_EVENT = 'yarnew:persistence-error';

/**
 * Notify the UI about a persistence failure without making the write path
 * throw. LocalStorage remains the primary copy; IndexedDB is a mirror and its
 * failure must be visible, but must never erase or block the primary copy.
 */
export function reportStorageError(detail: {
  key?: string;
  message?: string;
  isQuota?: boolean;
  isBackup?: boolean;
  isQueue?: boolean;
  isIndexedDb?: boolean;
}): void {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function' && typeof CustomEvent !== 'undefined') {
      window.dispatchEvent(new CustomEvent(STORAGE_ERROR_EVENT, { detail }));
    }
  } catch {
    // Error reporting must never mask the original persistence failure.
  }
}

function observeIdbWrite(
  operation: Promise<PersistenceResult>,
  key: string,
  label: string
): void {
  operation
    .then((result) => {
      if (!result.ok) {
        const message = result.error?.message || `ذخیره‌سازی IndexedDB برای ${label} ناموفق بود.`;
        console.warn(`[Storage] ${label} IDB write failed:`, result.error);
        reportStorageError({ key, message, isQuota: result.error?.isQuota, isIndexedDb: true });
      }
    })
    .catch((err) => {
      console.warn(`[Storage] ${label} IDB write failed:`, err);
      reportStorageError({ key, message: err?.message || `ذخیره‌سازی IndexedDB برای ${label} ناموفق بود.`, isIndexedDb: true });
    });
}

export const STORAGE_KEYS = {
  SESSIONS: 'ky_sessions_v2',
  EXAMS: 'ky_exams_v2',
  MISTAKES: 'ky_mistakes_v2',
  PLANS: 'ky_plans_v2',
  NOTES: 'ky_notes_v2',
  PROGRESS: 'ky_progress_v2',
  SETTINGS: 'ky_settings_v2',
  CHECKLIST: 'ky_checklist_v2',
  CHECKLIST_META: 'ky_checklist_meta_v2',
  SETTINGS_META: 'ky_settings_meta_v2',
  TIMER_STATE: 'ky_timer_state_v2',
  REST_STATE: 'ky_rest_state_v2',
  SIMULATOR_STATE: 'ky_simulator_state_v2',
  RESOURCES: 'ky_resources_v2',
} as const;

export function uid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'ky-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);
}

export const ALLOWED_GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
] as const;

export const ALLOWED_OPENROUTER_MODELS = [
  'minimax/minimax-m3.1-flash:free',
  'openrouter/free',
  'google/gemma-4-31b-it:free',
  'nvidia/nemotron-3.5-super-vl:free',
  'thinkingmachines/inkling-small:free',
  'deepseek/deepseek-chat',
  'deepseek/deepseek-r1',
  'meta-llama/llama-3.3-70b-instruct',
] as const;

export const ALLOWED_OPENROUTER_FREE_DEFAULT = 'minimax/minimax-m3.1-flash:free';

export const DEFAULT_REST_REASONS = [
  'استراحت',
  'غذا و خوراکی',
  'دستشویی و حمام',
  'متفرقه',
  'تنبلی',
] as const;

/**
 * Normalize the configurable rest reasons without ever leaving the prompt
 * empty. This runs both on local load and on cloud merges so a malformed
 * remote value cannot break the resume flow.
 */
export function sanitizeRestReasons(value: unknown): string[] {
  const source = Array.isArray(value) ? value : [];
  const cleaned: string[] = [];
  for (const raw of source) {
    if (typeof raw !== 'string') continue;
    const label = raw.replace(/\s+/g, ' ').trim().slice(0, 30).trim();
    if (!label) continue;
    if (cleaned.some((item) => item.toLocaleLowerCase() === label.toLocaleLowerCase())) continue;
    cleaned.push(label);
    if (cleaned.length >= 12) break;
  }
  return cleaned.length > 0 ? cleaned : [...DEFAULT_REST_REASONS];
}

export function getDefaultSettings(): AppSettings {
  return {
    theme: 'light',
    examDate: DEFAULT_EXAM_DATE,
    examTitle: DEFAULT_EXAM_TITLE,
    dailyGoalMinutes: 600, // 10 hours
    dailyGoalTests: 100,
    soundEnabled: true,
    vibrationEnabled: true,
    restReasons: [...DEFAULT_REST_REASONS],
    studyPaths: [],
    deviceId: uid(),
    ai: {
      provider: 'gemini',
      geminiKey: '',
      // The user reported this as the Gemini model that works with their key.
      geminiModel: 'gemini-3.5-flash-lite',
      autoRotation: true,
      proactiveEnabled: true,
      poofyMode: 'dynamic',
      poofyPosition: 'left',
    },
  };
}

// Active user scoping helper
export function getActiveUserEmail(): string {
  if (typeof window === 'undefined') return '';
  try {
    const raw = localStorage.getItem('ky_authenticated_user_v2');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed.email) return parsed.email.trim().toLowerCase();
    }
    const coupleRaw = localStorage.getItem('ky_couple_my_email_v4');
    if (coupleRaw) return coupleRaw.trim().toLowerCase();
  } catch {}
  return '';
}

export function getUserScopedKey(baseKey: string, customEmail?: string): string {
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  if (!email) return getStored(baseKey+'__adopted','') ? baseKey+'__guest' : baseKey;
  // Sanitize key — encodeURIComponent is lossless & collision-free, unlike the old regex
  // that mapped different emails (a+b@x.com vs a_b@x.com) onto the same storage key.
  const safe = encodeURIComponent(email).replace(/%/g, '_');
  const scopedKey = `${baseKey}__${safe}`;

  // One-time migration: copy data stored under the legacy sanitized key to the new one
  if (typeof window !== 'undefined' && !localStorage.getItem(scopedKey)) {
    const legacySafe = email.replace(/[^a-zA-Z0-9_@.-]/g, '_');
    const legacyKey = `${baseKey}__${legacySafe}`;
    if (legacyKey !== scopedKey) {
      const raw = localStorage.getItem(legacyKey);
      if (raw) {
        try {
          localStorage.setItem(scopedKey, raw);
        } catch {}
      }
    }
  }

  return scopedKey;
}

// Local Storage Wrappers with Safe JSON Parse
export function getStored<T>(key: string, defaultValue: T): T {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaultValue;
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`Error reading key ${key}:`, err);
    return defaultValue;
  }
}

const AUTO_BACKUP_KEY_PREFIX = 'ky_auto_backup_v1__';
// Total character budget for all local snapshots combined. Keeping this well
// below the browser quota leaves room for sessions, exams and settings.
const AUTO_BACKUP_TOTAL_BUDGET = 900_000;

interface AutoBackupEntry {
  key: string;
  size: number;
  exportedAt: number;
}

function isAutoBackupKey(key: string): boolean {
  return key.startsWith(AUTO_BACKUP_KEY_PREFIX);
}

function autoBackupEntries(): AutoBackupEntry[] {
  if (typeof window === 'undefined') return [];
  const entries: AutoBackupEntry[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key || !isAutoBackupKey(key)) continue;
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      let exportedAt = 0;
      try {
        const parsed = JSON.parse(raw);
        const parsedTime = Date.parse(String(parsed?.exported_at || ''));
        if (Number.isFinite(parsedTime)) exportedAt = parsedTime;
      } catch {}
      entries.push({ key, size: raw.length, exportedAt });
    }
  } catch {}
  return entries.sort((a, b) => a.exportedAt - b.exportedAt);
}

/**
 * Evicts the oldest snapshots until the remaining backup payloads plus the
 * incoming write fit the total backup budget. Returns the number removed.
 */
export function pruneAutoBackupStorage(incomingChars = 0, excludeKey?: string): number {
  const entries = autoBackupEntries();
  let total = entries.reduce((sum, e) => (e.key === excludeKey ? sum : sum + e.size), 0);
  if (total + incomingChars <= AUTO_BACKUP_TOTAL_BUDGET) return 0;

  let removed = 0;
  for (const entry of entries) {
    if (total + incomingChars <= AUTO_BACKUP_TOTAL_BUDGET) break;
    if (entry.key === excludeKey) continue;
    try {
      localStorage.removeItem(entry.key);
      total -= entry.size;
      removed++;
    } catch {}
  }
  return removed;
}

/** Removes pre-fix nightly snapshots that embedded full base64 photos. */
function migrateLegacyAutoBackups(): void {
  if (typeof window === 'undefined') return;
  for (const entry of autoBackupEntries()) {
    if (!entry.key.includes('__imgstrip')) {
      try {
        localStorage.removeItem(entry.key);
      } catch {}
    }
  }
}

export function setStored<T>(key: string, value: T): PersistenceResult {
  if (typeof window === 'undefined') return { ok: true };
  const json = JSON.stringify(value);

  const write = () => localStorage.setItem(key, json);

  try {
    write();
    return { ok: true };
  } catch (err: any) {
    const quota = isQuotaError(err);

    // A full quota must never cost the student study data. Backups are
    // disposable; evict the oldest snapshots one by one and retry the primary
    // write after each eviction until it fits (or no snapshots remain).
    if (quota && !isAutoBackupKey(key)) {
      for (const entry of autoBackupEntries()) {
        try {
          localStorage.removeItem(entry.key);
        } catch {}
        try {
          write();
          return { ok: true };
        } catch {}
      }
    }

    const pErr = new PersistenceError(err?.message || `Error writing key ${key}`, {
      isQuota: quota,
      key,
      cause: err,
    });
    if (quota) {
      console.error(`[Storage] Quota exceeded writing key ${key}. Data was NOT saved.`);
    } else {
      console.warn(`Error writing key ${key}:`, err);
    }
    // Surface the failure to the UI. Callers may be far away from a component
    // and silently ignoring a failed write is how a user comes to believe data
    // was saved when it was not.
    reportStorageError({ key, isQuota: quota, isBackup: isAutoBackupKey(key), message: pErr.message });
    return { ok: false, error: pErr };
  }
}

// Specific Getters & Setters with User Scoping and Pre-Login Migration
// Keep the original guest key intact, but never import it into another profile.
function adoptGuestRows<T>(base:string, scoped:string): T[] {
  if(typeof window==='undefined' || base===scoped || localStorage.getItem(scoped)!=null) return [];
  const owner=base+'__adopted';
  const claimed=getStored(owner,'');
  if(claimed && claimed!==scoped) return [];
  const rows=getStored<T[]>(base,[]);
  if(!Array.isArray(rows)||!rows.length) return [];
  if(!claimed && !setStored(owner,scoped).ok) return [];
  return setStored(scoped,rows).ok ? rows : [];
}

export function loadSessions(customEmail?: string): Session[] {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.SESSIONS, customEmail);
  const data = getStored<Session[]>(scopedKey, []);
  if (data.length > 0) return data;

  return adoptGuestRows(STORAGE_KEYS.SESSIONS,scopedKey);
}
export function saveSessions(sessions: Session[], customEmail?: string): PersistenceResult {
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  const scopedKey = getUserScopedKey(STORAGE_KEYS.SESSIONS, email);
  const result = setStored(scopedKey, sessions);
  const tagged = email ? sessions.map((s) => ({ ...s, user_email: email })) : sessions;
  observeIdbWrite(idbPutBulk(IDB_STORES.SESSIONS, tagged), scopedKey, 'sessions');
  observeIdbWrite(idbSetVal(scopedKey, sessions), scopedKey, 'sessions key');
  return result;
}

export function loadExams(customEmail?: string): Exam[] {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.EXAMS, customEmail);
  const data = getStored<Exam[]>(scopedKey, []);
  if (data.length > 0) return data;

  return adoptGuestRows(STORAGE_KEYS.EXAMS,scopedKey);
}
export function saveExams(exams: Exam[], customEmail?: string): PersistenceResult {
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  const scopedKey = getUserScopedKey(STORAGE_KEYS.EXAMS, email);
  const result = setStored(scopedKey, exams);
  const tagged = email ? exams.map((e) => ({ ...e, user_email: email })) : exams;
  observeIdbWrite(idbPutBulk(IDB_STORES.EXAMS, tagged), scopedKey, 'exams');
  observeIdbWrite(idbSetVal(scopedKey, exams), scopedKey, 'exams key');
  return result;
}

const imageCache = new Map<string, string>();
const imagePrefix = 'yar-image:';
const stagedImages = new Map<string,{ref:string; image:string}>();

export async function stageCardImage(image:string) {
  if(image.length<=32000 || !isIndexedDbSupported()) return;
  const key=getUserScopedKey(STORAGE_KEYS.MISTAKES);
  try {
    const ref=imagePrefix+crypto.randomUUID();
    const write=await idbSetVal(key+ref,image);
    if(!write.ok || await idbGetVal<string>(key+ref,'')!==image) throw new Error('Image verification failed');
    stagedImages.set(key,{ref,image});
  } catch { reportStorageError({key,isIndexedDb:true}); }
}

// Immutable, account-scoped references survive subsequent edits and failed transfers.
export async function prepareCardImages(email = getActiveUserEmail()) {
  const key = getUserScopedKey(STORAGE_KEYS.MISTAKES, email);
  const original = localStorage.getItem(key);
  if (!original || !isIndexedDbSupported()) return;
  try {
    const cards: MistakeCard[] = JSON.parse(original);
    let changed = false;
    for (const card of cards) {
      const image = card.image_data;
      if (!image) continue;
      if (image.startsWith(imagePrefix)) {
        let value = await idbGetVal<string>(key + image, '');
        if (!value && getStored(STORAGE_KEYS.MISTAKES+'__adopted','')===key) {
          value=await idbGetVal<string>(STORAGE_KEYS.MISTAKES+image,'');
          if(value) observeIdbWrite(idbSetVal(key+image,value),key,'adopted image');
        }
        if (!value) throw new Error('Missing image');
        imageCache.set(key + image, value);
      } else if (image.startsWith('data:image/') && image.length > 32000) {
        const ref = imagePrefix + crypto.randomUUID();
        const result = await idbSetVal(key + ref, image);
        if (!result.ok || await idbGetVal(key + ref, '') !== image) throw new Error('Image verification failed');
        imageCache.set(key + ref, image);
        card.image_data = ref;
        changed = true;
      }
    }
    if (changed && localStorage.getItem(key) === original && !setStored(key, cards).ok) return;
  } catch {
    reportStorageError({key, isIndexedDb: true});
  }
}

export function loadMistakes(customEmail?: string): MistakeCard[] {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.MISTAKES, customEmail);
  const data = getStored<MistakeCard[]>(scopedKey, []);
  if (data.length > 0) return data.map(card => {
    const value = card.image_data?.startsWith(imagePrefix) && imageCache.get(scopedKey + card.image_data);
    return value ? {...card, image_data: value} : card;
  });

  return adoptGuestRows(STORAGE_KEYS.MISTAKES,scopedKey);
}
export function saveMistakes(mistakes: MistakeCard[], customEmail?: string): PersistenceResult {
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  const scopedKey = getUserScopedKey(STORAGE_KEYS.MISTAKES, email);
  const refs = new Map(getStored<MistakeCard[]>(scopedKey, []).map(card => [card.id, card.image_data]));
  const compact = mistakes.map(card => {
    const staged=stagedImages.get(scopedKey);
    if(staged && staged.image===card.image_data){
      imageCache.set(scopedKey+staged.ref,staged.image);
      return {...card,image_data:staged.ref};
    }
    const ref = refs.get(card.id);
    return ref?.startsWith(imagePrefix) && card.image_data && imageCache.get(scopedKey + ref) === card.image_data
      ? {...card, image_data: ref} : card;
  });
  const result = setStored(scopedKey, compact);
  if(!result.ok) return result;
  if(compact.some(card=>card.image_data===stagedImages.get(scopedKey)?.ref && card.image_data)) stagedImages.delete(scopedKey);
  if (result.ok && compact.some(card => card.image_data?.startsWith('data:image/') && card.image_data.length > 32000)) void prepareCardImages(email);
  const tagged = email ? mistakes.map((m) => ({ ...m, user_email: email })) : mistakes;
  observeIdbWrite(idbPutBulk(IDB_STORES.MISTAKES, tagged), scopedKey, 'mistakes');
  observeIdbWrite(idbSetVal(scopedKey, mistakes), scopedKey, 'mistakes key');
  return result;
}

export function loadPlans(customEmail?: string): DailyPlan[] {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.PLANS, customEmail);
  const data = getStored<DailyPlan[]>(scopedKey, []);
  if (data.length > 0) return data;

  return adoptGuestRows(STORAGE_KEYS.PLANS,scopedKey);
}
export function savePlans(plans: DailyPlan[], customEmail?: string): PersistenceResult {
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  const scopedKey = getUserScopedKey(STORAGE_KEYS.PLANS, email);
  const result = setStored(scopedKey, plans);
  const tagged = email ? plans.map((p) => ({ ...p, user_email: email })) : plans;
  observeIdbWrite(idbPutBulk(IDB_STORES.PLANS, tagged), scopedKey, 'plans');
  observeIdbWrite(idbSetVal(scopedKey, plans), scopedKey, 'plans key');
  return result;
}

export function loadNotes(customEmail?: string): QuickNote[] {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.NOTES, customEmail);
  const data = getStored<QuickNote[]>(scopedKey, []);
  if (data.length > 0) return data;

  return adoptGuestRows(STORAGE_KEYS.NOTES,scopedKey);
}
export function saveNotes(notes: QuickNote[], customEmail?: string): PersistenceResult {
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  const scopedKey = getUserScopedKey(STORAGE_KEYS.NOTES, email);
  const result = setStored(scopedKey, notes);
  const tagged = email ? notes.map((n) => ({ ...n, user_email: email })) : notes;
  observeIdbWrite(idbPutBulk(IDB_STORES.NOTES, tagged), scopedKey, 'notes');
  observeIdbWrite(idbSetVal(scopedKey, notes), scopedKey, 'notes key');
  return result;
}

export function loadProgress(customEmail?: string): ProgressEntry[] {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.PROGRESS, customEmail);
  const data = getStored<ProgressEntry[]>(scopedKey, []);
  if (data.length > 0) return data;

  return adoptGuestRows(STORAGE_KEYS.PROGRESS,scopedKey);
}
export function saveProgress(progress: ProgressEntry[], customEmail?: string): PersistenceResult {
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  const scopedKey = getUserScopedKey(STORAGE_KEYS.PROGRESS, email);
  const result = setStored(scopedKey, progress);
  const tagged = email ? progress.map((p) => ({ ...p, user_email: email })) : progress;
  observeIdbWrite(idbPutBulk(IDB_STORES.PROGRESS, tagged), scopedKey, 'progress');
  observeIdbWrite(idbSetVal(scopedKey, progress), scopedKey, 'progress key');
  return result;
}

// Persist only the identifier: reading defaults must not mark settings as edited.
function localDeviceId(scope:string, fallback:string) {
  const key=`${scope}:device`;
  try {
    const existing=localStorage.getItem(key);
    if(existing) return existing;
    localStorage.setItem(key,fallback);
  } catch { /* Storage unavailable: use the generated identifier for this read. */ }
  return fallback;
}

export function localStorageBytes():number|null {
  try {
    let size=0;
    for(let i=0;i<localStorage.length;i++) {
      const key=localStorage.key(i);
      if(key!==null) size+=key.length+(localStorage.getItem(key)?.length??0);
    }
    return size*2; // UTF-16 estimate; not the origin-wide quota.
  } catch {return null;}
}

export function loadSettings(customEmail?: string): AppSettings {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.SETTINGS, customEmail);
  let current = getStored<any>(scopedKey, null);
  let sourceKey = scopedKey;
  if (!current && scopedKey !== STORAGE_KEYS.SETTINGS) {
    sourceKey = STORAGE_KEYS.SETTINGS;
    current = getStored<any>(STORAGE_KEYS.SETTINGS, null);
  }
  if (current && typeof current === 'object' && 'coachConversation' in current) {
    current = withoutCoachHistory(current);
    setStored(sourceKey, current);
    observeIdbWrite(idbSetVal(sourceKey, current), sourceKey, 'coach history migration');
  }
  if (current && sourceKey !== scopedKey) {
    // Guest preferences can seed a profile, but its study history is private.
    current = {...current, studyPaths: [], coachMemory:'', ai:{...current.ai, coachPlanGoal:''}};
  }
  const defaults = getDefaultSettings();
  const deviceId=current?.deviceId || localDeviceId(scopedKey,defaults.deviceId);
  if (!current) {
    current = defaults;
  }

  const savedModel = current?.ai?.geminiModel;
  // Keep custom/new model IDs entered by the user instead of silently replacing
  // them with a possibly unsupported hard-coded model.
  const validModel = typeof savedModel === 'string' && savedModel.trim()
    ? (savedModel === 'gemini-4-hydrogen' ? defaults.ai.geminiModel : savedModel.trim())
    : defaults.ai.geminiModel;

  const savedOpenrouterModel = current?.ai?.openrouterModel;
  const validOpenrouterModel =
    typeof savedOpenrouterModel === 'string' && savedOpenrouterModel.trim()
      ? savedOpenrouterModel.trim()
      : ALLOWED_OPENROUTER_FREE_DEFAULT;

  const merged: AppSettings = {
    ...defaults,
    ...current,
    deviceId,
    restReasons: sanitizeRestReasons(current?.restReasons),
    studyPaths: normalizeStudyPaths(current?.studyPaths),
    ai: {
      provider: ['openrouter', 'groq', 'custom'].includes(current?.ai?.provider) ? current.ai.provider : 'gemini',
      groqKey: typeof current?.ai?.groqKey === 'string' ? current.ai.groqKey : '',
      groqModel: typeof current?.ai?.groqModel === 'string' ? current.ai.groqModel : '',
      customKey: typeof current?.ai?.customKey === 'string' ? current.ai.customKey : '',
      customBaseUrl: typeof current?.ai?.customBaseUrl === 'string' ? current.ai.customBaseUrl : '',
      customModel: typeof current?.ai?.customModel === 'string' ? current.ai.customModel : '',
      geminiKey: typeof current?.ai?.geminiKey === 'string' ? current.ai.geminiKey : defaults.ai.geminiKey,
      geminiModel: validModel,
      ...(current?.ai?.openrouterKey ? { openrouterKey: current.ai.openrouterKey } : {}),
      openrouterModel: validOpenrouterModel,
      autoRotation: current?.ai?.autoRotation !== false,
      proactiveEnabled: current?.ai?.proactiveEnabled !== undefined ? Boolean(current.ai.proactiveEnabled) : true,
      studyHints: current?.ai?.studyHints === true,
      poofyMode: current?.ai?.poofyMode || 'dynamic',
      poofyPosition: current?.ai?.poofyPosition || 'left',
      ...(current?.ai?.coachPlanGoal ? { coachPlanGoal: current.ai.coachPlanGoal } : {}),
    },
  };
  return merged;
}
function stampMeta(metaKey: string, customEmail?: string, updatedAt = Date.now()): PersistenceResult {
  const scopedKey = getUserScopedKey(metaKey, customEmail);
  return setStored(scopedKey, { updatedAt });
}

function readMeta(metaKey: string, customEmail?: string): number {
  const scopedKey = getUserScopedKey(metaKey, customEmail);
  const meta = getStored<{ updatedAt?: number } | null>(scopedKey, null);
  const ts = Number(meta?.updatedAt);
  return Number.isFinite(ts) ? ts : 0;
}

/** Local last-write timestamp used for LWW merges with the cloud copy. */
export function loadSettingsUpdatedAt(customEmail?: string): number {
  return readMeta(STORAGE_KEYS.SETTINGS_META, customEmail);
}

/** Local last-write timestamp used for LWW merges with the cloud copy. */
export function loadChecklistUpdatedAt(customEmail?: string): number {
  return readMeta(STORAGE_KEYS.CHECKLIST_META, customEmail);
}

export function saveSettings(settings: AppSettings, customEmail?: string, updatedAt?: number): PersistenceResult {
  settings = withoutCoachHistory(settings);
  const scopedKey = getUserScopedKey(STORAGE_KEYS.SETTINGS, customEmail);
  let result = setStored(scopedKey, settings);
  observeIdbWrite(idbSetVal(scopedKey, settings), scopedKey, 'settings');
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  if (!email) {
    const legacyResult = setStored(STORAGE_KEYS.SETTINGS, settings);
    if (result.ok && !legacyResult.ok) result = legacyResult;
    observeIdbWrite(idbSetVal(STORAGE_KEYS.SETTINGS, settings), STORAGE_KEYS.SETTINGS, 'legacy settings');
  }
  if (result.ok) return stampMeta(STORAGE_KEYS.SETTINGS_META, customEmail, updatedAt);
  return result;
}

export function loadStudyResources(customEmail?: string): StudyResource[] {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.RESOURCES, customEmail);
  return getStored<StudyResource[]>(scopedKey, []);
}

export function saveStudyResources(resources: StudyResource[], customEmail?: string): PersistenceResult {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.RESOURCES, customEmail);
  return setStored(scopedKey, resources);
}

export function loadChecklist(customEmail?: string): Record<string, boolean> {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.CHECKLIST, customEmail);
  let res = getStored<Record<string, boolean> | null>(scopedKey, null);
  if (!res && scopedKey !== STORAGE_KEYS.CHECKLIST) {
    res = getStored<Record<string, boolean> | null>(STORAGE_KEYS.CHECKLIST, null);
  }
  return res || {};
}
export function saveChecklist(checklist: Record<string, boolean>, customEmail?: string, updatedAt?: number): PersistenceResult {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.CHECKLIST, customEmail);
  let result = setStored(scopedKey, checklist);
  observeIdbWrite(idbSetVal(scopedKey, checklist), scopedKey, 'checklist');
  const email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
  if (!email) {
    const legacyResult = setStored(STORAGE_KEYS.CHECKLIST, checklist);
    if (result.ok && !legacyResult.ok) result = legacyResult;
    observeIdbWrite(idbSetVal(STORAGE_KEYS.CHECKLIST, checklist), STORAGE_KEYS.CHECKLIST, 'legacy checklist');
  }
  if (result.ok) return stampMeta(STORAGE_KEYS.CHECKLIST_META, customEmail, updatedAt);
  return result;
}

export interface StoredTimerState {
  first_started_at?: number;
  book?: string;
  chapter?: string;
  goftar?: string;
  mode?: import('./timerDisplay').TimerMode;
  minutes?: number;
  session_id?: string;
  subject: string;
  status: 'idle' | 'running' | 'paused';
  started_at: number | null;
  accumulated_ms: number;
  day: string;
  paused_at?: number | null;
  /** Planned part / study path the timer was started from. */
  planContext?: TimerPlanContext | null;
}

export function loadTimerState(customEmail?: string): StoredTimerState | null {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.TIMER_STATE, customEmail);
  const state = getStored<StoredTimerState | null>(scopedKey, null);
  if (!state || !['running', 'paused', 'idle'].includes(state.status) ||
      !Number.isFinite(state.accumulated_ms) || state.accumulated_ms < 0 ||
      (state.status === 'running' && (!Number.isFinite(state.started_at) || Number(state.started_at) <= 0))) return null;
  return state;
}
export function saveTimerState(state: StoredTimerState | null, customEmail?: string): PersistenceResult {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.TIMER_STATE, customEmail);
  const previous = state ? loadTimerState(customEmail) : null;
  return setStored(scopedKey, state ? { ...state, session_id: state.session_id || previous?.session_id || uid() } : null);
}

export interface StoredRestState {
  startedAt: number;
  day: string;
  subject?: string;
}

/** Account-scoped rest start, persisted so a reload keeps the live rest clock honest. */
export function loadRestState(customEmail?: string): StoredRestState | null {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.REST_STATE, customEmail);
  const state = getStored<StoredRestState | null>(scopedKey, null);
  if (!state || typeof state.day !== 'string' || !state.day) return null;
  const startedAt = Number(state.startedAt);
  if (!Number.isFinite(startedAt) || startedAt <= 0) return null;
  return {
    startedAt,
    day: state.day,
    subject: typeof state.subject === 'string' && state.subject ? state.subject : undefined,
  };
}

export function saveRestState(state: StoredRestState | null, customEmail?: string): PersistenceResult {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.REST_STATE, customEmail);
  if (state === null) {
    if (typeof window === 'undefined') return { ok: true };
    try {
      localStorage.removeItem(scopedKey);
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        error: new PersistenceError(err?.message || 'Error clearing rest state', {
          key: scopedKey,
          cause: err,
        }),
      };
    }
  }
  return setStored(scopedKey, state);
}

export function loadSimulatorState(customEmail?: string): SimulatorPersistedState | null {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.SIMULATOR_STATE, customEmail);
  const raw = getStored<unknown>(scopedKey, null);
  // Sanitizing here keeps corrupt/old localStorage values from crashing the view.
  return sanitizeSimulatorState(raw);
}

export function saveSimulatorState(
  state: SimulatorPersistedState | null,
  customEmail?: string
): PersistenceResult {
  const scopedKey = getUserScopedKey(STORAGE_KEYS.SIMULATOR_STATE, customEmail);
  if (state === null) {
    if (typeof window === 'undefined') return { ok: true };
    try {
      localStorage.removeItem(scopedKey);
      return { ok: true };
    } catch (err: any) {
      return {
        ok: false,
        error: new PersistenceError(err?.message || 'Error clearing simulator state', {
          key: scopedKey,
          cause: err,
        }),
      };
    }
  }
  return setStored(scopedKey, state);
}

// Full Export / Import

/**
 * Build the full backup payload. `stripImages` drops inline data-URL images
 * (the usual multi-MB offender) so snapshots fit comfortably in localStorage.
 */
export function buildBackupPayload(stripImages = false, stripHistory = false) {
  let settings = loadSettings();
  if (!settings) return null;
  // Clean all sensitive provider keys from export
  const safeSettings = {
    ...settings,
    ai: {
      ...settings.ai,
      geminiKey: '',
      openrouterKey: '',
      groqKey: '',
      customKey: '',
    },
  };

  const mistakes: MistakeCard[] = loadMistakes().map((m) => {
    const copy: any = { ...m };
    if (stripImages) copy.image_data = null;
    if (stripHistory) copy.history = [];
    return copy as MistakeCard;
  });

  if (mistakes.some(card => card.image_data?.startsWith(imagePrefix))) {
    reportStorageError({isBackup: true});
    return null;
  }
  return {
    app: 'konkoor-yar-2.0',
    version: 2,
    exported_at: new Date().toISOString(),
    data: {
      settings: safeSettings,
      sessions: loadSessions(),
      exams: loadExams(),
      mistakes,
      plans: loadPlans(),
      notes: loadNotes(),
      progress: loadProgress(),
      checklist: loadChecklist(),
      resources: loadStudyResources(),
    },
  };
}

export function exportAllDataJson(): boolean {
  const payload = buildBackupPayload();
  if (!payload) return false;

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `konkooryar-backup-${studyDayKey()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}

// Only current-profile nightly slots. Never touch study records, the outbox,
// manual snapshots, unknown formats or the most recent valid recovery point.
export function olderNightlyCopies(owner: string) {
  const slots = Array.from({length:7}, (_,i)=>getUserScopedKey(`ky_auto_backup_v1__${i}__imgstrip`,owner));
  return autoBackupEntries().filter(row=>{
    if(!slots.includes(row.key)||!row.exportedAt)return false;
    try {
      const copy=JSON.parse(localStorage.getItem(row.key)||'null');
      return copy?.app==='konkoor-yar-2.0' && copy.version===2 && Array.isArray(copy.data?.sessions);
    } catch {return false;}
  }).slice(0,-1);
}

export function removeOlderNightlyCopies(owner:string, preview:ReturnType<typeof olderNightlyCopies>) {
  if(owner!==getActiveUserEmail())return 0;
  let removed=0;
  for(const row of olderNightlyCopies(owner)) {
    if(!preview.some(old=>old.key===row.key&&old.size===row.size&&old.exportedAt===row.exportedAt))continue;
    localStorage.removeItem(row.key);
    removed++;
  }
  return removed;
}

// ---------------------------------------------------------------------------
// Automatic nightly backups (local rolling 7-day window + optional cloud copy)
// ---------------------------------------------------------------------------
const AUTO_BACKUP_META_KEY = 'ky_auto_backup_meta_v1';
const AUTO_BACKUP_SLOTS = 7;
// Per-snapshot cap. Images are always stripped from local snapshots, so this
// comfortably fits sessions/exams/plans while staying far below the quota.
const AUTO_BACKUP_BUDGET = 600_000;

export interface AutoBackupMeta {
  day: string;
  takenAt: number;
  slot: string;
  sizeBytes: number;
  strippedImages: boolean;
}

function autoBackupSlotKey(dayKey: string, stripFlag: string): string {
  // Weekly rotation: one slot per weekday — 7 snapshots cover the last week
  const weekday = new Date().getDay();
  return `ky_auto_backup_v1__${weekday}${stripFlag}`;
}

function autoBackupMeta(customEmail?: string): AutoBackupMeta | null {
  const key = getUserScopedKey(AUTO_BACKUP_META_KEY, customEmail);
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as AutoBackupMeta) : null;
  } catch {
    return null;
  }
}

function writeAutoBackupMeta(meta: AutoBackupMeta, customEmail?: string) {
  const key = getUserScopedKey(AUTO_BACKUP_META_KEY, customEmail);
  try {
    localStorage.setItem(key, JSON.stringify(meta));
  } catch {}
}

export function getAutoBackupInfo(customEmail?: string): {
  meta: AutoBackupMeta | null;
  slots: Array<{ slot: string; exists: boolean; sizeBytes: number; exportedAt: string | null }>;
} {
  if (typeof window === 'undefined') return { meta: null, slots: [] };
  migrateLegacyAutoBackups();
  const slots = [];
  for (let weekday = 0; weekday < AUTO_BACKUP_SLOTS; weekday++) {
    for (const suffix of ['__imgstrip']) {
      const slot = `${AUTO_BACKUP_KEY_PREFIX}${weekday}${suffix}`;
      const key = getUserScopedKey(slot, customEmail);
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      let exportedAt: string | null = null;
      try {
        exportedAt = String(JSON.parse(raw)?.exported_at) || null;
      } catch {}
      slots.push({ slot, exists: true, sizeBytes: raw.length, exportedAt });
    }
  }
  return { meta: autoBackupMeta(customEmail), slots };
}

/**
 * Take one snapshot per study-day (nightly). Runs the strip ladder when quota
 * pressure hits. Returns the meta on success (dedupe by meta.day), null when
 * nothing was taken.
 */
export function runNightlyAutoBackup(customEmail?: string): AutoBackupMeta | null {
  if (typeof window === 'undefined') return null;
  migrateLegacyAutoBackups();
  const dayKey = studyDayKey();
  const prev = autoBackupMeta(customEmail);
  if (prev?.day === dayKey) return null; // already backed up today

  // Never repeat the historical bug of writing a snapshot that embeds base64
  // photos: those alone can consume the whole localStorage quota.
  const attempts: Array<{ stripImages: boolean; stripHistory: boolean }> = [
    { stripImages: true, stripHistory: false },
    { stripImages: true, stripHistory: true },
  ];
  for (const attempt of attempts) {
    const payload = buildBackupPayload(attempt.stripImages, attempt.stripHistory);
    if (!payload) return null;
    const json = JSON.stringify(payload);
    if (json.length > AUTO_BACKUP_BUDGET) continue;
    const slot = autoBackupSlotKey(dayKey, '__imgstrip');
    const scopedSlot = getUserScopedKey(slot, customEmail);
    pruneAutoBackupStorage(json.length, scopedSlot);
    const result = setStored(scopedSlot, payload);
    if (!result.ok) continue;
    const meta: AutoBackupMeta = {
      day: dayKey,
      takenAt: Date.now(),
      slot: `${new Date().getDay()}__imgstrip`,
      sizeBytes: json.length,
      strippedImages: true,
    };
    writeAutoBackupMeta(meta, customEmail);
    return meta;
  }
  console.warn('[AutoBackup] Snapshot exceeds localStorage budget even after stripping.');
  return null;
}

/** Collections a YarNew backup can legitimately contain. */
export const RESTORE_SUPPORTED_COLLECTIONS = [
  'sessions',
  'exams',
  'mistakes',
  'plans',
  'notes',
  'progress',
  'checklist',
  'resources',
  'settings',
] as const;

export interface ImportDataResult {
  ok: boolean;
  /** Human-readable failures; empty when the import fully succeeded. */
  errors: string[];
  /** Collections that were actually written. */
  imported: string[];
  counts: Record<string, number>;
}

interface ImportWrite {
  label: string;
  storageKey: string;
  value: any;
  storeName?: StoreName;
  records?: any[];
}

/**
 * Restores a backup only when every collection could be persisted.
 *
 * The old implementation called the fire-and-forget `save*` helpers and always
 * returned `true`, so a full localStorage/IndexedDB quota could silently lose
 * half of the student's data. This version validates first, checks every write,
 * and rolls back the already-written keys if any step fails.
 */
export async function importAllDataJson(jsonText: string): Promise<ImportDataResult> {
  const result: ImportDataResult = { ok: false, errors: [], imported: [], counts: {} };
  if (typeof window === 'undefined') {
    result.errors.push('محیط ذخیره‌سازی مرورگر در دسترس نیست.');
    return result;
  }

  let parsed: any;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    result.errors.push('فایل پشتیبان JSON معتبری نیست.');
    return result;
  }

  const d = parsed?.data;
  if (!d || typeof d !== 'object' || Array.isArray(d)) {
    result.errors.push('فرمت فایل پشتیبان نامعتبر است (بخش data پیدا نشد).');
    return result;
  }

  const present = RESTORE_SUPPORTED_COLLECTIONS.filter(
    (key) => (d as any)[key] !== undefined && (d as any)[key] !== null
  );
  if (!present.length) {
    result.errors.push('فایل پشتیبان هیچ مجموعهٔ شناخته‌شدهٔ YarNew را ندارد.');
    return result;
  }

  const arrayKeys = ['sessions', 'exams', 'mistakes', 'plans', 'notes', 'progress', 'resources'];
  for (const key of arrayKeys) {
    if ((d as any)[key] !== undefined && !Array.isArray((d as any)[key])) {
      result.errors.push(`مجموعهٔ ${key} باید آرایه باشد.`);
    }
  }
  if (d.checklist !== undefined && (!d.checklist || typeof d.checklist !== 'object' || Array.isArray(d.checklist))) {
    result.errors.push('مجموعهٔ checklist باید شیء باشد.');
  }
  if (d.settings !== undefined && (!d.settings || typeof d.settings !== 'object' || Array.isArray(d.settings))) {
    result.errors.push('بخش settings باید شیء باشد.');
  }
  if (result.errors.length) return result;

  const email = getActiveUserEmail();
  const writes: ImportWrite[] = [];
  const pushArray = (
    label: string,
    value: any[] | undefined,
    baseKey: string,
    storeName?: StoreName
  ) => {
    if (value === undefined) return;
    const tagged = value.map((item) =>
      item && typeof item === 'object' && email
        ? { ...item, user_email: (item as any).user_email || email }
        : item
    );
    writes.push({
      label,
      storageKey: getUserScopedKey(baseKey, email || undefined),
      value: tagged,
      storeName,
      records: tagged,
    });
  };

  pushArray('sessions', d.sessions, STORAGE_KEYS.SESSIONS, IDB_STORES.SESSIONS);
  pushArray('exams', d.exams, STORAGE_KEYS.EXAMS, IDB_STORES.EXAMS);

  if (Array.isArray(d.mistakes)) {
    // Stripped snapshots contain image_data=null. Keep the local image for the
    // same card instead of silently deleting the student's photos.
    const localImages = new Map<string, string | null | undefined>();
    for (const card of loadMistakes(email || undefined)) localImages.set(card.id, card.image_data);
    const restored = d.mistakes.map((card: any) => {
      if (card && !card.image_data && localImages.get(card.id)) {
        return { ...card, image_data: localImages.get(card.id) };
      }
      return card;
    });
    pushArray('mistakes', restored, STORAGE_KEYS.MISTAKES, IDB_STORES.MISTAKES);
  }

  pushArray('plans', d.plans, STORAGE_KEYS.PLANS, IDB_STORES.PLANS);
  pushArray('notes', d.notes, STORAGE_KEYS.NOTES, IDB_STORES.NOTES);
  pushArray('progress', d.progress, STORAGE_KEYS.PROGRESS, IDB_STORES.PROGRESS);
  pushArray('resources', d.resources, STORAGE_KEYS.RESOURCES, undefined);

  if (d.checklist !== undefined) {
    writes.push({
      label: 'checklist',
      storageKey: getUserScopedKey(STORAGE_KEYS.CHECKLIST, email || undefined),
      value: d.checklist,
      storeName: IDB_STORES.KEYVAL,
    });
    if (!email) {
      writes.push({
        label: 'checklist (unscoped)',
        storageKey: STORAGE_KEYS.CHECKLIST,
        value: d.checklist,
      });
    }
  }

  if (d.settings !== undefined) {
    const cur = loadSettings(email || undefined);
    const merged = {
      ...cur,
      ...withoutCoachHistory(d.settings),
      // Preserve local API keys safely
      ai: {
        ...cur.ai,
        ...(d.settings.ai || {}),
        geminiKey: cur.ai.geminiKey,
        openrouterKey: cur.ai.openrouterKey,
        groqKey: cur.ai.groqKey,
        customKey: cur.ai.customKey,
      },
    };
    writes.push({
      label: 'settings',
      storageKey: getUserScopedKey(STORAGE_KEYS.SETTINGS, email || undefined),
      value: merged,
      storeName: IDB_STORES.KEYVAL,
    });
    if (!email) {
      writes.push({
        label: 'settings (unscoped)',
        storageKey: STORAGE_KEYS.SETTINGS,
        value: merged,
      });
    }
  }

  if (!writes.length) {
    result.errors.push('برای بازیابی، هیچ مجموعهٔ قابل نوشتنی در فایل پیدا نشد.');
    return result;
  }

  // Remember the previous localStorage values so a failed write never leaves a
  // half-restored account behind.
  const previousLocal = new Map<string, string | null>();
  for (const write of writes) {
    if (!previousLocal.has(write.storageKey)) {
      previousLocal.set(write.storageKey, localStorage.getItem(write.storageKey));
    }
  }

  const rollbackLocal = () => {
    previousLocal.forEach((value, key) => {
      try {
        if (value === null) localStorage.removeItem(key);
        else localStorage.setItem(key, value);
      } catch {
        // Best effort — the original data is also in the safety snapshot.
      }
    });
  };

  for (const write of writes) {
    const saveResult = setStored(write.storageKey, write.value);
    if (!saveResult.ok) {
      rollbackLocal();
      result.errors.push(
        `ذخیرهٔ ${write.label} ناموفق بود: ${saveResult.error?.message || 'خطای ذخیره‌سازی'}`
      );
      return result;
    }
  }

  // Mirror to IndexedDB only after localStorage succeeded, and roll both stores
  // back if a transaction is aborted. IndexedDB is a secondary mirror: when the
  // browser does not support it, the restore is still complete in localStorage.
  if (isIndexedDbSupported()) {
    try {
      const restoreWrites = writes
        .filter((write): write is ImportWrite & { storeName: StoreName } => Boolean(write.storeName))
        .map((write) =>
          write.storeName === IDB_STORES.KEYVAL
            ? { storeName: IDB_STORES.KEYVAL, key: write.storageKey, value: write.value }
            : {
                storeName: write.storeName,
                records: write.records || [],
                ownerEmail: email,
              }
        );
      const mirrorResult = await idbApplyScopedRestore(restoreWrites);
      if (!mirrorResult.ok) throw mirrorResult.error || new Error('IndexedDB restore failed');
    } catch (err: any) {
      rollbackLocal();
      result.errors.push(`ذخیره‌سازی دائمی ناموفق بود: ${err?.message || 'خطای IndexedDB'}`);
      return result;
    }
  } else {
    console.warn(
      '[Restore] IndexedDB is unavailable; restored data was written to localStorage only.'
    );
  }

  result.ok = true;
  result.imported = writes.map((w) => w.label);
  writes.forEach((w) => {
    const value = w.value;
    const count = Array.isArray(value)
      ? value.length
      : value && typeof value === 'object'
      ? Object.keys(value).length
      : 0;
    result.counts[w.label] = count;
  });
  return result;
}

/**
 * Restore one auto-backup slot through the standard importer.
 */
export async function restoreAutoBackupFromSlot(
  slot: string,
  customEmail?: string
): Promise<ImportDataResult> {
  const empty: ImportDataResult = { ok: false, errors: ['نسخهٔ پشتیبان پیدا نشد.'], imported: [], counts: {} };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(getUserScopedKey(slot, customEmail));
    if (!raw) return empty;
    return await importAllDataJson(raw);
  } catch (err: any) {
    return { ok: false, errors: [err?.message || 'خطا در بازیابی نسخهٔ خودکار.'], imported: [], counts: {} };
  }
}

// CSV Export (Excel Compatible with UTF-8 BOM & Formula Injection Defense)
function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (v: any) => {
    let s = String(v ?? '');
    // Neutralize formula injection characters (=, +, -, @, tab, cr) for spreadsheet readers
    if (/^[=+\-@\t\r]/.test(s)) {
      s = `'${s}`;
    }
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const content =
    '\uFEFF' +
    headers.map(escapeCell).join(',') +
    '\n' +
    rows.map((row) => row.map(escapeCell).join(',')).join('\n');

  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportSessionsCsv(sessions: Session[]): void {
  const headers = ['تاریخ', 'درس', 'فصل', 'نوع مطالعه', 'مدت (دقیقه)', 'درست', 'غلط', 'نزده', 'درصد', 'یادداشت'];
  const rows = sessions.map((s) => {
    const total = s.correct + s.wrong + s.blank;
    const pct = total > 0 ? (((3 * s.correct - s.wrong) / (3 * total)) * 100).toFixed(1) : '—';
    return [
      s.day,
      s.subject,
      s.chapter || '',
      s.type || '',
      Math.round(s.seconds / 60),
      s.correct,
      s.wrong,
      s.blank,
      pct,
      s.note || '',
    ];
  });
  downloadCsv(`konkoor-sessions-${studyDayKey()}.csv`, headers, rows);
}

export function exportExamsCsv(exams: Exam[]): void {
  const headers = ['تاریخ', 'درس', 'درست', 'غلط', 'نزده', 'زمان (دقیقه)', 'درصد نهایی', 'توضیحات','نمره از ۲۰','درصد درس‌ها','روش'];
  const rows = exams.map((e) => [
    e.day,
    e.subject,
    e.correct,
    e.wrong,
    e.blank,
    e.duration,
    e.assessment?.kind==='written'?'':e.percent.toFixed(2) + '٪',
    e.note || '',
    e.assessment?.kind==='written'?e.percent/5:'',
    Object.entries(e.assessment?.scores||{}).map(([subject,n])=>`${subject}: ${n}%`).join(' | '),
    e.assessment?.kind||'konkoor',
  ]);
  downloadCsv(`konkoor-exams-${studyDayKey()}.csv`, headers, rows);
}

export function exportMistakesCsv(mistakes: MistakeCard[]): void {
  const headers = ['مرحله لایتنر', 'اهمیت', 'درس', 'فصل', 'علت اشتباه', 'صورت سوال', 'منبع', 'تاریخ مرور بعدی'];
  const rows = mistakes.map((m) => [
    m.box,
    m.importance,
    m.subject,
    m.chapter || '',
    m.cause,
    m.question.replace(/\s+/g, ' '),
    m.source || '',
    m.next_review,
  ]);
  downloadCsv(`konkoor-mistakes-${studyDayKey()}.csv`, headers, rows);
}
