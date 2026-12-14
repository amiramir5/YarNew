/**
 * Shared backup integrity helpers. Kept dependency-free so both the local
 * snapshot engine and cloud sync can validate the same payload shape without
 * importing each other.
 */

export const BACKUP_SCHEMA_VERSION = 2;

export interface BackupRecordCounts {
  sessions: number;
  exams: number;
  mistakes: number;
  plans: number;
  notes: number;
  progress: number;
  checklist: number;
  resources: number;
}

/** Deterministic, fast DJB2 checksum used for backup integrity metadata. */
export function computeDataChecksum(input: string | object): string {
  let value: any = input ?? null;
  if (typeof input === 'string') {
    try {
      value = JSON.parse(input);
    } catch {
      value = input;
    }
  }
  const jsonStr = canonicalJson(value);
  return djb2Checksum(jsonStr);
}

/**
 * Pre-canonicalisation checksum. Local snapshots written by older builds used
 * raw JSON.stringify order; keep verifying them so existing backups stay
 * restorable after upgrade.
 */
export function computeLegacyDataChecksum(input: string | object): string {
  const jsonStr = typeof input === 'string' ? input : JSON.stringify(input ?? null);
  return djb2Checksum(jsonStr);
}

export function verifyBackupChecksum(payload: string | object, expected: string): boolean {
  if (!expected) return false;
  if (computeDataChecksum(payload) === expected) return true;
  return computeLegacyDataChecksum(payload) === expected;
}

function djb2Checksum(jsonStr: string): string {
  let hash = 5381;
  for (let i = 0; i < jsonStr.length; i++) {
    hash = ((hash << 5) + hash) + jsonStr.charCodeAt(i);
    hash |= 0;
  }
  return 'chk-' + Math.abs(hash).toString(16);
}

function canonicalJson(value: any): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value ?? null);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  return '{' + Object.keys(value)
    .sort()
    .map((key) => JSON.stringify(key) + ':' + canonicalJson(value[key]))
    .join(',') + '}';
}

/**
 * Accepts either a full backup envelope (`{ app, version, data: {...} }`) or a
 * bare data object (`{ sessions, ... }`) and returns per-collection counts.
 */
export function countBackupRecords(payload: any): BackupRecordCounts {
  const d = payload && typeof payload === 'object' && payload.data && typeof payload.data === 'object'
    ? payload.data
    : payload;
  const arr = (key: string) => (Array.isArray(d?.[key]) ? d[key].length : 0);
  const checklist = d?.checklist && typeof d.checklist === 'object' ? Object.keys(d.checklist).length : 0;
  return {
    sessions: arr('sessions'),
    exams: arr('exams'),
    mistakes: arr('mistakes'),
    plans: arr('plans'),
    notes: arr('notes'),
    progress: arr('progress'),
    checklist,
    resources: arr('resources'),
  };
}

/**
 * True when a backup has no user study records at all. Such an "empty" backup
 * must never overwrite a good cloud version (e.g. a fresh browser that signs
 * in before pulling data, or a wiped local cache).
 */
export function isBackupEmpty(payload: any): boolean {
  const counts = countBackupRecords(payload);
  const totalRecords = Object.values(counts).reduce((sum, n) => sum + n, 0);
  return totalRecords === 0;
}
