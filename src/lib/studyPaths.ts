import type { Session, StudyPath, TimerPlanContext } from '../types';

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength = 120): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

function finiteTime(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function normalizeArchivedAt(value: unknown): number | null {
  if (value === null || value === undefined || value === false || value === 0) return null;
  return finiteTime(value, null as unknown as number) || null;
}

/** Validate paths coming from local storage, cloud settings or imported backups. */
export function normalizeStudyPath(input: unknown): StudyPath | null {
  if (!isRecord(input)) return null;
  const id = cleanText(input.id, 80);
  const subject = cleanText(input.subject, 40);
  const name = cleanText(input.name, 80);
  if (!id || !subject || !name) return null;
  const createdAt = finiteTime(input.createdAt, finiteTime(input.updatedAt, Date.now()));
  const updatedAt = Math.max(createdAt, finiteTime(input.updatedAt, createdAt));
  const archivedAt = normalizeArchivedAt(input.archivedAt);
  const defaultMinutesRaw = Number(input.defaultMinutes);
  const defaultMinutes = Number.isFinite(defaultMinutesRaw) && defaultMinutesRaw > 0
    ? Math.min(720, Math.round(defaultMinutesRaw))
    : undefined;
  return {
    id,
    subject,
    name,
    lastPosition: cleanText(input.lastPosition, 200),
    lastUpdatedAt: finiteTime(input.lastUpdatedAt, 0),
    ...(defaultMinutes ? { defaultMinutes } : {}),
    archivedAt,
    createdAt,
    updatedAt,
  };
}

export function normalizeStudyPaths(input: unknown): StudyPath[] {
  if (!Array.isArray(input)) return [];
  const byId = new Map<string, StudyPath>();
  for (const raw of input) {
    const path = normalizeStudyPath(raw);
    if (!path) continue;
    const old = byId.get(path.id);
    if (!old || path.updatedAt >= old.updatedAt) byId.set(path.id, path);
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
}

/**
 * Per-path last-write-wins merge used when two devices pull settings from cloud.
 * Archived paths remain as tombstones until restored, so restoring a backup of
 * an older device never resurrects something the user archived on purpose.
 */
export function mergeStudyPaths(local: unknown, remote: unknown): StudyPath[] {
  const byId = new Map<string, StudyPath>();
  for (const path of normalizeStudyPaths(local)) byId.set(path.id, path);
  for (const path of normalizeStudyPaths(remote)) {
    const old = byId.get(path.id);
    if (!old) { byId.set(path.id, path); continue; }
    const remoteWins = path.updatedAt - old.updatedAt || Number(path.archivedAt) - Number(old.archivedAt) ||
      path.lastPosition.length - old.lastPosition.length || JSON.stringify(path).localeCompare(JSON.stringify(old));
    const winner = remoteWins > 0 ? path : old;
    const other = winner === path ? old : path;
    // A later rename/archive on an offline device need not have the latest position.
    byId.set(path.id, other.lastUpdatedAt > winner.lastUpdatedAt
      ? { ...winner, lastUpdatedAt: other.lastUpdatedAt, lastPosition: other.lastPosition } : winner);
  }
  return [...byId.values()].sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id));
}

export function activeStudyPaths(paths: StudyPath[] | undefined, subject?: string): StudyPath[] {
  return normalizeStudyPaths(paths)
    .filter((path) => !path.archivedAt && (!subject || path.subject === subject))
    .sort((a, b) => a.name.localeCompare(b.name, 'fa'));
}

export function archivedStudyPaths(paths: StudyPath[] | undefined): StudyPath[] {
  return normalizeStudyPaths(paths)
    .filter((path) => Boolean(path.archivedAt))
    .sort((a, b) => (b.archivedAt || 0) - (a.archivedAt || 0));
}

export function startPathDraft(pathId: string) {
  return { pathId, reachedPosition: '' };
}

export function findStudyPath(paths: StudyPath[] | undefined, id: string | undefined): StudyPath | undefined {
  if (!id) return undefined;
  return (paths || []).find((path) => path.id === id);
}

// Repeating a session starts fresh work, never another outcome for its old plan item.
export function repeatPathContext(paths: StudyPath[], session: Pick<Session, 'pathId' | 'subject' | 'type'>): TimerPlanContext | null {
  const path = findStudyPath(paths, session.pathId);
  const active = path && !path.archivedAt && path.subject === session.subject;
  const review = session.type?.includes('مرور');
  if (!active && !review) return null;
  return {
    subject: session.subject,
    ...(active ? { pathId: path.id, pathName: path.name } : {}),
    ...(review ? { text: 'مرور مبحث' } : {}),
  };
}

export interface StudyPathInput {
  id?: string;
  subject: string;
  name: string;
  lastPosition?: string;
  defaultMinutes?: number;
}

export function createStudyPath(input: StudyPathInput, now = Date.now()): StudyPath {
  const lastPosition = cleanText(input.lastPosition, 200);
  const defaultMinutes = Number(input.defaultMinutes) > 0 ? Math.round(Number(input.defaultMinutes)) : undefined;
  return {
    id: input.id || `path-${now}-${Math.random().toString(36).slice(2, 8)}`,
    subject: input.subject,
    name: cleanText(input.name, 80),
    lastPosition,
    lastUpdatedAt: lastPosition ? now : 0,
    ...(defaultMinutes ? { defaultMinutes } : {}),
    archivedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function upsertStudyPath(paths: StudyPath[] | undefined, path: StudyPath): StudyPath[] {
  const list = normalizeStudyPaths(paths);
  const exists = list.some((item) => item.id === path.id);
  return exists
    ? list.map((item) => (item.id === path.id ? path : item))
    : [path, ...list];
}

export function updateStudyPath(
  paths: StudyPath[] | undefined,
  id: string,
  patch: Partial<Pick<StudyPath, 'name' | 'subject' | 'defaultMinutes' | 'lastPosition'>>,
  now = Date.now()
): StudyPath[] {
  return normalizeStudyPaths(paths).map((path) => {
    if (path.id !== id) return path;
    const name = patch.name !== undefined ? cleanText(patch.name, 80) || path.name : path.name;
    const subject = patch.subject !== undefined ? cleanText(patch.subject, 40) || path.subject : path.subject;
    const position = patch.lastPosition !== undefined ? cleanText(patch.lastPosition, 200) : path.lastPosition;
    const defaultMinutes = patch.defaultMinutes !== undefined
      ? (Number(patch.defaultMinutes) > 0 ? Math.round(Number(patch.defaultMinutes)) : undefined)
      : path.defaultMinutes;
    const positionChanged = position !== path.lastPosition;
    return {
      ...path,
      name,
      subject,
      defaultMinutes,
      lastPosition: position,
      lastUpdatedAt: positionChanged ? now : path.lastUpdatedAt,
      updatedAt: now,
    };
  });
}

export function setStudyPathArchived(
  paths: StudyPath[] | undefined,
  id: string,
  archived: boolean,
  now = Date.now()
): StudyPath[] {
  return normalizeStudyPaths(paths).map((path) =>
    path.id === id
      ? { ...path, archivedAt: archived ? now : null, updatedAt: now }
      : path
  );
}

/**
 * Apply a reached position to a path. The caller decides whether the update is
 * allowed (reviews can be recorded without rewinding the main position).
 */
export function applyStudyPathPosition(
  paths: StudyPath[] | undefined,
  id: string,
  position: string,
  now = Date.now()
): { paths: StudyPath[]; updated: boolean; path?: StudyPath } {
  const clean = cleanText(position, 200);
  if (!clean) return { paths: normalizeStudyPaths(paths), updated: false };
  let changed = false;
  let updatedPath: StudyPath | undefined;
  const next = normalizeStudyPaths(paths).map((path) => {
    if (path.id !== id) return path;
    if (path.lastPosition === clean) {
      updatedPath = path;
      return path;
    }
    changed = true;
    updatedPath = {
      ...path,
      lastPosition: clean,
      lastUpdatedAt: now,
      updatedAt: now,
    };
    return updatedPath;
  });
  return { paths: next, updated: changed, path: updatedPath };
}
