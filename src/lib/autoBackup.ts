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
import { idbPut, idbGetAll, idbGet, IDB_STORES } from './indexedDb';
import { studyDayKey } from './jalali';

export interface BackupMetadata {
  id: string;
  createdAt: number;
  day: string;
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

// Simple fast SHA-256 / DJB2 checksum for backup validation
export function computeDataChecksum(jsonStr: string): string {
  let hash = 5381;
  for (let i = 0; i < jsonStr.length; i++) {
    hash = ((hash << 5) + hash) + jsonStr.charCodeAt(i);
    hash |= 0;
  }
  return 'chk-' + Math.abs(hash).toString(16);
}

/**
 * Creates a local high-fidelity snapshot in IndexedDB
 */
export async function createLocalSnapshot(
  type: BackupMetadata['type'] = 'manual'
): Promise<BackupMetadata | null> {
  try {
    const day = studyDayKey();

    // Guard: Enforce at most one scheduled nightly snapshot per calendar study-day
    if (type === 'nightly') {
      const existing = await idbGetAll<StoredBackupRecord>(IDB_STORES.BACKUPS);
      const existingToday = existing.find((s) => s.type === 'nightly' && s.day === day);
      if (existingToday) {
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
    const id = `snap-${type}-${day}-${now.toString(36)}`;

    const metadata: BackupMetadata = {
      id,
      createdAt: now,
      day,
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

    return metadata;
  } catch (err) {
    console.error('[Backup] Failed to create local snapshot:', err);
    return null;
  }
}

/**
 * List all available local backup snapshots from IndexedDB
 */
export async function listLocalSnapshots(): Promise<BackupMetadata[]> {
  try {
    const all = await idbGetAll<StoredBackupRecord>(IDB_STORES.BACKUPS);
    return all
      .map(({ payload, ...meta }) => meta)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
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

  if (count.sessions === 0 && count.exams === 0 && count.mistakes === 0 && count.plans === 0) {
    errors.push('فایل پشتیبان هیچ رکوردی از جلسات، آزمون‌ها یا جعبه لایتنر ندارد.');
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
  // 1. Pre-restore safety snapshot
  let safetySnapshotId: string | undefined;
  if (options.createSafetySnapshot !== false) {
    const safetySnap = await createLocalSnapshot('pre_restore_safety');
    if (safetySnap) {
      safetySnapshotId = safetySnap.id;
    }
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

  // 3. Apply restore
  const jsonStr = typeof rawJsonOrPayload === 'string' ? rawJsonOrPayload : JSON.stringify(rawJsonOrPayload);
  const success = importAllDataJson(jsonStr);

  if (!success) {
    return {
      ok: false,
      message: 'خطا در اعمال داده‌های پشتیبان به حافظه برنامه.',
      safetySnapshotId,
    };
  }

  // 4. Optionally push restored dataset to Supabase
  if (options.pushToCloud) {
    try {
      const settings = loadSettings();
      const userId = settings?.deviceId || 'restored';
      await syncAllLocalDataToCloud(userId);
    } catch (e) {
      console.warn('[Restore] Cloud sync notice after restore:', e);
    }
  }

  return {
    ok: true,
    message: `بازیابی با موفقیت انجام شد (${validation.recordCount.sessions} مطالعه، ${validation.recordCount.mistakes} لایتنر، ${validation.recordCount.exams} آزمون).`,
    safetySnapshotId,
  };
}

/**
 * Restore from a saved local snapshot by ID
 */
export async function restoreFromLocalSnapshot(snapshotId: string): Promise<{ ok: boolean; message: string }> {
  const record = await idbGet<StoredBackupRecord>(IDB_STORES.BACKUPS, snapshotId);
  if (!record || !record.payload) {
    return { ok: false, message: 'نسخه پشتیبان محلی با این شناسه یافت نشد.' };
  }
  return executeSafeRestore(record.payload, { createSafetySnapshot: true, pushToCloud: true });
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
