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

interface ReconcileEntityOptions<T extends IdentifiableEntity> {
  scopedKey: string;
  storeName: StoreName;
  localItems: T[];
  email?: string;
  errorLabel: string;
  setCount: (count: number) => void;
}

async function reconcileEntityCollection<T extends IdentifiableEntity>(
  result: ReconciliationResult,
  options: ReconcileEntityOptions<T>
): Promise<void> {
  try {
    const { merged, recoveredCount, hasNewerIdbData } = await reconcileCollection<T>(
      options.scopedKey,
      options.storeName,
      options.localItems,
      options.email
    );

    options.setCount(merged.length);
    if (recoveredCount > 0 || hasNewerIdbData) {
      if (!setStored(options.scopedKey, merged).ok) result.errors.push(`${options.errorLabel}: local write failed`);
      result.recoveredFromIdb = true;
    }
    const bulk = await idbPutBulk(options.storeName, merged);
    const mirror = await idbSetVal(options.scopedKey, merged);
    if (!bulk.ok || !mirror.ok) result.errors.push(`${options.errorLabel}: IndexedDB write failed`);
  } catch (err: any) {
    result.errors.push(`${options.errorLabel} error: ${err.message || String(err)}`);
  }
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

    // 1-6. Entity collections. Each collection is independent, so reconcile
    // them concurrently: startup no longer waits for six serial IndexedDB
    // round-trips before the data is available.
    await Promise.all([
      reconcileEntityCollection(result, {
        scopedKey: getUserScopedKey(STORAGE_KEYS.SESSIONS, email),
        storeName: IDB_STORES.SESSIONS,
        localItems: loadSessions(email),
        email,
        errorLabel: 'Sessions',
        setCount: (count) => { result.sessionsCount = count; },
      }),
      reconcileEntityCollection(result, {
        scopedKey: getUserScopedKey(STORAGE_KEYS.EXAMS, email),
        storeName: IDB_STORES.EXAMS,
        localItems: loadExams(email),
        email,
        errorLabel: 'Exams',
        setCount: (count) => { result.examsCount = count; },
      }),
      reconcileEntityCollection(result, {
        scopedKey: getUserScopedKey(STORAGE_KEYS.MISTAKES, email),
        storeName: IDB_STORES.MISTAKES,
        localItems: loadMistakes(email),
        email,
        errorLabel: 'Mistakes',
        setCount: (count) => { result.mistakesCount = count; },
      }),
      reconcileEntityCollection(result, {
        scopedKey: getUserScopedKey(STORAGE_KEYS.PLANS, email),
        storeName: IDB_STORES.PLANS,
        localItems: loadPlans(email),
        email,
        errorLabel: 'Plans',
        setCount: (count) => { result.plansCount = count; },
      }),
      reconcileEntityCollection(result, {
        scopedKey: getUserScopedKey(STORAGE_KEYS.NOTES, email),
        storeName: IDB_STORES.NOTES,
        localItems: loadNotes(email),
        email,
        errorLabel: 'Notes',
        setCount: (count) => { result.notesCount = count; },
      }),
      reconcileEntityCollection(result, {
        scopedKey: getUserScopedKey(STORAGE_KEYS.PROGRESS, email),
        storeName: IDB_STORES.PROGRESS,
        localItems: loadProgress(email),
        email,
        errorLabel: 'Progress',
        setCount: (count) => { result.progressCount = count; },
      }),
      // 7. Settings recovery
      (async () => {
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
      })(),
      // 8. Checklist recovery
      (async () => {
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
      })(),
    ]);

    result.status = result.errors.length === 0 ? 'clean' : result.recoveredFromIdb ? 'partial' : 'error';
    return result;
  } catch (globalErr: any) {
    result.errors.push(`Global reconciliation error: ${globalErr.message || String(globalErr)}`);
    result.status = 'error';
    return result;
  }
}
