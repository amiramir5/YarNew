/**
 * YarNew Offline-First Startup Recovery & Dual-Engine Reconciliation
 * 
 * At application startup:
 * 1. Inspects LocalStorage and IndexedDB.
 * 2. If LocalStorage is empty or missing data (e.g., cleared by user/browser or device cache clear),
 *    safely recovers valid records from IndexedDB.
 * 3. Non-destructive conflict resolution:
 *    - Resolves conflicts by timestamp (newer record wins).
 *    - Never overwrites newer valid records with older ones.
 *    - Strict ID-based deduplication ensures no duplicate records exist.
 *    - Respects user/account isolation (scopes by user email; does not leak data between accounts).
 * 4. Handles partial database failures, storage quota errors, and corrupted records gracefully.
 * 5. Returns a structured ReconciliationResult so the application can log or update UI state.
 */

import {
  isIndexedDbSupported,
  idbGetAll,
  idbGetVal,
  idbSetVal,
  idbPutBulk,
  IDB_STORES,
  StoreName,
} from './indexedDb';
import {
  STORAGE_KEYS,
  getActiveUserEmail,
  getUserScopedKey,
  getStored,
  setStored,
  loadSessions,
  loadExams,
  loadMistakes,
  loadPlans,
  loadNotes,
  loadProgress,
  saveSettings,
  saveChecklist,
} from './storage';
import {
  Session,
  Exam,
  MistakeCard,
  DailyPlan,
  QuickNote,
  ProgressEntry,
  AppSettings,
} from '../types';

export interface ReconciliationResult {
  recoveredFromIdb: boolean;
  status: 'clean' | 'partial' | 'error';
  sessionsCount: number;
  examsCount: number;
  mistakesCount: number;
  plansCount: number;
  notesCount: number;
  progressCount: number;
  settingsRecovered: boolean;
  errors: string[];
}

export interface IdentifiableEntity {
  id: string;
  created_at?: number;
  updated_at?: number;
  deleted_at?: number | null;
  user_email?: string;
  [key: string]: any;
}

/**
 * Reconciles an entity collection between LocalStorage and IndexedDB
 */
export async function reconcileCollection<T extends IdentifiableEntity>(
  scopedKey: string,
  storeName: StoreName,
  localItems: T[],
  activeEmail?: string
): Promise<{ merged: T[]; recoveredCount: number; hasNewerIdbData: boolean }> {
  let recoveredCount = 0;
  let hasNewerIdbData = false;

  // 1. Fetch data from IndexedDB (both the scoped array snapshot and individual entity store)
  const idbScopedArray = await idbGetVal<T[]>(scopedKey, []);
  const idbEntityItems = await idbGetAll<T>(storeName);

  // 2. Build indexed map of local items
  const map = new Map<string, T>();
  for (const item of localItems) {
    if (item && item.id) {
      map.set(item.id, item);
    }
  }

  // 3. Helper to process and merge incoming items from IDB
  const processCandidate = (candidate: T, isSharedStore: boolean) => {
    if (!candidate || !candidate.id) return;

    // Account isolation check: if candidate explicitly belongs to another user, ignore it
    if (activeEmail) {
      if (candidate.user_email && candidate.user_email !== activeEmail) {
        return;
      }
      // If candidate is in shared entity store without user_email while user is authenticated,
      // do not inject untagged legacy data into the authenticated account:
      if (isSharedStore && !candidate.user_email) {
        return;
      }
    }

    const existing = map.get(candidate.id);
    if (!existing) {
      map.set(candidate.id, candidate);
      recoveredCount++;
      hasNewerIdbData = true;
    } else {
      // Conflict resolution: pick the one with newer updated_at / created_at
      const rawExistingTs = existing.updated_at || existing.created_at || 0;
      const rawCandidateTs = candidate.updated_at || candidate.created_at || 0;

      const existingTs = Number.isFinite(rawExistingTs) && rawExistingTs > 0 ? rawExistingTs : 0;
      const candidateTs = Number.isFinite(rawCandidateTs) && rawCandidateTs > 0 ? rawCandidateTs : 0;

      // Missing or invalid timestamps on candidate can never overwrite a valid existing record
      if (candidateTs > existingTs) {
        map.set(candidate.id, candidate);
        hasNewerIdbData = true;
      }
    }
  };

  // Process items from scoped snapshot (strictly dedicated to this scopedKey)
  if (Array.isArray(idbScopedArray)) {
    for (const item of idbScopedArray) {
      processCandidate(item, false);
    }
  }

  // Process items from entity object store (shared store across users)
  if (Array.isArray(idbEntityItems)) {
    for (const item of idbEntityItems) {
      processCandidate(item, true);
    }
  }

  const merged = Array.from(map.values());

  return { merged, recoveredCount, hasNewerIdbData };
}

/**
 * Main startup recovery and reconciliation orchestrator
 */
export async function reconcileStartupData(customEmail?: string): Promise<ReconciliationResult> {
  const result: ReconciliationResult = {
    recoveredFromIdb: false,
    status: 'clean',
    sessionsCount: 0,
    examsCount: 0,
    mistakesCount: 0,
    plansCount: 0,
    notesCount: 0,
    progressCount: 0,
    settingsRecovered: false,
    errors: [],
  };

  if (!isIndexedDbSupported()) {
    return result;
  }

  try {
    // 0. Active User / Profile recovery if LocalStorage was wiped
    let email = customEmail !== undefined ? customEmail.trim().toLowerCase() : getActiveUserEmail();
    if (!email) {
      const lastActiveEmail = await idbGetVal<string>('last_active_email', '');
      if (lastActiveEmail) {
        email = lastActiveEmail;
        const lastAuthUser = await idbGetVal<any>('last_auth_user', null);
        if (lastAuthUser && typeof window !== 'undefined') {
          try {
            localStorage.setItem('ky_authenticated_user_v2', JSON.stringify(lastAuthUser));
          } catch {}
        }
      }
    } else {
      // Remember active email in IDB for future disaster recovery
      await idbSetVal('last_active_email', email);
    }

    // 1. Sessions
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.SESSIONS, email);
      const local = loadSessions(email);
      const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<Session>(
        scopedKey,
        IDB_STORES.SESSIONS,
        local,
        email
      );

      result.sessionsCount = merged.length;
      if (recoveredCount > 0 || hasNewerIdbData) {
        setStored(scopedKey, merged);
        result.recoveredFromIdb = true;
      }
      await idbPutBulk(IDB_STORES.SESSIONS, merged);
      await idbSetVal(scopedKey, merged);
    } catch (err: any) {
      result.errors.push(`Sessions error: ${err.message || String(err)}`);
    }

    // 2. Exams
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.EXAMS, email);
      const local = loadExams(email);
      const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<Exam>(
        scopedKey,
        IDB_STORES.EXAMS,
        local,
        email
      );

      result.examsCount = merged.length;
      if (recoveredCount > 0 || hasNewerIdbData) {
        setStored(scopedKey, merged);
        result.recoveredFromIdb = true;
      }
      await idbPutBulk(IDB_STORES.EXAMS, merged);
      await idbSetVal(scopedKey, merged);
    } catch (err: any) {
      result.errors.push(`Exams error: ${err.message || String(err)}`);
    }

    // 3. Mistakes (Leitner)
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.MISTAKES, email);
      const local = loadMistakes(email);
      const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<MistakeCard>(
        scopedKey,
        IDB_STORES.MISTAKES,
        local,
        email
      );

      result.mistakesCount = merged.length;
      if (recoveredCount > 0 || hasNewerIdbData) {
        setStored(scopedKey, merged);
        result.recoveredFromIdb = true;
      }
      await idbPutBulk(IDB_STORES.MISTAKES, merged);
      await idbSetVal(scopedKey, merged);
    } catch (err: any) {
      result.errors.push(`Mistakes error: ${err.message || String(err)}`);
    }

    // 4. Plans
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.PLANS, email);
      const local = loadPlans(email);
      const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<DailyPlan>(
        scopedKey,
        IDB_STORES.PLANS,
        local,
        email
      );

      result.plansCount = merged.length;
      if (recoveredCount > 0 || hasNewerIdbData) {
        setStored(scopedKey, merged);
        result.recoveredFromIdb = true;
      }
      await idbPutBulk(IDB_STORES.PLANS, merged);
      await idbSetVal(scopedKey, merged);
    } catch (err: any) {
      result.errors.push(`Plans error: ${err.message || String(err)}`);
    }

    // 5. Notes
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.NOTES, email);
      const local = loadNotes(email);
      const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<QuickNote>(
        scopedKey,
        IDB_STORES.NOTES,
        local,
        email
      );

      result.notesCount = merged.length;
      if (recoveredCount > 0 || hasNewerIdbData) {
        setStored(scopedKey, merged);
        result.recoveredFromIdb = true;
      }
      await idbPutBulk(IDB_STORES.NOTES, merged);
      await idbSetVal(scopedKey, merged);
    } catch (err: any) {
      result.errors.push(`Notes error: ${err.message || String(err)}`);
    }

    // 6. Progress
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.PROGRESS, email);
      const local = loadProgress(email);
      const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<ProgressEntry>(
        scopedKey,
        IDB_STORES.PROGRESS,
        local,
        email
      );

      result.progressCount = merged.length;
      if (recoveredCount > 0 || hasNewerIdbData) {
        setStored(scopedKey, merged);
        result.recoveredFromIdb = true;
      }
      await idbPutBulk(IDB_STORES.PROGRESS, merged);
      await idbSetVal(scopedKey, merged);
    } catch (err: any) {
      result.errors.push(`Progress error: ${err.message || String(err)}`);
    }

    // 7. Settings recovery
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.SETTINGS, email);
      const localSettings = getStored<AppSettings | null>(scopedKey, null);
      if (!localSettings) {
        const idbSettings = await idbGetVal<AppSettings | null>(scopedKey, null);
        if (idbSettings) {
          saveSettings(idbSettings, email);
          result.settingsRecovered = true;
          result.recoveredFromIdb = true;
        }
      } else {
        await idbSetVal(scopedKey, localSettings);
      }
    } catch (err: any) {
      result.errors.push(`Settings error: ${err.message || String(err)}`);
    }

    // 8. Checklist recovery
    try {
      const scopedKey = getUserScopedKey(STORAGE_KEYS.CHECKLIST, email);
      const localChecklist = getStored<Record<string, boolean> | null>(scopedKey, null);
      if (!localChecklist) {
        const idbChecklist = await idbGetVal<Record<string, boolean> | null>(scopedKey, null);
        if (idbChecklist) {
          saveChecklist(idbChecklist, email);
          result.recoveredFromIdb = true;
        }
      } else {
        await idbSetVal(scopedKey, localChecklist);
      }
    } catch (err: any) {
      result.errors.push(`Checklist error: ${err.message || String(err)}`);
    }

    result.status = result.errors.length === 0 ? 'clean' : result.recoveredFromIdb ? 'partial' : 'error';
    return result;
  } catch (globalErr: any) {
    result.errors.push(`Global reconciliation error: ${globalErr.message || String(globalErr)}`);
    result.status = 'error';
    return result;
  }
}
