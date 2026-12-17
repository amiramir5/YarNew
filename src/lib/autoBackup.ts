/**
 * YarNew Multi-Layer Auto-Backup & Safe Restore Engine
 * 
 * Layer 1: Supabase Cloud App Backup (`app_backups` table)
 * Layer 2: Local IndexedDB Snapshots (persisted rolling snapshots with validation metadata)
 * Layer 3: File System Access API (silent local folder update where permitted) & JSON download fallback
 * 
 * Includes:
 * - Pre-restore safety snapshot
 * - Validation & Dry-Run verification
 * - Non-destructive restore pipeline
 */

import {
  buildBackupPayload,
  importAllDataJson,
  RESTORE_SUPPORTED_COLLECTIONS,
  loadSessions,
  loadExams,
  loadMistakes,
  loadPlans,
  loadNotes,
  loadProgress,
  loadSettings,
  saveSessions,
  saveExams,
  saveMistakes,
  savePlans,
  saveNotes,
  saveProgress,
  saveSettings,
} from './storage';
import { pushAutoBackupToCloud, syncAllLocalDataToCloud } from './cloudSync';
import { getCachedAuthUserId } from './supabase';
import { idbPut, idbGetAll, idbGet, IDB_STORES } from './indexedDb';
import { studyDayKey } from './jalali';
import {
  computeDataChecksum,
  verifyBackupChecksum,
  countBackupRecords,
  isBackupEmpty,
  BACKUP_SCHEMA_VERSION,
  type BackupRecordCounts,
} from './backupIntegrity';
import {
  listCloudBackupVersions,
  fetchCloudBackupVersionData,
  type CloudBackupVersionMeta,
} from './cloudSync';

export { computeDataChecksum, countBackupRecords, isBackupEmpty, BACKUP_SCHEMA_VERSION };
export type { BackupRecordCounts, CloudBackupVersionMeta };

/**
 * Account scope for local backups. Signed-in users are isolated by their real
 * Supabase Auth UID; guests get their own namespace. Legacy backups without an
 * owner are treated as guest data instead of being shared with every account.
 */
export const GUEST_BACKUP_OWNER = 'guest';

export function getBackupOwnerId(): string {
  return getCachedAuthUserId() || GUEST_BACKUP_OWNER;
}

function ownerOf(backup: { ownerId?: string }): string {
  return backup.ownerId || GUEST_BACKUP_OWNER;
}

export interface BackupMetadata {
  id: string;
  createdAt: number;
  day: string;
  /** Supabase Auth UID of the owner, or `guest` for signed-out users. */
  ownerId?: string;
  sizeBytes: number;
  recordCount: {
    sessions: number;
    exams: number;
    mistakes: number;
    plans: number;
    notes: number;
    progress: number;
  };
  checksum: string;
  type: 'nightly' | 'manual' | 'pre_restore_safety' | 'pre_migration';
  status: 'valid' | 'corrupt';
}

export interface StoredBackupRecord extends BackupMetadata {
  payload: any;
}

/**
 * Creates a local high-fidelity snapshot in IndexedDB
 */
export async function createLocalSnapshot(
  type: BackupMetadata['type'] = 'manual'
): Promise<BackupMetadata | null> {
  try {
    const day = studyDayKey();
    const ownerId = getBackupOwnerId();

    // Guard: Enforce at most one scheduled nightly snapshot per calendar study-day
    // per account namespace.
    if (type === 'nightly') {
      const existing = await idbGetAll<StoredBackupRecord>(IDB_STORES.BACKUPS);
      const existingToday = existing.find(
        (s) => s.type === 'nightly' && s.day === day && ownerOf(s) === ownerId
      );
      if (getBackupOwnerId() !== ownerId) return null;
      if (existingToday && existingToday.status === 'valid' &&
          computeDataChecksum(JSON.stringify(existingToday.payload)) === existingToday.checksum) {
        const { payload, ...meta } = existingToday;
        return meta;
      }
    }

    const rawPayload = buildBackupPayload(false, false);
    if (!rawPayload || !rawPayload.data) return null;

    const jsonStr = JSON.stringify(rawPayload);
    const sizeBytes = new Blob([jsonStr]).size;
    const checksum = computeDataChecksum(jsonStr);
    const now = Date.now();
    const id = `snap-${type}-${day}-${crypto.randomUUID()}`;

    const metadata: BackupMetadata = {
      id,
      createdAt: now,
      day,
      ownerId,
      sizeBytes,
      recordCount: {
        sessions: rawPayload.data.sessions?.length || 0,
        exams: rawPayload.data.exams?.length || 0,
        mistakes: rawPayload.data.mistakes?.length || 0,
        plans: rawPayload.data.plans?.length || 0,
        notes: rawPayload.data.notes?.length || 0,
        progress: rawPayload.data.progress?.length || 0,
      },
      checksum,
      type,
      status: 'valid',
    };

    const record: StoredBackupRecord = {
      ...metadata,
      payload: rawPayload,
    };

    // Save to IndexedDB with explicit error checking
    const writeRes = await idbPut(IDB_STORES.BACKUPS, record);
    if (!writeRes.ok) {
      console.error('[Backup] Failed to write local snapshot to IndexedDB:', writeRes.error);
      return null;
    }
    const stored = await idbGet<StoredBackupRecord>(IDB_STORES.BACKUPS, id);
    if (!stored || stored.checksum !== checksum || computeDataChecksum(JSON.stringify(stored.payload)) !== checksum) return null;
    return metadata;
  } catch (err) {
    console.error('[Backup] Failed to create local snapshot:', err);
    return null;
  }
}

/**
 * List all available local backup snapshots from IndexedDB
 */
export async function listLocalSnapshots(
  ownerId: string = getBackupOwnerId()
): Promise<BackupMetadata[]> {
  try {
    const all = await idbGetAll<StoredBackupRecord>(IDB_STORES.BACKUPS);
    return all
      .filter((snapshot) => ownerOf(snapshot) === ownerId)
      .map(({ payload, ...meta }) => meta)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

/**
 * Guest/legacy snapshots that a signed-in account can explicitly adopt.
 * While signed out the guest namespace is the current account, so these are
 * already listed by `listLocalSnapshots` and this returns an empty list.
 */
export async function listGuestSnapshots(): Promise<BackupMetadata[]> {
  if (getBackupOwnerId() === GUEST_BACKUP_OWNER) return [];
  try {
    const all = await idbGetAll<StoredBackupRecord>(IDB_STORES.BACKUPS);
    return all
      .filter((snapshot) => ownerOf(snapshot) === GUEST_BACKUP_OWNER)
      .map(({ payload, ...meta }) => meta)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

/**
 * Transfers one guest/legacy snapshot to the signed-in account. The caller must
 * have already asked the user for explicit confirmation. Only the selected
 * snapshot changes owner: its payload, checksum, timestamps and record counts
 * stay byte-for-byte identical, and a failed write leaves the old record as is.
 */
export async function adoptGuestBackup(
  snapshotId: string
): Promise<{ ok: boolean; message: string; snapshot?: BackupMetadata }> {
  const ownerId = getBackupOwnerId();
  if (ownerId === GUEST_BACKUP_OWNER) {
    return {
      ok: false,
      message: 'برای انتقال بکاپ مهمان، ابتدا باید وارد حساب Supabase خود شوید.',
    };
  }
  if (!snapshotId) {
    return { ok: false, message: 'شناسه بکاپ مشخص نیست.' };
  }

  const record = await idbGet<StoredBackupRecord>(IDB_STORES.BACKUPS, snapshotId);
  if (getBackupOwnerId() !== ownerId) {
    return { ok: false, message: 'حساب تغییر کرده است؛ دوباره تلاش کنید.' };
  }
  if (!record || !record.payload) {
    return { ok: false, message: 'نسخه پشتیبان مهمان با این شناسه یافت نشد.' };
  }
  if (ownerOf(record) !== GUEST_BACKUP_OWNER) {
    return {
      ok: false,
      message: 'این نسخه پشتیبان متعلق به مهمان نیست و نیازی به انتقال ندارد.',
    };
  }

  // Only ownerId changes. The whole record is written in one IndexedDB
  // transaction, so a failure can never leave a half-transferred backup.
  const writeRes = await idbPut(IDB_STORES.BACKUPS, { ...record, ownerId });
  if (!writeRes.ok) {
    return {
      ok: false,
      message:
        'انتقال بکاپ ناموفق بود و اطلاعات قبلی حفظ شد: ' +
        (writeRes.error?.message || 'خطای IndexedDB'),
    };
  }

  const stored = await idbGet<StoredBackupRecord>(IDB_STORES.BACKUPS, snapshotId);
  if (!stored || ownerOf(stored) !== ownerId) {
    return {
      ok: false,
      message: 'انتقال بکاپ قابل تأیید نبود؛ لطفاً فهرست بکاپ‌ها را بازخوانی کنید.',
    };
  }

  const { payload, ...meta } = stored;
  return {
    ok: true,
    message: 'بکاپ مهمان با موفقیت به حساب فعلی منتقل شد و محتوای آن تغییر نکرد.',
    snapshot: meta,
  };
}

/**
 * Validates a backup payload structure and integrity without writing to storage
 */
export function validateBackupPayload(rawJson: string | object): {
  valid: boolean;
  errors: string[];
  recordCount: BackupMetadata['recordCount'];
} {
  const errors: string[] = [];
  let parsed: any = null;

  try {
    parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  } catch (e: any) {
    return {
      valid: false,
      errors: ['فایل JSON نامعتبر است: ' + (e.message || '')],
      recordCount: { sessions: 0, exams: 0, mistakes: 0, plans: 0, notes: 0, progress: 0 },
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    errors.push('ساختار اصلی فایل پشتیبان نامعتبر است.');
  }

  const d = parsed?.data;
  if (!d || typeof d !== 'object') {
    errors.push('بخش data در فایل پشتیبان وجود ندارد.');
  }

  const count = {
    sessions: Array.isArray(d?.sessions) ? d.sessions.length : 0,
    exams: Array.isArray(d?.exams) ? d.exams.length : 0,
    mistakes: Array.isArray(d?.mistakes) ? d.mistakes.length : 0,
    plans: Array.isArray(d?.plans) ? d.plans.length : 0,
    notes: Array.isArray(d?.notes) ? d.notes.length : 0,
    progress: Array.isArray(d?.progress) ? d.progress.length : 0,
  };

  if (d && typeof d === 'object') {
    // Accept every collection the restore pipeline understands. A backup that
    // only contains notes, progress or study resources is still restorable.
    const present = RESTORE_SUPPORTED_COLLECTIONS.filter(
      (key) => d[key] !== undefined && d[key] !== null
    );
    if (present.length === 0) {
      errors.push('فایل پشتیبان هیچ مجموعهٔ شناخته‌شده‌ای از YarNew ندارد.');
    }

    const expectedArray: Record<string, boolean> = {
      sessions: true,
      exams: true,
      mistakes: true,
      plans: true,
      notes: true,
      progress: true,
      resources: true,
    };
    for (const key of present) {
      const value = d[key];
      if (expectedArray[key] && !Array.isArray(value)) {
        errors.push(`مجموعهٔ ${key} باید آرایه باشد.`);
      }
      if ((key === 'settings' || key === 'checklist') && (typeof value !== 'object' || Array.isArray(value))) {
        errors.push(`مجموعهٔ ${key} ساختار معتبری ندارد.`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    recordCount: count,
  };
}

/**
 * Safe Restore Engine:
 * 1. Takes an automatic pre-restore safety snapshot so the action can be undone
 * 2. Validates payload integrity
 * 3. Restores records safely
 * 4. Queues restored records to cloud sync to keep cloud and local in harmony
 */
export async function executeSafeRestore(
  rawJsonOrPayload: string | object,
  options: { createSafetySnapshot?: boolean; pushToCloud?: boolean } = {}
): Promise<{ ok: boolean; message: string; safetySnapshotId?: string }> {
  const restoreOwner = getBackupOwnerId();
  // 1. Pre-restore safety snapshot. This is a hard precondition: without a
  // verifiably persisted safety copy the restore must not touch any data.
  let safetySnapshotId: string | undefined;
  if (options.createSafetySnapshot !== false) {
    const safetySnap = await createLocalSnapshot('pre_restore_safety');
    if (!safetySnap) {
      return {
        ok: false,
        message:
          'بازیابی انجام نشد: ساخت نسخه پشتیبان ایمنی پیش از بازیابی با شکست مواجه شد. ' +
          'داده‌های فعلی شما بدون هیچ تغییری باقی ماند.',
      };
    }

    // Never trust the returned metadata alone — read the record back and verify
    // its payload checksum before allowing the destructive step.
    const persisted = await idbGet<StoredBackupRecord>(IDB_STORES.BACKUPS, safetySnap.id);
    if (
      !persisted ||
      !persisted.payload ||
      !verifyBackupChecksum(persisted.payload, safetySnap.checksum)
    ) {
      return {
        ok: false,
        message:
          'بازیابی انجام نشد: ذخیره‌سازی نسخه پشتیبان ایمنی تأیید نشد. ' +
          'داده‌های فعلی شما بدون هیچ تغییری باقی ماند.',
      };
    }
    safetySnapshotId = safetySnap.id;
  }

  // 2. Validate payload
  const validation = validateBackupPayload(rawJsonOrPayload);
  if (!validation.valid) {
    return {
      ok: false,
      message: 'اعتبارسنجی فایل پشتیبان با شکست مواجه شد: ' + validation.errors.join(' | '),
      safetySnapshotId,
    };
  }

  if (getBackupOwnerId() !== restoreOwner) {
    return { ok: false, message: 'حساب تغییر کرده است؛ بازیابی متوقف شد.', safetySnapshotId };
  }
  // 3. Apply restore
  const jsonStr = typeof rawJsonOrPayload === 'string' ? rawJsonOrPayload : JSON.stringify(rawJsonOrPayload);
  const importResult = await importAllDataJson(jsonStr);

  if (!importResult.ok) {
    return {
      ok: false,
      message:
        'خطا در اعمال داده‌های پشتیبان به حافظه برنامه. داده‌های قبلی حفظ شد.' +
        (importResult.errors.length ? ' ' + importResult.errors.join(' | ') : ''),
      safetySnapshotId,
    };
  }

  // 4. Optionally push restored dataset to Supabase — only for a real account.
  // deviceId is a device identifier, never an account identity.
  let cloudNote = '';
  if (options.pushToCloud) {
    const userId = getCachedAuthUserId();
    if (!userId) {
      cloudNote = ' همگام‌سازی ابری انجام نشد چون کاربر وارد حساب نشده است.';
    } else {
      try {
        await syncAllLocalDataToCloud(userId, { force: true });
      } catch (e) {
        console.warn('[Restore] Cloud sync notice after restore:', e);
        cloudNote = ' همگام‌سازی ابری با خطا مواجه شد و در صف تلاش مجدد قرار گرفت.';
      }
    }
  }

  return {
    ok: true,
    message:
      `بازیابی با موفقیت انجام شد (${validation.recordCount.sessions} مطالعه، ${validation.recordCount.mistakes} لایتنر، ${validation.recordCount.exams} آزمون).` +
      cloudNote,
    safetySnapshotId,
  };
}

/**
 * Restore from a saved local snapshot by ID.
 * Snapshots belong to the active account (or guest) and cannot be restored
 * from another account namespace.
 */
export async function restoreFromLocalSnapshot(snapshotId: string): Promise<{ ok: boolean; message: string }> {
  const record = await idbGet<StoredBackupRecord>(IDB_STORES.BACKUPS, snapshotId);
  if (!record || !record.payload) {
    return { ok: false, message: 'نسخه پشتیبان محلی با این شناسه یافت نشد.' };
  }
  if (ownerOf(record) !== getBackupOwnerId()) {
    return { ok: false, message: 'این نسخه پشتیبان متعلق به حساب دیگری است و قابل بازیابی نیست.' };
  }
  // Verify the stored checksum before allowing a destructive restore. A
  // corrupted snapshot must never silently replace good data.
  if (record.checksum) {
    if (!verifyBackupChecksum(record.payload, record.checksum)) {
      return {
        ok: false,
        message:
          'چک‌سام این نسخه پشتیبان با محتوای ذخیره‌شده مطابقت ندارد؛ بازیابی برای محافظت از داده‌ها متوقف شد.',
      };
    }
  }
  return executeSafeRestore(record.payload, { createSafetySnapshot: true, pushToCloud: true });
}

/**
 * Lists versioned cloud backups for the signed-in account. The heavy `data`
 * column is never fetched here; it is loaded only when the user restores.
 */
export async function listCloudBackups(): Promise<CloudBackupVersionMeta[]> {
  return listCloudBackupVersions();
}

/**
 * Restores a versioned cloud backup. The payload is validated and checksum
 * verified before `executeSafeRestore` takes a pre-restore safety snapshot.
 */
export async function restoreFromCloudBackup(
  versionId: string
): Promise<{ ok: boolean; message: string; safetySnapshotId?: string }> {
  if (!versionId) return { ok: false, message: 'شناسه نسخه پشتیبان ابری مشخص نیست.' };
  const record = await fetchCloudBackupVersionData(versionId);
  if (!record || !record.data) {
    return { ok: false, message: 'نسخه پشتیبان ابری پیدا نشد یا قابل دسترسی نیست.' };
  }
  if (record.checksum) {
    if (!verifyBackupChecksum(record.data, record.checksum)) {
      return {
        ok: false,
        message:
          'چک‌سام نسخه پشتیبان ابری با محتوای دریافتی مطابقت ندارد؛ بازیابی متوقف شد.',
      };
    }
  }
  if (isBackupEmpty(record.data)) {
    return {
      ok: false,
      message: 'این نسخه پشتیبان ابری خالی است و بازیابی آن مجاز نیست.',
    };
  }
  return executeSafeRestore(record.data, { createSafetySnapshot: true, pushToCloud: true });
}

/**
 * File System Access API layer for persistent local folder backups where supported (Chrome / Edge)
 */
let storedDirectoryHandle: any = null;

export function isFileSystemAccessSupported(): boolean {
  return typeof window !== 'undefined' && 'showDirectoryPicker' in window;
}

export async function requestBackupDirectory(): Promise<boolean> {
  if (!isFileSystemAccessSupported()) return false;
  try {
    const handle = await (window as any).showDirectoryPicker({
      id: 'yarnew-backups',
      mode: 'readwrite',
    });
    storedDirectoryHandle = handle;
    return true;
  } catch {
    return false;
  }
}

export async function writeBackupToFileSystem(filename?: string): Promise<{ ok: boolean; pathOrName?: string; error?: string }> {
  const payload = buildBackupPayload(false, false);
  if (!payload) return { ok: false, error: 'اطلاعاتی برای پشتیبان‌گیری موجود نیست.' };

  const name = filename || `YarNew_Backup_${studyDayKey()}_${Date.now()}.json`;
  const content = JSON.stringify(payload, null, 2);

  if (storedDirectoryHandle) {
    try {
      const fileHandle = await storedDirectoryHandle.getFileHandle(name, { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(content);
      await writable.close();
      return { ok: true, pathOrName: name };
    } catch (err: any) {
      console.warn('[FileSystem] Failed writing to directory handle, falling back to download:', err);
    }
  }

  // Fallback to standard client download
  try {
    const blob = new Blob([content], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    return { ok: true, pathOrName: name };
  } catch (err: any) {
    return { ok: false, error: err.message || 'خطا در دانلود فایل پشتیبان' };
  }
}
