import {withoutCoachHistory} from './coachMemory';
import {cloudSessionNote, readSessionWindow} from './sessionWindow';
import { loadMoodRecords, mergeMoodRecords, type MoodRecord } from './mood';
import { unpackSettings, writePreferences, type CloudPreferences } from './settingsSync';
import { localTimers, type TimerChange } from './timerSync';
import {
  Session,
  Exam,
  MistakeCard,
  DailyPlan,
  QuickNote,
  ProgressEntry,
  AppSettings,
} from '../types';
import { getSupabaseClient } from './supabase';
import { isQuotaError } from './indexedDb';
import { getCoupleSettings } from './coupleSync';
import { studyDayKey } from './jalali';
import { queueItemKey, sameQueueRevision, restoreParkedItems, remainingParkedItems } from './syncQueue';
import {
  loadSessions,
  loadExams,
  loadMistakes,
  loadPlans,
  loadNotes,
  loadProgress,
  loadChecklist,
  loadChecklistUpdatedAt,
  loadSettings,
  loadSettingsUpdatedAt,
  getUserScopedKey,
  getActiveUserEmail,
  reportStorageError,
  setStored,
  sanitizeRestReasons,
} from './storage';
import { mapDatabaseToExam, mapDatabaseToMistake, mapExamToDatabase, mapMistakeToDatabase } from './schemaValidator';
import { sanitizePayload, TABLE_COLUMNS } from './payload';
import {
  BACKUP_SCHEMA_VERSION,
  computeDataChecksum,
  countBackupRecords,
  isBackupEmpty,
  type BackupRecordCounts,
} from './backupIntegrity';

export { sanitizePayload, TABLE_COLUMNS };

export type SyncStatus = 'synced' | 'syncing' | 'pending' | 'error';

export interface OutboxItem {
  id: string;
  type: 'session' | 'exam' | 'mistake' | 'plan' | 'note' | 'progress' | 'checklist' | 'settings' | 'backup';
  payload: any;
  retryCount: number;
  addedAt: number;
}

const OUTBOX_KEY = 'ky_sync_outbox_v2';

let currentSyncStatus: SyncStatus = 'synced';
const syncListeners = new Set<(status: SyncStatus) => void>();

function setSyncStatus(s: SyncStatus) {
  currentSyncStatus = s;
  syncListeners.forEach((cb) => cb(s));
}

export function getSyncStatus(): SyncStatus {
  return currentSyncStatus;
}

export function subscribeToSyncStatus(callback: (status: SyncStatus) => void): () => void {
  syncListeners.add(callback);
  callback(currentSyncStatus);
  return () => syncListeners.delete(callback);
}

const unsupportedOptionalColumns = new Set<string>();

/** Test helper: forget detected server-side missing optional columns. */
export function resetOptionalColumnCache(): void {
  unsupportedOptionalColumns.clear();
}

/** True when the account has queued or parked work that has not reached the cloud yet. */
export function hasPendingCloudWork(customEmail?: string): boolean {
  const email = customEmail || getActiveUserEmail();
  return loadOutbox(email).length > 0 || loadDeadLetter(email).length > 0;
}

/**
 * Reconcile the visible sync status after a successful push or pull. A
 * transient read error must not leave the permanent "error" pill up once the
 * next pull succeeds; parked/queued work keeps its pending/error state.
 */
export function reconcileSyncStatus(owner?: string): void {
  if (activeFlushes.has(owner || getActiveUserEmail())) return;
  if (hasPendingCloudWork(owner)) {
    if (currentSyncStatus !== 'error') setSyncStatus('pending');
  } else {
    setSyncStatus('synced');
  }
}

function markPushSucceeded(owner: string): void {
  if (getActiveUserEmail() !== owner) return;
  reconcileSyncStatus(owner);
}

/**
 * Upsert one row and transparently retry without optional columns the live
 * server does not have yet (for example sessions.book / exams.sheet while a
 * forward migration is pending). The local copy keeps the dropped field.
 * Asking for the key back also lets us notice a silent LWW no-op on the server.
 */
export async function upsertRowWithSchemaFallback(
  supabase: any,
  table: string,
  keyColumn: string,
  payload: Record<string, any>,
  optionalColumns: string[] = []
): Promise<{ error: any; omitted: string[] }> {
  const candidate = sanitizePayload(table, payload);
  const omitted: string[] = [];
  for (const col of optionalColumns) {
    if (unsupportedOptionalColumns.has(`${table}.${col}`) && col in candidate) {
      delete candidate[col];
      omitted.push(col);
    }
  }

  for (let attempt = 0; attempt <= optionalColumns.length; attempt++) {
    let query: any = supabase.from(table).upsert(candidate, { onConflict: keyColumn });
    if (query && typeof query.select === 'function') {
      query = query.select(keyColumn);
    }
    const { data, error } = await query;
    if (!error) {
      if (Array.isArray(data) && data.length === 0) {
        // Server-side LWW trigger dropped a stale revision; the newer cloud row
        // already wins, so this item does not need another retry.
        console.info(`[Sync] Server kept a newer ${table} row; local stale revision was superseded.`);
      }
      return { error: null, omitted };
    }

    const code = String(error.code || '');
    const message = String(error.message || '');
    const schemaError = code === '42703' || code === 'PGRST204' || /column .* does not exist/i.test(message);
    const missing = schemaError
      ? optionalColumns.find((col) => candidate[col] !== undefined && new RegExp(`\\b${col}\\b`, 'i').test(message))
      : undefined;
    if (missing) {
      unsupportedOptionalColumns.add(`${table}.${missing}`);
      delete candidate[missing];
      omitted.push(missing);
      console.warn(`[Sync] Column ${table}.${missing} is not present on the server yet; syncing the row without it.`);
      continue;
    }
    return { error, omitted };
  }
  return { error: { message: 'Schema fallback exhausted' }, omitted };
}

const DEAD_LETTER_KEY = 'ky_sync_dead_letter_v2';

export function loadDeadLetter(customEmail?: string): OutboxItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = getUserScopedKey(DEAD_LETTER_KEY, customEmail);
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveDeadLetter(items: OutboxItem[], customEmail?: string) {
  if (typeof window === 'undefined') return false;
  try {
    const key = getUserScopedKey(DEAD_LETTER_KEY, customEmail);
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch { return false; }
}

export function loadOutbox(customEmail?: string): OutboxItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const key = getUserScopedKey(OUTBOX_KEY, customEmail);
    // Unscoped entries belong to the guest. Keep them available there; an
    // arbitrary signed-in account must never upload them under its own UID.
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveOutbox(items: OutboxItem[], customEmail?: string) {
  if (typeof window === 'undefined') return false;
  try {
    const key = getUserScopedKey(OUTBOX_KEY, customEmail);
    localStorage.setItem(key, JSON.stringify(items));
    return true;
  } catch (error) {
    reportStorageError({isQueue:true,isQuota:isQuotaError(error)});
    return false;
  }
}

export function clearAccountOutbox(customEmail?: string) {
  if (typeof window === 'undefined') return;
  try {
    const key = getUserScopedKey(OUTBOX_KEY, customEmail);
    localStorage.removeItem(key);
  } catch {}
}

export function queueForSync(type: OutboxItem['type'], payload: any, customEmail?: string) {
  const outbox = loadOutbox(customEmail);
  const itemId = payload.id || `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const existingIndex = outbox.findIndex((item) => item.id === itemId && item.type === type);

  if (existingIndex >= 0) {
    outbox[existingIndex] = {
      id: itemId,
      type,
      payload,
      retryCount: outbox[existingIndex].retryCount,
      addedAt: Date.now(),
    };
  } else {
    outbox.push({
      id: itemId,
      type,
      payload,
      retryCount: 0,
      addedAt: Date.now(),
    });
  }
  setSyncStatus(saveOutbox(outbox, customEmail)?'pending':'error');
}

export async function getAuthUserId(expectedEmail?: string): Promise<string | null> {
  const email = getActiveUserEmail();
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return null;
    const { data, error } = await supabase.auth.getSession();
    if (error || !data?.session?.user || getActiveUserEmail() !== email) return null;
    if (expectedEmail !== undefined && (!expectedEmail || data.session.user.email?.trim().toLowerCase() !== expectedEmail)) return null;
    return data.session.user.id || null;
  } catch {
    return null;
  }
}

/**
 * Upload base64 image to private Supabase Storage bucket 'question-images'
 * File path scoped strictly to authenticated user UID: `${userId}/${cardId}.${ext}`
 */
export async function uploadMistakeImageToStorage(
  cardId: string,
  base64DataUrl: string,
  userId: string
): Promise<string | null> {
  const supabase = getSupabaseClient();
  if (!supabase || !base64DataUrl.startsWith('data:image/') || !userId) return null;

  try {
    const commaIndex = base64DataUrl.indexOf(',');
    if (commaIndex === -1) return null;
    const header = base64DataUrl.slice(0, commaIndex);
    const rawB64 = base64DataUrl.slice(commaIndex + 1);
    const mimeMatch = header.match(/:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';

    // Validate mime type
    const validMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!validMimes.includes(mimeType)) {
      console.warn('Unsupported image MIME type for upload:', mimeType);
      return null;
    }

    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';

    // Decode base64
    const byteCharacters = atob(rawB64);
    if (byteCharacters.length > 10 * 1024 * 1024) {
      console.warn('Image exceeds max allowed size of 10MB.');
      return null;
    }

    const byteNumbers = new Uint8Array(byteCharacters.length);
    for (let i = 0; i < byteCharacters.length; i++) {
      byteNumbers[i] = byteCharacters.charCodeAt(i);
    }

    const filePath = `${userId}/${cardId}.${ext}`;
    const { error } = await supabase.storage
      .from('question-images')
      .upload(filePath, byteNumbers, { contentType: mimeType, upsert: true });

    if (error) {
      console.warn('Storage upload error:', error.message);
      return null;
    }
    return filePath;
  } catch (err) {
    console.warn('Failed to upload mistake image to storage:', err);
    return null;
  }
}

/**
 * Resolve mistake image URL (generates signed URL for storage paths)
 */
export async function resolveMistakeImageUrl(rawImage: string | null | undefined): Promise<string | null> {
  if (!rawImage) return null;
  // If already a data URL or absolute web URL, return directly
  if (rawImage.startsWith('data:image/') || rawImage.startsWith('http://') || rawImage.startsWith('https://')) {
    return rawImage;
  }

  const supabase = getSupabaseClient();
  if (!supabase) return null;

  try {
    const { data, error } = await supabase.storage
      .from('question-images')
      .createSignedUrl(rawImage, 86400); // 24 hours
    if (error || !data?.signedUrl) return null;
    return data.signedUrl;
  } catch {
    return null;
  }
}

/**
 * Push Session to Supabase
 */
export async function pushSessionToCloud(
  session: Session,
  options?: { skipQueue?: boolean }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('session', session, owner);
    return false;
  }
  const { pairCode, myEmail } = getCoupleSettings();

  // If user is not logged in, NEVER send null user_id; preserve locally in outbox
  if (!supabase || !userId) {
    if (!options?.skipQueue) queueForSync('session', session, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    const payload = {
      id: session.id,
      user_id: userId,
      created_at: session.created_at,
      updated_at: session.updated_at || Date.now(),
      deleted_at: session.deleted_at || null,
      device_id: session.device_id || 'client',
      pair_code: pairCode || null,
      user_email: myEmail || null,
      subject: session.subject,
      book: session.book || null,
      chapter: session.chapter || null,
      goftar: session.goftar || null,
      seconds: session.seconds,
      correct: session.correct || 0,
      wrong: session.wrong || 0,
      blank: session.blank || 0,
      note: cloudSessionNote(session),
      day: session.day,
      type: session.type,
    };

    const { error } = await upsertRowWithSchemaFallback(supabase, 'sessions', 'id', payload, ['book']);

    if (error) {
      console.warn('Error pushing session:', error.message);
      if (!options?.skipQueue) queueForSync('session', session, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch (err) {
    console.warn('Network error pushing session:', err);
    if (!options?.skipQueue) queueForSync('session', session, owner);
    setSyncStatus('error');
    return false;
  }
}

/**
 * Push Exam to Supabase
 */
export async function pushExamToCloud(
  exam: Exam,
  options?: { skipQueue?: boolean }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('exam', exam, owner);
    return false;
  }
  const { pairCode, myEmail } = getCoupleSettings();

  if (!supabase || !userId) {
    if (!options?.skipQueue) queueForSync('exam', exam, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    const payload = mapExamToDatabase(exam, userId, pairCode, myEmail);

    const { error } = await upsertRowWithSchemaFallback(supabase, 'exams', 'id', payload, ['sheet']);

    if (error) {
      console.warn('Error pushing exam:', error.message);
      if (!options?.skipQueue) queueForSync('exam', exam, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch (err) {
    console.warn('Network error pushing exam:', err);
    if (!options?.skipQueue) queueForSync('exam', exam, owner);
    setSyncStatus('error');
    return false;
  }
}

/**
 * Push Mistake to Supabase with image upload
 */
export async function pushMistakeToCloud(
  card: MistakeCard,
  options?: { skipQueue?: boolean }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('mistake', card, owner);
    return false;
  }
  const { pairCode, myEmail } = getCoupleSettings();

  if (!supabase || !userId) {
    if (!options?.skipQueue) queueForSync('mistake', card, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    let finalImageData = card.image_data || null;
    if (finalImageData?.startsWith('yar-image:')) {
      if (!options?.skipQueue) queueForSync('mistake', card, owner);
      setSyncStatus('error');
      return false;
    }
    if (finalImageData && finalImageData.startsWith('data:image/')) {
      const storagePath = await uploadMistakeImageToStorage(card.id, finalImageData, userId);
      if (storagePath) {
        finalImageData = storagePath;
      }
    }

    const payload = mapMistakeToDatabase(card, userId, pairCode, myEmail, finalImageData);
    if (getActiveUserEmail() !== owner) {
      if (!options?.skipQueue) queueForSync('mistake', card, owner);
      return false;
    }

    const { error } = await upsertRowWithSchemaFallback(supabase, 'mistakes', 'id', payload);

    if (error) {
      console.warn('Error pushing mistake:', error.message);
      if (!options?.skipQueue) queueForSync('mistake', card, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch (err) {
    console.warn('Network error pushing mistake:', err);
    if (!options?.skipQueue) queueForSync('mistake', card, owner);
    setSyncStatus('error');
    return false;
  }
}

/**
 * Push Daily Plan to Supabase
 */
export async function pushPlanToCloud(
  plan: DailyPlan,
  options?: { skipQueue?: boolean }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('plan', plan, owner);
    return false;
  }
  const { pairCode, myEmail } = getCoupleSettings();

  if (!supabase || !userId) {
    if (!options?.skipQueue) queueForSync('plan', plan, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    const { error } = await upsertRowWithSchemaFallback(supabase, 'daily_plans', 'id', {
      id: plan.id,
      user_id: userId,
      created_at: plan.created_at || Date.now(),
      updated_at: plan.updated_at || Date.now(),
      deleted_at: plan.deleted_at || null,
      device_id: plan.device_id || 'client',
      user_email: myEmail || null,
      pair_code: pairCode || null,
      day: plan.day,
      wake_time: plan.wake_time || '05:00',
      items: plan.items || [],
    });

    if (error) {
      console.warn('Error pushing plan:', error.message);
      if (!options?.skipQueue) queueForSync('plan', plan, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch (err) {
    console.warn('Network error pushing plan:', err);
    if (!options?.skipQueue) queueForSync('plan', plan, owner);
    setSyncStatus('error');
    return false;
  }
}

/**
 * Push Quick Note to Supabase
 */
export async function pushNoteToCloud(
  note: QuickNote,
  options?: { skipQueue?: boolean }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('note', note, owner);
    return false;
  }
  const { pairCode, myEmail } = getCoupleSettings();

  if (!supabase || !userId) {
    if (!options?.skipQueue) queueForSync('note', note, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    const { error } = await upsertRowWithSchemaFallback(supabase, 'quick_notes', 'id', {
      id: note.id,
      user_id: userId,
      created_at: note.created_at || Date.now(),
      updated_at: note.updated_at || Date.now(),
      deleted_at: note.deleted_at || null,
      device_id: note.device_id || 'client',
      user_email: myEmail || null,
      pair_code: pairCode || null,
      day: note.day || '',
      text: note.text,
      ts: note.ts || Date.now(),
    });

    if (error) {
      console.warn('Error pushing note:', error.message);
      if (!options?.skipQueue) queueForSync('note', note, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch (err) {
    console.warn('Network error pushing note:', err);
    if (!options?.skipQueue) queueForSync('note', note, owner);
    setSyncStatus('error');
    return false;
  }
}

/**
 * Push Progress Entry to Supabase
 */
export async function pushProgressToCloud(
  entry: ProgressEntry,
  options?: { skipQueue?: boolean }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('progress', entry, owner);
    return false;
  }
  const { pairCode, myEmail } = getCoupleSettings();

  if (!supabase || !userId) {
    if (!options?.skipQueue) queueForSync('progress', entry, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    const { error } = await upsertRowWithSchemaFallback(supabase, 'progress_entries', 'id', {
      id: entry.id,
      user_id: userId,
      created_at: entry.created_at || Date.now(),
      updated_at: entry.updated_at || Date.now(),
      deleted_at: entry.deleted_at || null,
      device_id: entry.device_id || 'client',
      user_email: myEmail || null,
      pair_code: pairCode || null,
      day: entry.day,
      subject: entry.subject,
      chapter: entry.chapter,
      note: entry.note || '',
    });

    if (error) {
      console.warn('Error pushing progress:', error.message);
      if (!options?.skipQueue) queueForSync('progress', entry, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch (err) {
    console.warn('Network error pushing progress:', err);
    if (!options?.skipQueue) queueForSync('progress', entry, owner);
    setSyncStatus('error');
    return false;
  }
}

/**
 * Push User Checklist to Supabase with stable ID
 */
export async function pushChecklistToCloud(
  day: string,
  checklist: Record<string, boolean>,
  options?: { skipQueue?: boolean; updatedAt?: number }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  const { pairCode, myEmail } = getCoupleSettings();
  const updatedAt = options?.updatedAt || Date.now();
  const queuedPayload = { id: `chk-${day}-local`, day, items: checklist, updatedAt };

  if (!supabase || !userId || getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('checklist', queuedPayload, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    const stableId = `chk-${day}-${userId ?? 'local'}`;
    const { error } = await upsertRowWithSchemaFallback(supabase, 'user_checklists', 'id', {
      id: stableId,
      user_id: userId,
      created_at: updatedAt,
      updated_at: updatedAt,
      user_email: myEmail || null,
      pair_code: pairCode || null,
      day,
      items: checklist,
    });

    if (error) {
      console.warn('Error pushing checklist:', error.message);
      if (!options?.skipQueue) queueForSync('checklist', { ...queuedPayload, id: stableId }, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch {
    if (!options?.skipQueue) queueForSync('checklist', { ...queuedPayload, id: `chk-${day}-${userId ?? 'local'}` }, owner);
    setSyncStatus('error');
    return false;
  }
}

export const CLOUD_BACKUP_RETENTION = 20;

export interface CloudBackupVersionMeta {
  id: string;
  deviceId?: string | null;
  createdAt: number;
  schemaVersion?: number;
  checksum: string;
  recordCounts?: Partial<BackupRecordCounts>;
  sizeBytes?: number;
  backupType?: string;
  source: 'version' | 'legacy';
}

export interface CloudBackupVersionData {
  id: string;
  createdAt: number;
  checksum?: string;
  recordCounts?: Partial<BackupRecordCounts>;
  data: any;
  source: 'version' | 'legacy';
}

function isMissingBackupVersionsTable(error: any): boolean {
  const code = String(error?.code || '');
  const message = String(error?.message || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    /app_backup_versions/i.test(message) ||
    /schema cache/i.test(message) ||
    /does not exist/i.test(message)
  );
}

function queueBackupForSync(backup: { id?: string; data: any; deviceId?: string; takenAt?: number; backupType?: string }, owner?: string) {
  const day = new Date().toISOString().slice(0, 10);
  queueForSync('backup', { ...backup, id: backup.id || `backup-${day}` }, owner);
}

async function pushLegacyAutoBackupToCloud(
  userId: string,
  backup: { data: any; deviceId?: string; takenAt?: number }
): Promise<boolean> {
  const supabase = getSupabaseClient();
  if (!supabase) return false;
  try {
    const payload = sanitizePayload('app_backups', {
      user_id: userId,
      device_id: backup.deviceId || 'client',
      created_at: backup.takenAt || Date.now(),
      data: backup.data,
    });
    const { error } = await supabase.from('app_backups').upsert(payload, { onConflict: 'user_id' });
    if (error) {
      console.warn('Error pushing legacy auto-backup:', error.message);
      return false;
    }
    return true;
  } catch (err) {
    console.warn('Network error pushing legacy auto-backup:', err);
    return false;
  }
}

/**
 * Push a versioned automatic backup snapshot to the cloud.
 *
 * Writes to the forward-only `app_backup_versions` table (one row per version,
 * checksum + counts + schema metadata, retention pruned to the newest 20).
 * Falls back to the legacy single-row `app_backups` table while the new
 * migration has not been applied yet. Empty snapshots are never uploaded, so a
 * fresh device can never overwrite good cloud history with nothing.
 */
export async function pushAutoBackupToCloud(
  backup: { id?: string; data: any; deviceId?: string; takenAt?: number; backupType?: string },
  options?: { skipQueue?: boolean }
): Promise<boolean> {
  if (!backup?.data) return false;

  // Never let an empty dataset overwrite/append to cloud history.
  if (isBackupEmpty(backup.data)) {
    console.info('[Backup] Skipped cloud backup because the snapshot has no study records.');
    return false;
  }

  const serialized = JSON.stringify(backup.data);
  const checksum = computeDataChecksum(serialized);
  const recordCounts = countBackupRecords(backup.data);
  const sizeBytes = typeof Blob !== 'undefined' ? new Blob([serialized]).size : serialized.length;
  const takenAt = backup.takenAt || Date.now();
  const owner = getActiveUserEmail();
  const queueId = `backup-${takenAt}-${checksum}`;

  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (!supabase || !userId) {
    if (!options?.skipQueue) queueBackupForSync({ ...backup, takenAt, id: queueId }, owner);
    return false;
  }

  if(owner!==getActiveUserEmail()) {
    if (!options?.skipQueue) queueBackupForSync({ ...backup, takenAt, id: queueId }, owner);
    return false;
  }
  const versionId = `${userId}-${queueId}`;
  const confirmed=()=>{
    if(owner!==getActiveUserEmail())return false;
    setStored(getUserScopedKey('ky_last_backup',owner),Date.now());
    return true;
  };
  try {
    // Deduplicate identical snapshots (e.g. hourly re-checks on the same day).
    const { data: latest } = await supabase
      .from('app_backup_versions')
      .select('id, checksum')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest && latest.checksum === checksum) {
      return confirmed();
    }

    if (owner !== getActiveUserEmail()) return false;
    const payload = sanitizePayload('app_backup_versions', {
      id: versionId,
      user_id: userId,
      device_id: backup.deviceId || 'client',
      created_at: takenAt,
      schema_version: BACKUP_SCHEMA_VERSION,
      checksum,
      record_counts: recordCounts,
      size_bytes: sizeBytes,
      backup_type: backup.backupType || 'nightly',
      data: backup.data,
    });
    const { error } = await supabase.from('app_backup_versions').upsert(payload,{ignoreDuplicates:true});
    if(owner!==getActiveUserEmail())return false;
    if (error) {
      if (isMissingBackupVersionsTable(error)) {
        const legacyOk = await pushLegacyAutoBackupToCloud(userId, { ...backup, takenAt });
        if (!legacyOk && !options?.skipQueue) queueBackupForSync({ ...backup, id: versionId }, owner);
        return legacyOk && confirmed();
      }
      console.warn('Error pushing auto-backup version:', error.message);
      if (!options?.skipQueue) queueBackupForSync({ ...backup, id: versionId }, owner);
      return false;
    }

    // Retention is best-effort: a missing RPC (e.g. partial migration) must not
    // fail the backup that was already stored successfully.
    try {
      await supabase.rpc('prune_app_backup_versions', {
        p_user_id: userId,
        p_keep: CLOUD_BACKUP_RETENTION,
      });
    } catch {
      // ignore
    }
    console.info('[Backup] Cloud backup version synced.');
    return confirmed();
  } catch (err) {
    console.warn('Network error pushing auto-backup:', err);
    if (!options?.skipQueue) queueBackupForSync({ ...backup, id: versionId }, owner);
    return false;
  }
}

/**
 * List cloud backup versions (metadata only, no heavy `data` column).
 * Falls back to the legacy single-row table when the new table is absent.
 */
export async function listCloudBackupVersions(): Promise<CloudBackupVersionMeta[]> {
  const versions:CloudBackupVersionMeta[]=[];
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (!supabase || !userId) return [];
  try {
    const { data, error } = await supabase
      .from('app_backup_versions')
      .select('id, device_id, created_at, schema_version, checksum, record_counts, size_bytes, backup_type')
      .eq('user_id', userId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (!error && Array.isArray(data)) {
      versions.push(...data.map((row: any) => ({
        id: String(row.id),
        deviceId: row.device_id || null,
        createdAt: Number(row.created_at) || 0,
        schemaVersion: Number(row.schema_version) || undefined,
        checksum: String(row.checksum || ''),
        recordCounts: row.record_counts && typeof row.record_counts === 'object' ? row.record_counts : undefined,
        sizeBytes: Number(row.size_bytes) || undefined,
        backupType: row.backup_type || undefined,
        source: 'version' as const,
      })));
    }
    if (error && !isMissingBackupVersionsTable(error)) {
      console.warn('Error listing cloud backup versions:', error.message);
      return [];
    }
    const legacy = await supabase
      .from('app_backups')
      .select('device_id, created_at')
      .eq('user_id', userId)
      .maybeSingle();
    if (legacy.error || !legacy.data) return versions;
    return [
      ...versions,
      {
        id: 'legacy-current',
        deviceId: (legacy.data as any).device_id || null,
        createdAt: Number((legacy.data as any).created_at) || 0,
        checksum: '',
        source: 'legacy',
      },
    ];
  } catch {
    return [];
  }
}

/**
 * Fetch the full payload of one cloud backup version for restore.
 */
export async function fetchCloudBackupVersionData(versionId: string): Promise<CloudBackupVersionData | null> {
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId();
  if (!supabase || !userId || !versionId) return null;
  try {
    if (versionId === 'legacy-current') {
      const { data, error } = await supabase
        .from('app_backups')
        .select('device_id, created_at, data')
        .eq('user_id', userId)
        .maybeSingle();
      if (error || !data || !(data as any).data) return null;
      return {
        id: 'legacy-current',
        createdAt: Number((data as any).created_at) || 0,
        data: (data as any).data,
        source: 'legacy',
      };
    }
    const { data, error } = await supabase
      .from('app_backup_versions')
      .select('id, created_at, checksum, record_counts, schema_version, data')
      .eq('id', versionId)
      .eq('user_id', userId)
      .maybeSingle();
    if (error || !data || !data.data || !data.checksum || !Number.isInteger(data.schema_version) || data.schema_version<1 || data.schema_version>BACKUP_SCHEMA_VERSION) return null;
    return {
      id: String((data as any).id),
      createdAt: Number((data as any).created_at) || 0,
      checksum: (data as any).checksum ? String((data as any).checksum) : undefined,
      recordCounts: (data as any).record_counts || undefined,
      data: (data as any).data,
      source: 'version',
    };
  } catch {
    return null;
  }
}

/**
 * Push App Settings to Supabase (NEVER leaks API keys to cloud)
 */
export async function pushSettingsToCloud(
  settings: CloudPreferences,
  options?: { skipQueue?: boolean; updatedAt?: number }
): Promise<boolean> {
  const owner = getActiveUserEmail();
  const moodRecords = mergeMoodRecords(settings.moodRecords, loadMoodRecords());
  const supabase = getSupabaseClient();
  const userId = await getAuthUserId(owner);
  const { pairCode, myEmail } = getCoupleSettings();
  const updatedAt = options?.updatedAt ?? Date.now();

  // A queued offline row is still sync staging data; keep the same secret
  // boundary as the immediate cloud payload so API keys never enter the outbox.
  const sanitizedSettings: CloudPreferences = {
    ...withoutCoachHistory(settings),
    moodRecords,
    restReasons: sanitizeRestReasons(settings.restReasons),
    ai: {
      ...settings.ai,
      geminiKey: '',
      openrouterKey: '',
      groqKey: '',
      customKey: '',
    },
  };
  const queuedPayload = { id: 'user-settings', updatedAt, settings: sanitizedSettings };

  if (!supabase || !userId || getActiveUserEmail() !== owner) {
    if (!options?.skipQueue) queueForSync('settings', queuedPayload, owner);
    return false;
  }

  setSyncStatus('syncing');
  try {
    const written = await writePreferences(supabase, () => getActiveUserEmail() === owner, {
      user_id: userId,
      device_id: settings.deviceId || 'client',
      pair_code: pairCode || null,
      user_email: myEmail || null,
    }, { ...sanitizedSettings, timerChanges: localTimers() }, updatedAt);

    if (!written) {
      if (!options?.skipQueue) queueForSync('settings', queuedPayload, owner);
      setSyncStatus('error');
      return false;
    }
    markPushSucceeded(owner);
    return true;
  } catch (err) {
    console.warn('Network error pushing settings:', err);
    if (!options?.skipQueue) queueForSync('settings', queuedPayload, owner);
    setSyncStatus('error');
    return false;
  }
}

/**
 * Fetch settings from Supabase strictly for current user
 */
export async function fetchCloudSettingsWithMeta(): Promise<{
  settings: AppSettings;
  moods: MoodRecord[];
  timers: TimerChange[];
  updatedAt: number;
} | null | undefined> {
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return undefined;

    const userId = await getAuthUserId(getActiveUserEmail());
    if (!userId) return undefined;

    const { data, error } = await supabase
      .from('user_settings')
      .select('settings, updated_at')
      .eq('user_id', userId)
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('Error fetching settings:', error.message);
      setSyncStatus('error');
      return undefined;
    }
    reconcileSyncStatus();
    if (!data?.settings) return null;
    return unpackSettings(data);
  } catch (err) {
    console.warn('Network error fetching settings:', err);
    setSyncStatus('error');
    return undefined;
  }
}

export async function fetchCloudSettings(): Promise<AppSettings | null> {
  const result = await fetchCloudSettingsWithMeta();
  return result?.settings || null;
}

/**
 * Last-Write-Wins entity merger helper
 */
export function mergeWithLastWriteWins<T extends { id: string; created_at: number; updated_at?: number; deleted_at?: number | null }>(
  localList: T[],
  remoteList: T[]
): T[] {
  const map = new Map<string, T>();

  // Add all local items first
  localList.forEach((item) => {
    map.set(item.id, item);
  });

  // Merge remote items using timestamp comparison
  remoteList.forEach((remoteItem) => {
    const localItem = map.get(remoteItem.id);
    if (!localItem) {
      map.set(remoteItem.id, remoteItem);
    } else {
      const localTime = Math.max(localItem.updated_at || localItem.created_at || 0, localItem.deleted_at || 0);
      const remoteTime = Math.max(remoteItem.updated_at || remoteItem.created_at || 0, remoteItem.deleted_at || 0);
      if (remoteTime > localTime || (remoteTime === localTime && (!localItem.deleted_at || remoteItem.deleted_at))) {
        let mergedRemote: any = remoteItem;
        if ('image_data' in localItem && (localItem as any).image_data && 'image_data' in remoteItem && !(remoteItem as any).image_data) {
          mergedRemote = { ...mergedRemote, image_data: (localItem as any).image_data };
        }
        // Schema-drift fields may have been dropped from an older cloud row.
        // Keep the locally known value rather than wiping it on a timestamp tie.
        if (remoteTime === localTime && 'sheet' in localItem && (localItem as any).sheet && !('sheet' in remoteItem && (remoteItem as any).sheet)) {
          mergedRemote = { ...mergedRemote, sheet: (localItem as any).sheet };
        }
        if (remoteTime === localTime && 'book' in localItem && (localItem as any).book && !('book' in remoteItem && (remoteItem as any).book)) {
          mergedRemote = { ...mergedRemote, book: (localItem as any).book };
        }
        map.set(remoteItem.id, mergedRemote);
      }
    }
  });

  return Array.from(map.values()).sort(
    (a, b) => (b.updated_at || b.created_at) - (a.updated_at || a.created_at)
  );
}

/**
 * Records the local device owns and should push back after a pull merge:
 * rows absent from the cloud, locally newer rows (including tombstones), and
 * rows whose optional rich fields are missing from an equal-timestamp cloud row.
 */
export function selectLocalRecordsToPush<
  T extends { id: string; created_at: number; updated_at?: number; deleted_at?: number | null }
>(localList: T[], remoteList: T[]): T[] {
  const remoteById = new Map<string, T>();
  remoteList.forEach((row) => remoteById.set(row.id, row));
  const activityTime = (item: T) =>
    Math.max(item.updated_at || item.created_at || 0, item.deleted_at || 0);

  return localList.filter((localItem) => {
    const remoteItem = remoteById.get(localItem.id);
    if (!remoteItem) return true;
    const localTime = activityTime(localItem);
    const remoteTime = activityTime(remoteItem);
    if (localTime > remoteTime) return true;
    if (localTime !== remoteTime) return false;
    const localAny = localItem as any;
    const remoteAny = remoteItem as any;
    if (localAny.sheet && !remoteAny.sheet) return true;
    if (localAny.book && !remoteAny.book) return true;
    if (localAny.image_data && !remoteAny.image_data) return true;
    return false;
  });
}

const CLOUD_PAGE_SIZE = 1000;
/** Hard safety cap shared by the main pass and the catch-up pass: 200 × 1000 rows. */
const CLOUD_MAX_PAGES = 200;

export interface CloudRowCursor {
  createdAt: number;
  id: string;
}

export type CloudPageDirection = 'initial' | 'older' | 'newer-inclusive' | 'newer';

export interface CloudPageRequest {
  direction: CloudPageDirection;
  cursor: CloudRowCursor | null;
  limit: number;
}

export function cloudRowCursor(row: any): CloudRowCursor | null {
  if (!row || row.id === undefined || row.id === null) return null;
  const createdAt = Number(row.created_at);
  if (!Number.isFinite(createdAt)) return null;
  return { createdAt, id: String(row.id) };
}

/** Newest first, with `id` as a deterministic tie-breaker. */
export function compareCloudRowsDesc(a: any, b: any): number {
  const aTime = Number(a?.created_at);
  const bTime = Number(b?.created_at);
  const at = Number.isFinite(aTime) ? aTime : 0;
  const bt = Number.isFinite(bTime) ? bTime : 0;
  if (at !== bt) return bt - at;
  const aid = String(a?.id ?? '');
  const bid = String(b?.id ?? '');
  if (aid === bid) return 0;
  return aid < bid ? 1 : -1;
}

/** Oldest first, used by the catch-up pass. */
export function compareCloudRowsAsc(a: any, b: any): number {
  return -compareCloudRowsDesc(a, b);
}

/**
 * Stable keyset pagination over `(created_at, id)`.
 *
 * Offset pagination (`range(from, to)`) shifts whenever a row is inserted while
 * a long fetch is running: the new row moves to the top, the next offset skips
 * one existing row. Keyset pagination asks for rows strictly older than the
 * last row it saw, so inserts and deletes can no longer move the window.
 *
 * After the newest → oldest pass a catch-up pass reads rows created after the
 * boundary captured on the first page. A row inserted during the main pass is
 * therefore returned in the same sync. Rows inserted while the catch-up pass is
 * running are either returned by the ascending cursor or, at worst, on the next
 * sync, which always starts again from the newest row. Rows are deduplicated by
 * id, so overlapping boundary rows are harmless.
 */
export async function paginateCloudRows(
  fetchPage: (request: CloudPageRequest) => Promise<{ rows: any[]; error: string | null }>,
  options: { pageSize?: number; maxPages?: number } = {}
): Promise<{ rows: any[]; error: string | null }> {
  const pageSize = options.pageSize ?? CLOUD_PAGE_SIZE;
  const maxPages = options.maxPages ?? CLOUD_MAX_PAGES;
  const byId = new Map<string, any>();
  const remember = (row: any) => {
    const key = row?.id !== undefined && row?.id !== null ? String(row.id) : `row-${byId.size}`;
    byId.set(key, row);
  };

  let pages = 0;
  let reachedEnd = false;
  let boundary: CloudRowCursor | null = null;
  let cursor: CloudRowCursor | null = null;

  while (pages < maxPages) {
    const { rows, error } = await fetchPage({
      direction: cursor ? 'older' : 'initial',
      cursor,
      limit: pageSize,
    });
    pages++;
    if (error) return { rows: Array.from(byId.values()), error };

    const page = Array.isArray(rows) ? rows.slice().sort(compareCloudRowsDesc) : [];
    if (!boundary && page.length) boundary = cloudRowCursor(page[0]);
    page.forEach(remember);

    if (page.length < pageSize) {
      reachedEnd = true;
      break;
    }
    const lastCursor = cloudRowCursor(page[page.length - 1]);
    if (!lastCursor) {
      reachedEnd = true;
      break;
    }
    cursor = lastCursor;
  }

  if (!reachedEnd) {
    return {
      rows: Array.from(byId.values()),
      error: 'تعداد صفحات دریافت‌شده از حد ایمن بیشتر شد.',
    };
  }

  // Catch-up: rows created after the snapshot boundary while the main pass ran.
  let newerCursor = boundary;
  let inclusiveBoundary = true;
  while (newerCursor && pages < maxPages) {
    const { rows, error } = await fetchPage({
      direction: inclusiveBoundary ? 'newer-inclusive' : 'newer',
      cursor: newerCursor,
      limit: pageSize,
    });
    pages++;
    inclusiveBoundary = false;
    if (error) return { rows: Array.from(byId.values()), error };

    const page = Array.isArray(rows) ? rows.slice().sort(compareCloudRowsAsc) : [];
    page.forEach(remember);
    if (page.length < pageSize) break;
    const lastCursor = cloudRowCursor(page[page.length - 1]);
    if (!lastCursor) break;
    newerCursor = lastCursor;
  }

  return { rows: Array.from(byId.values()), error: null };
}

/** Quote a text value inside a PostgREST `or()` expression. */
function escapePostgrestValue(value: string): string {
  return `"${value.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/**
 * Fetches every page of a Supabase selection with keyset pagination.
 * Each call rebuilds the query so filters are never applied twice.
 */
async function fetchAllCloudRows(
  buildQuery: () => any
): Promise<{ rows: any[]; error: string | null }> {
  return paginateCloudRows(async ({ direction, cursor, limit }) => {
    let query = buildQuery();

    if (direction === 'older' && cursor) {
      query = query
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .or(
          `created_at.lt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.lt.${escapePostgrestValue(cursor.id)})`
        );
    } else if (direction === 'newer-inclusive' && cursor) {
      query = query
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .gte('created_at', cursor.createdAt);
    } else if (direction === 'newer' && cursor) {
      query = query
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .or(
          `created_at.gt.${cursor.createdAt},and(created_at.eq.${cursor.createdAt},id.gt.${escapePostgrestValue(cursor.id)})`
        );
    } else {
      query = query.order('created_at', { ascending: false }).order('id', { ascending: false });
    }

    const { data, error } = await query.limit(limit);
    return {
      rows: Array.isArray(data) ? data : [],
      error: error ? error.message : null,
    };
  });
}

/**
 * Pull all data from Supabase for this user with ordered pagination & LWW merge
 */
export async function fetchCloudData(customEmail?: string): Promise<{
  sessions?: Session[];
  exams?: Exam[];
  mistakes?: MistakeCard[];
  plans?: DailyPlan[];
  notes?: QuickNote[];
  progress?: ProgressEntry[];
  checklist?: Record<string, boolean>;
  checklistUpdatedAt?: number;
} | null> {
  try {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    const userId = await getAuthUserId();
    const { pairCode, myEmail } = getCoupleSettings();
    const targetEmail = (customEmail || myEmail || '').trim().toLowerCase();

    // Each builder applies the active account/pair filter, then the paginator
    // adds stable ordering and range() for every page.
    const build = (table: string) => () => {
      let query = supabase.from(table).select('*');
      if (userId) query = query.eq('user_id', userId);
      else if (targetEmail) query = query.eq('user_email', targetEmail);
      else query = query.eq('pair_code', pairCode);
      return query;
    };

    if (!userId && !targetEmail && !pairCode) {
      return null;
    }

    const [sessionsRes, examsRes, mistakesRes, plansRes, notesRes, progressRes, chkRes] =
      await Promise.all([
        fetchAllCloudRows(build('sessions')),
        fetchAllCloudRows(build('exams')),
        fetchAllCloudRows(build('mistakes')),
        fetchAllCloudRows(build('daily_plans')),
        fetchAllCloudRows(build('quick_notes')),
        fetchAllCloudRows(build('progress_entries')),
        fetchAllCloudRows(build('user_checklists')),
      ]);

    if (sessionsRes.error) console.warn('Sessions cloud fetch notice:', sessionsRes.error);
    if (examsRes.error) console.warn('Exams cloud fetch notice:', examsRes.error);
    if (mistakesRes.error) console.warn('Mistakes cloud fetch notice:', mistakesRes.error);
    if (plansRes.error) console.warn('Plans cloud fetch notice:', plansRes.error);
    if (notesRes.error) console.warn('Notes cloud fetch notice:', notesRes.error);
    if (progressRes.error) console.warn('Progress cloud fetch notice:', progressRes.error);
    if (chkRes.error) console.warn('Checklists cloud fetch notice:', chkRes.error);

    const hadFetchError =
      !!sessionsRes.error ||
      !!examsRes.error ||
      !!mistakesRes.error ||
      !!plansRes.error ||
      !!notesRes.error ||
      !!progressRes.error ||
      !!chkRes.error;
    if (hadFetchError) {
      setSyncStatus('error');
    } else {
      reconcileSyncStatus(targetEmail);
    }

    const mappedExams = examsRes.rows.map(mapDatabaseToExam);
    const mappedMistakes = mistakesRes.rows.map(mapDatabaseToMistake);

    const remoteChecklist: Record<string, boolean> = {};
    let checklistUpdatedAt = 0;
    // Merge oldest → newest so newer day rows have the final word.
    chkRes.rows
      .slice()
      .sort((a: any, b: any) => (Number(a?.updated_at) || 0) - (Number(b?.updated_at) || 0))
      .forEach((row: any) => {
        checklistUpdatedAt = Math.max(checklistUpdatedAt, Number(row?.updated_at) || 0);
        if (row.items && typeof row.items === 'object') {
          Object.assign(remoteChecklist, row.items);
        }
      });

    return {
      sessions: sessionsRes.error ? undefined : sessionsRes.rows.map(readSessionWindow),
      exams: examsRes.error ? undefined : mappedExams,
      mistakes: mistakesRes.error ? undefined : mappedMistakes,
      plans: plansRes.error ? undefined : plansRes.rows,
      notes: notesRes.error ? undefined : notesRes.rows,
      progress: progressRes.error ? undefined : progressRes.rows,
      checklist: chkRes.error ? undefined : remoteChecklist,
      checklistUpdatedAt: chkRes.error ? undefined : checklistUpdatedAt,
    };
  } catch (err) {
    console.warn('Failed to fetch cloud records:', err);
    setSyncStatus('error');
    return null;
  }
}

/**
 * Fetch partner's sessions specifically for couple comparison charts
 */
export async function fetchPartnerSessions(
  pairCode: string,
  partnerEmail?: string,
  partnerUserId?: string
): Promise<Session[]> {
  return (await readPartnerSessions(pairCode, partnerEmail, partnerUserId)) ?? [];
}

// A failed read is different from a successful day with zero study time.
export async function readPartnerSessions(
  pairCode: string, partnerEmail?: string, partnerUserId?: string
): Promise<Session[] | null> {
  try {
    const supabase = getSupabaseClient();
    if (!supabase || !pairCode) return null;

    // Before the room status RPC resolves an unfiltered query includes our own sessions.
    const self = !partnerUserId && !partnerEmail?.trim() ? await getAuthUserId() : null;
    if (!partnerUserId && !partnerEmail?.trim() && !self) return null;
    const build = () => {
      let q = supabase
        .from('sessions')
        .select('*')
        .eq('pair_code', pairCode)
        .is('deleted_at', null);
      if (partnerUserId) {
        q = q.eq('user_id', partnerUserId);
      } else if (self) {
        q = q.neq('user_id', self);
      } else if (partnerEmail) {
        q = q.eq('user_email', partnerEmail.trim().toLowerCase());
      }
      return q;
    };

    const { rows, error } = await fetchAllCloudRows(build);
    if (error) {
      console.warn('Error fetching partner sessions:', error);
      return null;
    }
    return rows.map(readSessionWindow);
  } catch {
    return null;
  }
}

/**
 * Flush offline outbox queue with atomic success tracking (never overwrites newly queued items)
 */
const activeFlushes = new Map<string, Promise<void>>();

export function flushOutboxQueue(): Promise<void> {
  const email = getActiveUserEmail();
  const active = activeFlushes.get(email);
  if (active) return active;
  const task = flushAccountOutbox(email).finally(() => {
    if (activeFlushes.get(email) === task) activeFlushes.delete(email);
  });
  activeFlushes.set(email, task);
  return task;
}

async function flushAccountOutbox(email: string): Promise<void> {
  let currentOutbox = loadOutbox();
  if (currentOutbox.length === 0 && loadDeadLetter(email).length === 0) {
    setSyncStatus('synced');
    return;
  }

  const supabase = getSupabaseClient();
  if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    setSyncStatus('pending');
    return;
  }

  const userId = await getAuthUserId();
  if (!userId || getActiveUserEmail() !== email) {
    setSyncStatus('pending');
    return;
  }

  setSyncStatus('syncing');
  // Retry parked data in memory. A full localStorage cannot fit a second copy
  // of large backups while moving them from the parked queue to the outbox.
  const parked = loadDeadLetter(email);
  currentOutbox = restoreParkedItems(loadOutbox(email),parked);
  if (currentOutbox.length === 0) {
    setSyncStatus('synced');
    return;
  }
  const succeeded = new Map<string, OutboxItem>();
  const failedIncrements = new Map<string, number>();

  for (const item of currentOutbox) {
    if (getActiveUserEmail() !== email) return;
    try {
      let success = false;
      if (item.type === 'session') {
        success = await pushSessionToCloud(item.payload, { skipQueue: true });
      } else if (item.type === 'exam') {
        success = await pushExamToCloud(item.payload, { skipQueue: true });
      } else if (item.type === 'mistake') {
        success = await pushMistakeToCloud(item.payload, { skipQueue: true });
      } else if (item.type === 'plan') {
        success = await pushPlanToCloud(item.payload, { skipQueue: true });
      } else if (item.type === 'note') {
        success = await pushNoteToCloud(item.payload, { skipQueue: true });
      } else if (item.type === 'progress') {
        success = await pushProgressToCloud(item.payload, { skipQueue: true });
      } else if (item.type === 'checklist') {
        success = await pushChecklistToCloud(item.payload.day, item.payload.items, {
          skipQueue: true,
          updatedAt: item.payload.updatedAt,
        });
      } else if (item.type === 'settings') {
        const queuedSettings = item.payload?.settings || item.payload;
        success = await pushSettingsToCloud(queuedSettings, {
          skipQueue: true,
          updatedAt: item.payload?.updatedAt,
        });
      } else if (item.type === 'backup') {
        // Backup payloads carry their own 'data' envelope; retries are cheap
        success = await pushAutoBackupToCloud(item.payload, { skipQueue: true });
      }

      if (success) {
        succeeded.set(queueItemKey(item), item);
      } else {
        failedIncrements.set(queueItemKey(item), (item.retryCount || 0) + 1);
      }
    } catch {
      failedIncrements.set(queueItemKey(item), (item.retryCount || 0) + 1);
    }
  }

  // Atomically update outbox queue from fresh storage
  if (getActiveUserEmail() !== email) return;
  const freshOutbox = loadOutbox(email);
  const deadLetters = remainingParkedItems(loadDeadLetter(email),parked,succeeded,freshOutbox);
  const newlyDead: OutboxItem[] = [];

  const updatedOutbox = freshOutbox
    .filter((item) => {
      const sent = succeeded.get(queueItemKey(item));
      return !sent || !sameQueueRevision(sent, item);
    })
    .map((item) => {
      const increment = failedIncrements.get(queueItemKey(item));
      const attempted = currentOutbox.find(old => sameQueueRevision(old, item));
      if (increment !== undefined && attempted) {
        return { ...item, retryCount: increment };
      }
      return item;
    })
    .filter((item) => {
      if (item.retryCount > 5) {
        newlyDead.push(item);
        return false;
      }
      return true;
    });

  if (newlyDead.length > 0 || parked.length > 0) {
    if (!saveDeadLetter([...deadLetters, ...newlyDead], email)) {
      setSyncStatus('error');
      return;
    }
  }
  if (newlyDead.length > 0) {
    console.warn(`[Sync] Moved ${newlyDead.length} failed item(s) to dead-letter queue for recovery.`);
  }

  const saved = !freshOutbox.length || saveOutbox(updatedOutbox, email);
  if (!saved) {
    setSyncStatus('error');
  } else if (loadDeadLetter(email).length > 0) {
    setSyncStatus('error');
  } else if (updatedOutbox.length > 0) {
    setSyncStatus('pending');
  } else {
    setSyncStatus('synced');
  }
}

/**
 * Retry dead-letter queue items once network is back (called alongside flush on reconnect).
 */
export function retryDeadLetterQueue(): void {
  const dead = loadDeadLetter();
  if (dead.length === 0) return;
  const outbox = loadOutbox();
  const merged = restoreParkedItems(outbox, dead);
  if (!saveOutbox(merged)) return;
  saveDeadLetter([]);
  setSyncStatus('pending');
}

/**
 * Migrate and synchronize all local data to cloud on first login (with proper user_id)
 */
export async function syncAllLocalDataToCloud(
  userId: string,
  options?: { force?: boolean }
): Promise<void> {
  if (!userId) return;
  const owner = getActiveUserEmail();
  if (!owner) return;

  const migrationKey = `ky_local_data_migrated_${userId}`;
  if (!options?.force && typeof window !== 'undefined' && localStorage.getItem(migrationKey) === 'true') {
    return;
  }

  try {
    let pushFailures = 0;
    const push = async (result: Promise<boolean>) => {
      if (!(await result)) pushFailures++;
      if (getActiveUserEmail() !== owner) throw new Error('Profile changed during initial sync');
    };

    const sessions = loadSessions(owner);
    for (const s of sessions) {
      await push(pushSessionToCloud(s));
    }
    const exams = loadExams(owner);
    for (const e of exams) {
      await push(pushExamToCloud(e));
    }
    const mistakes = loadMistakes(owner);
    for (const m of mistakes) {
      await push(pushMistakeToCloud(m));
    }
    const plans = loadPlans(owner);
    for (const p of plans) {
      await push(pushPlanToCloud(p));
    }
    const notes = loadNotes(owner);
    for (const n of notes) {
      await push(pushNoteToCloud(n));
    }
    const progress = loadProgress(owner);
    for (const pr of progress) {
      await push(pushProgressToCloud(pr));
    }
    const checklist = loadChecklist(owner);
    const checklistAt = loadChecklistUpdatedAt(owner);
    if (checklist && Object.keys(checklist).length > 0) {
      await push(pushChecklistToCloud(studyDayKey(), checklist, { updatedAt: checklistAt || Date.now() }));
    }
    const settings = loadSettings(owner);
    const settingsAt = loadSettingsUpdatedAt(owner);
    // A fresh device with untouched default settings must never stamp "now"
    // and overwrite the real settings already stored in the cloud.
    if (settings && (settingsAt > 0 || settings.studyPaths?.length || loadMoodRecords().length)) {
      await push(pushSettingsToCloud(settings, { updatedAt: settingsAt }));
    }

    // Only mark migration complete when every push succeeded â€” a partial success
    // flag used to strand pre-login data forever on a mid-migration network drop.
    if (pushFailures === 0 && typeof window !== 'undefined') {
      localStorage.setItem(migrationKey, 'true');
    } else if (pushFailures > 0) {
      console.warn(`[Sync] Initial data migration incomplete: ${pushFailures} item(s) failed and remain queued.`);
    }
  } catch (err) {
    console.warn('Initial data migration notice:', err);
  }
}


