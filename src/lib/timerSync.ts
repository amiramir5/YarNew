import { getStored, getUserScopedKey, loadTimerState, saveTimerState, setStored, uid, type StoredTimerState } from './storage';
import { loadSavedTargetMinutes, loadSavedTimerMode, TIMER_MODE_STORAGE_KEY, TIMER_TARGET_STORAGE_KEY } from './timerDisplay';

// A finished part is terminal even when an offline tab resumes it later.
// Keep separate IDs for independent offline starts; after finishing one the
// other remains recoverable. No seconds are transferred on clock ticks.
export type TimerChange = { id: string; at: number; state: StoredTimerState | null };
const key = () => getUserScopedKey('yar_timer_changes_v1');
const text = (s: unknown) => typeof s === 'string' ? s : undefined;

function parseChange(value: any): TimerChange | null {
  if (!value || !text(value.id) || !Number.isSafeInteger(value.at) || value.at <= 0) return null;
  const { id, at, state: s } = value;
  if (s === null) return { id, at, state: null };
  if (!s || s.session_id !== id || !text(s.subject) || !text(s.day) || !/^\d{4}-\d{2}-\d{2}$/.test(s.day) ||
      !Number.isFinite(s.accumulated_ms) || s.accumulated_ms < 0 || !['paused','running'].includes(s.status) ||
      (s.status === 'running' && !(Number.isSafeInteger(s.started_at) && s.started_at > 0))) return null;
  const ctx = s.planContext;
  return { id, at, state: {
    session_id: id, subject: s.subject, day: s.day, status: s.status, accumulated_ms: s.accumulated_ms,
    started_at: s.status === 'running' ? s.started_at : null,
    first_started_at: Number.isSafeInteger(s.first_started_at) && s.first_started_at > 0
      ? s.first_started_at : (s.started_at || s.paused_at || at) - Math.round(s.accumulated_ms),
    paused_at: s.status === 'paused' ? (Number.isSafeInteger(s.paused_at) && s.paused_at > 0 ? s.paused_at : at) : null,
    mode: ['pomodoro','custom'].includes(s.mode) ? s.mode : 'stopwatch',
    minutes: Number.isFinite(s.minutes) && s.minutes >= 5 && s.minutes <= 240 ? s.minutes : 25,
    book: text(s.book) || 'all', chapter: text(s.chapter) || '', goftar: text(s.goftar) || '',
    planContext: ctx && typeof ctx === 'object' ? {
      itemId: text(ctx.itemId), text: text(ctx.text), planDay: text(ctx.planDay), subject: text(ctx.subject),
      pathId: text(ctx.pathId), pathName: text(ctx.pathName), targetUnit: text(ctx.targetUnit),
      targetAmount: Number.isFinite(ctx.targetAmount) ? ctx.targetAmount : undefined,
      plannedMinutes: Number.isFinite(ctx.plannedMinutes) ? ctx.plannedMinutes : undefined,
      priority: ['essential','extra'].includes(ctx.priority) ? ctx.priority : undefined,
    } : null,
  }};
}

export function mergeTimers(...sets: unknown[]): TimerChange[] {
  const byId = new Map<string, TimerChange>();
  for (const set of sets) if (Array.isArray(set)) for (const raw of set) {
    const row = parseChange(raw);
    if (!row) continue;
    const old = byId.get(row.id);
    if (!old || (old.state && !row.state) || (Boolean(old.state) === Boolean(row.state) &&
        (row.at > old.at || (row.at === old.at && JSON.stringify(row) > JSON.stringify(old))))) byId.set(row.id, row);
  }
  const rows = [...byId.values()].sort((a,b) => b.at - a.at || a.id.localeCompare(b.id));
  return [...rows.filter(r => r.state), ...rows.filter(r => !r.state).slice(0, 512)];
}

export function localTimers() { return mergeTimers(getStored(key(), [])); }

export function saveTimerChange(state: StoredTimerState | null) {
  const prev = loadTimerState();
  if (!state && !prev) return false;
  const id = state?.session_id || prev?.session_id || uid();
  const rows = localTimers();
  const old = rows.find(r => r.id === id);
  if (old && !old.state) return false;
  const next = parseChange({id, at: Math.max(Date.now(), (old?.at || 0) + 1), state: state && {
    ...state, session_id: id, mode: loadSavedTimerMode(), minutes: loadSavedTargetMinutes(),
    first_started_at: (prev?.session_id === id && prev.first_started_at) || state.first_started_at || undefined,
  }});
  if (!next || JSON.stringify(old?.state) === JSON.stringify(next.state)) return false;
  if (!saveTimerState(next.state).ok) return false;
  return setStored(key(), mergeTimers(rows, [next])).ok;
}

export function restoreTimerMode(saved: StoredTimerState | null) {
  if (!saved?.mode) return;
  try {
    localStorage.setItem(TIMER_MODE_STORAGE_KEY, saved.mode);
    localStorage.setItem(TIMER_TARGET_STORAGE_KEY, String(saved.minutes || 25));
  } catch { /* Local storage unavailable */ }
}

export function reconcileTimers(remote: TimerChange[], finished: Set<string>) {
  const prev = loadTimerState();
  const rows = localTimers();
  const legacy = prev && prev.status !== 'idle' && !rows.some(r => r.id === prev.session_id);
  const id = prev?.session_id || uid();
  const seed = legacy ? [{id, at: prev.paused_at || prev.started_at || 1,
    state: {...prev, session_id:id, mode: loadSavedTimerMode(), minutes:loadSavedTargetMinutes()}}] : [];
  const all = mergeTimers(rows, seed, remote);
  const merged = mergeTimers(all.map(row => row.state && finished.has(row.id) ? { ...row, at:Date.now(), state:null } : row));
  const active = merged.find(r => r.state && r.id === id) || merged.find(r => r.state);
  const next = active?.state || null;
  if (JSON.stringify(rows) !== JSON.stringify(merged)) setStored(key(), merged);
  if (JSON.stringify(prev) !== JSON.stringify(next) && (!prev || next || merged.some(r => r.id === id && !r.state))) {
    if (saveTimerState(next).ok) {
      restoreTimerMode(next);
      window.dispatchEvent(new Event('yar-timer-received'));
    }
  }
  return JSON.stringify(remote) !== JSON.stringify(merged);
}
