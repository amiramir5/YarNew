import { getSupabaseClient, getSupabaseConfig } from './supabase';
import { studyDayKey } from './jalali';
import { sanitizePayload } from './payload';
import {loadSettings} from './storage';

export interface CoupleMemberState {
  role: 'husband' | 'wife';
  name: string;
  avatar: string;
  companion?: 'boy'|'girl';
  isStudying: boolean;
  online: boolean;
  subject: string;
  subjectName: string;
  timerStartedAt?: number | null;
  /** Start of the running segment on the viewer's clock, independent of presence. */
  localStartedAt?: number;
  countsTowardToday?: boolean;
  pairCode?: string;
  accumulatedSeconds?: number;
  sessionElapsedSeconds: number;
  todaySeconds: number;
  todayTests: number;
  studyDay: string;
  lastHeartbeat: number;
  /** Marks lastHeartbeat as a local-clock snapshot baseline used for live extrapolation. */
  heartbeatClock?: 'local';
  /** Authoring time on the calibrated server clock, used to order snapshots. */
  serverUpdatedAt?: number;
}

export interface CoupleSettings {
  myRole: 'husband' | 'wife';
  pairCode: string;
  myName: string;
  partnerName: string;
  myEmail: string;
  partnerEmail: string;
  simulationEnabled: boolean;
}

const STORAGE_KEYS = {
  ROLE: 'ky_couple_my_role_v4',
  PAIR_CODE: 'ky_couple_pair_code_v4',
  MY_NAME: 'ky_couple_my_name_v4',
  PARTNER_NAME: 'ky_couple_partner_name_v4',
  MY_EMAIL: 'ky_couple_my_email_v4',
  PARTNER_EMAIL: 'ky_couple_partner_email_v4',
  SIMULATION_ENABLED: 'ky_couple_simulation_v4',
  PARTNER_STATE: 'ky_couple_partner_state_v4',
  MY_STATE: 'ky_couple_my_state_v4',
  SERVER_OFFSET: 'ky_server_time_offset_ms',
  SERVER_SYNCED_AT: 'ky_server_time_synced_at',
};

export const DEFAULT_HUSBAND_NAME = 'کاربر ۱';
export const DEFAULT_WIFE_NAME = 'کاربر ۲';
export const DEFAULT_PAIR_CODE = '';

let serverClockOffsetMs: number | null = null;
const MAX_SERVER_OFFSET_MS = 12 * 60 * 60 * 1000;
const MAX_CLOCK_SAMPLE_RTT_MS = 8000;
const CLOCK_SYNC_TTL_MS = 60000;
let lastClockCalibrationAt = 0;
let clockCalibrationPromise: Promise<number> | null = null;

function isUsableOffset(offset: number): boolean {
  return Number.isFinite(offset) && Math.abs(offset) <= MAX_SERVER_OFFSET_MS;
}

export function getServerOffset(): number {
  if (typeof window !== 'undefined' && serverClockOffsetMs === null) {
    let storedOffset = 0;
    try {
      const stored = localStorage.getItem(STORAGE_KEYS.SERVER_OFFSET);
      const syncedAt = Number(localStorage.getItem(STORAGE_KEYS.SERVER_SYNCED_AT) || 0);
      // Offsets written by old builds had no validation metadata and could be
      // permanently corrupted by a stalled request. Ignore those and re-sync.
      if (stored && syncedAt > 0) {
        const parsed = Number(stored);
        if (Number.isFinite(parsed) && isUsableOffset(parsed)) storedOffset = Math.round(parsed);
      } else if (stored) {
        localStorage.removeItem(STORAGE_KEYS.SERVER_OFFSET);
      }
    } catch {}
    serverClockOffsetMs = storedOffset;
  }
  return serverClockOffsetMs ?? 0;
}

export function setServerOffset(offset: number) {
  if (!isUsableOffset(offset)) return;
  serverClockOffsetMs = Math.round(offset);
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEYS.SERVER_OFFSET, String(serverClockOffsetMs));
      localStorage.setItem(STORAGE_KEYS.SERVER_SYNCED_AT, String(Date.now()));
    } catch {}
  }
}

/** Convert a server timestamp plus its request round-trip into a clock offset. */
export function computeServerOffsetFromRoundTrip(
  serverMs: number,
  sentAtMs: number,
  receivedAtMs: number
): number | null {
  const rtt = receivedAtMs - sentAtMs;
  if (!Number.isFinite(serverMs) || !Number.isFinite(rtt) || rtt < 0 || rtt > MAX_CLOCK_SAMPLE_RTT_MS) {
    return null;
  }
  const offset = serverMs - (sentAtMs + Math.floor(rtt / 2));
  return isUsableOffset(offset) ? Math.round(offset) : null;
}

/** HTTP Date headers have one-second precision; +500ms centers that interval. */
export function computeServerOffsetFromDateHeader(
  dateHeader: string | null,
  sentAtMs: number,
  receivedAtMs: number
): number | null {
  const parsed = dateHeader ? Date.parse(dateHeader) : NaN;
  if (!Number.isFinite(parsed)) return null;
  return computeServerOffsetFromRoundTrip(parsed + 500, sentAtMs, receivedAtMs);
}

/**
 * Calibrates device clock against Supabase's Date header. This uses a small,
 * CORS-safe endpoint and never trusts a single slow/stalled sample.
 */
export async function calibrateServerClock(force = false): Promise<number> {
  const now = Date.now();
  if (
    !force &&
    lastClockCalibrationAt > 0 &&
    now - lastClockCalibrationAt < CLOCK_SYNC_TTL_MS
  ) {
    return getServerOffset();
  }
  if (typeof fetch !== 'function') return getServerOffset();
  if (clockCalibrationPromise) return clockCalibrationPromise;

  const cfg = getSupabaseConfig();
  if (!cfg?.url) return getServerOffset();

  lastClockCalibrationAt = now;
  const task = (async () => {
    const sentAtMs = Date.now();
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4000) : null;
    try {
      const res = await fetch(`${cfg.url.replace(/\/$/, '')}/auth/v1/health`, {
        method: 'GET',
        headers: {
          apikey: cfg.anonKey,
          Authorization: `Bearer ${cfg.anonKey}`,
        },
        cache: 'no-store',
        signal: controller?.signal,
      });
      const receivedAtMs = Date.now();
      if (!res.ok) {
        lastClockCalibrationAt = Date.now() - Math.floor(CLOCK_SYNC_TTL_MS / 2);
        return getServerOffset();
      }
      const offset = computeServerOffsetFromDateHeader(
        res.headers.get('date'),
        sentAtMs,
        receivedAtMs
      );
      if (offset === null) {
        lastClockCalibrationAt = Date.now() - Math.floor(CLOCK_SYNC_TTL_MS / 2);
        return getServerOffset();
      }
      setServerOffset(offset);
      lastClockCalibrationAt = Date.now();
      return offset;
    } catch {
      lastClockCalibrationAt = Date.now() - Math.floor(CLOCK_SYNC_TTL_MS / 2);
      return getServerOffset();
    } finally {
      if (timeoutId) clearTimeout(timeoutId);
    }
  })();

  clockCalibrationPromise = task;
  try {
    return await task;
  } finally {
    if (clockCalibrationPromise === task) clockCalibrationPromise = null;
  }
}

export function resolveNameFromRole(role: 'husband' | 'wife', customName?: string): string {
  if (customName && customName.trim()) return customName.trim();
  return role === 'husband' ? DEFAULT_HUSBAND_NAME : DEFAULT_WIFE_NAME;
}

export function getCoupleSettings(): CoupleSettings {
  if (typeof window === 'undefined') {
    return {
      myRole: 'husband',
      pairCode: '',
      myName: DEFAULT_HUSBAND_NAME,
      partnerName: DEFAULT_WIFE_NAME,
      myEmail: '',
      partnerEmail: '',
      simulationEnabled: false,
    };
  }

  const role = (localStorage.getItem(STORAGE_KEYS.ROLE) as 'husband' | 'wife') || 'husband';
  const pairCode = localStorage.getItem(STORAGE_KEYS.PAIR_CODE) || '';

  const myEmail = localStorage.getItem(STORAGE_KEYS.MY_EMAIL) || '';
  const partnerEmail = localStorage.getItem(STORAGE_KEYS.PARTNER_EMAIL) || '';

  const storedMyName = localStorage.getItem(STORAGE_KEYS.MY_NAME);
  const storedPartnerName = localStorage.getItem(STORAGE_KEYS.PARTNER_NAME);

  const myName = storedMyName?.trim() || (role === 'husband' ? DEFAULT_HUSBAND_NAME : DEFAULT_WIFE_NAME);
  const partnerName = storedPartnerName?.trim() || (role === 'husband' ? DEFAULT_WIFE_NAME : DEFAULT_HUSBAND_NAME);
  const simulationEnabled = localStorage.getItem(STORAGE_KEYS.SIMULATION_ENABLED) === 'true';

  return { myRole: role, pairCode, myName, partnerName, myEmail, partnerEmail, simulationEnabled };
}

export function getCoupleAlias(userId: string): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(`${STORAGE_KEYS.MY_NAME}:${userId}`)?.trim() || null;
}

export function saveCoupleSettings(settings: Partial<CoupleSettings>, aliasOwnerId?: string): void {
  if (typeof window === 'undefined') return;

  const prev = getCoupleSettings();
  const role = settings.myRole || prev.myRole;
  const pairCode = settings.pairCode !== undefined ? settings.pairCode.trim().toUpperCase() : prev.pairCode;

  localStorage.setItem(STORAGE_KEYS.ROLE, role);
  localStorage.setItem(STORAGE_KEYS.PAIR_CODE, pairCode);

  const myName = settings.myName !== undefined ? settings.myName.trim() : prev.myName;
  const partnerName = settings.partnerName !== undefined ? settings.partnerName.trim() : prev.partnerName;
  const myEmail = settings.myEmail !== undefined ? settings.myEmail.trim().toLowerCase() : prev.myEmail;
  const partnerEmail = settings.partnerEmail !== undefined ? settings.partnerEmail.trim().toLowerCase() : prev.partnerEmail;

  localStorage.setItem(STORAGE_KEYS.MY_NAME, myName);
  // Only an explicit edit in the shared room sets an account's alias.
  if (aliasOwnerId && settings.myName !== undefined) {
    localStorage.setItem(`${STORAGE_KEYS.MY_NAME}:${aliasOwnerId}`, myName);
  }
  localStorage.setItem(STORAGE_KEYS.PARTNER_NAME, partnerName);
  localStorage.setItem(STORAGE_KEYS.MY_EMAIL, myEmail);
  localStorage.setItem(STORAGE_KEYS.PARTNER_EMAIL, partnerEmail);

  if (settings.simulationEnabled !== undefined) {
    localStorage.setItem(STORAGE_KEYS.SIMULATION_ENABLED, String(settings.simulationEnabled));
  }

  // Only dispatch profile switched event if email or identity actually changed
  if (settings.myEmail !== undefined && settings.myEmail !== prev.myEmail) {
    try {
      window.dispatchEvent(
        new CustomEvent('konkoor_profile_switched', {
          detail: { role, name: myName, email: myEmail, partnerName, partnerEmail, pairCode },
        })
      );
    } catch {}
  }
}

/**
 * Create a new duo room using the secure crypto RPC create_pair
 */
export async function createPairRoom(): Promise<{
  ok: boolean;
  data?: { pair_code: string; invite_code: string; role: 'husband' | 'wife'; expires_at: string };
  error?: string;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'ارتباط با پایگاه داده Supabase برقرار نیست.' };
  }

  try {
    const { data, error } = await supabase.rpc('create_pair');
    if (error) {
      return { ok: false, error: error.message || 'خطا در ایجاد اتاق دونفره.' };
    }

    if (data && data.pair_code) {
      // T-09: clean previous partner state when creating a new room
      if (typeof window !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.PARTNER_STATE);
      }
      lastMyState = null;
      saveCoupleSettings({
        pairCode: data.pair_code,
        myRole: data.role || 'husband',
      });
      return { ok: true, data };
    }
    return { ok: false, error: 'پاسخ نامعتبر از سرور.' };
  } catch (err: any) {
    return { ok: false, error: err.message || 'خطا در برقراری ارتباط با سرور.' };
  }
}

/**
 * Join an existing duo room with a single-use invite code using the secure join_pair RPC
 */
export async function joinPairRoom(inviteCode: string): Promise<{
  ok: boolean;
  data?: { pair_code: string; role: 'husband' | 'wife' };
  error?: string;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'ارتباط با پایگاه داده Supabase برقرار نیست.' };
  }

  const cleanCode = inviteCode.trim().toUpperCase();
  if (!cleanCode) {
    return { ok: false, error: 'لطفاً کد دعوت را وارد نمایید.' };
  }

  try {
    const { data, error } = await supabase.rpc('join_pair', { p_invite_code: cleanCode });
    if (error) {
      return { ok: false, error: error.message || 'کد دعوت نامعتبر است یا منقضی شده است.' };
    }

    if (data && data.pair_code) {
      // T-09: clean previous partner state when joining a new room
      if (typeof window !== 'undefined') {
        localStorage.removeItem(STORAGE_KEYS.PARTNER_STATE);
      }
      lastMyState = null;
      saveCoupleSettings({
        pairCode: data.pair_code,
        myRole: data.role || 'wife',
      });
      return { ok: true, data };
    }
    return { ok: false, error: 'پاسخ نامعتبر از سرور.' };
  } catch (err: any) {
    return { ok: false, error: err.message || 'خطا در پیوستن به اتاق.' };
  }
}

/**
 * Leave current duo room using leave_pair RPC
 */
export async function leavePairRoom(): Promise<{ ok: boolean; error?: string }> {
  const supabase = getSupabaseClient();
  if (typeof window !== 'undefined') {
    localStorage.removeItem(STORAGE_KEYS.PARTNER_STATE);
  }
  lastMyState = null;

  const clearLocalPair = () => {
    currentPairCodeForChannel = '';
    pendingBroadcastQueue = [];
    if (reconnectTimer) clearTimeout(reconnectTimer);
    saveCoupleSettings({ pairCode: '', partnerEmail: '', partnerName: '' });
    if (sharedPairChannel) {
      try {
        supabase?.removeChannel(sharedPairChannel);
      } catch {}
      sharedPairChannel = null;
      channelSubscribed = false;
    }
  };

  if (!supabase) {
    clearLocalPair();
    return { ok: true };
  }

  try {
    // leave_pair requires an authenticated user. Calling it while signed out
    // waits for a network round-trip and can only return an auth error, so the
    // local room is cleared immediately instead.
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData?.session?.user?.id) {
      clearLocalPair();
      return { ok: true };
    }

    const { error } = await supabase.rpc('leave_pair');
    if (error) {
      console.warn('RPC leave_pair notice:', error.message);
    }
    clearLocalPair();
    return { ok: true };
  } catch {
    clearLocalPair();
    return { ok: true };
  }
}

/**
 * Regenerate duo invitation code using regenerate_invite RPC
 */
export async function regenerateInviteCode(): Promise<{
  ok: boolean;
  invite_code?: string;
  expires_at?: string;
  error?: string;
}> {
  const supabase = getSupabaseClient();
  if (!supabase) {
    return { ok: false, error: 'ارتباط با پایگاه داده Supabase برقرار نیست.' };
  }

  try {
    const { data, error } = await supabase.rpc('regenerate_invite');
    if (error) {
      return { ok: false, error: error.message || 'خطا در تولید مجدد کد دعوت.' };
    }
    if (data?.ok && data.invite_code) {
      return { ok: true, invite_code: data.invite_code, expires_at: data.expires_at };
    }
    return { ok: false, error: 'پاسخ نامعتبر از سرور.' };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'خطا در اتصال به سرور.' };
  }
}

/**
 * Fetch current pair status from get_my_pair_status RPC
 */
export async function fetchMyPairStatus(): Promise<{
  inPair: boolean;
  pairCode?: string;
  role?: 'husband' | 'wife';
  inviteCode?: string;
  expiresAt?: string;
  memberCount?: number;
  partnerName?: string;
  partnerEmail?: string;
} | null> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
  const supabase = getSupabaseClient();
  if (!supabase) return null;

  try {
    const { data, error } = await supabase.rpc('get_my_pair_status');
    if (error) {
      console.warn('get_my_pair_status error:', error.message);
      return null; // Return null on network error to distinguish from confirmed not in pair!
    }

    if (data && data.in_pair && data.pair_code) {
      saveCoupleSettings({
        pairCode: data.pair_code,
        myRole: data.role || 'husband',
        partnerName: data.partner_name || undefined,
        partnerEmail: data.partner_email || undefined,
      });

      return {
        inPair: true,
        pairCode: data.pair_code,
        role: data.role,
        inviteCode: data.invite_code,
        expiresAt: data.expires_at,
        memberCount: data.member_count,
        partnerName: data.partner_name,
        partnerEmail: data.partner_email,
      };
    } else if (data && data.in_pair === false) {
      // Confirmed not in pair by server
      saveCoupleSettings({ pairCode: '', partnerEmail: '', partnerName: '' });
      localStorage.removeItem(STORAGE_KEYS.PARTNER_STATE);
      return { inPair: false };
    }
    return null;
  } catch {
    return null; // Network error
  }
}

/**
 * Unified calculation of live partner state from a database row.
 * Eliminates duplication between fetchRemotePartnerState and postgres_changes realtime handler.
 * Counts the running segment once, including time spent in the background.
 */
export function computePartnerLive(
  row: any,
  settings: CoupleSettings,
  correctedNow: number
): CoupleMemberState {
  const partnerRole = settings.myRole === 'husband' ? 'wife' : 'husband';
  const defaultSubject = partnerRole === 'wife' ? 'زیست‌شناسی' : 'شیمی';

  const updatedAtMs =
    typeof row?.updated_at === 'number'
      ? row.updated_at
      : row?.updated_at
      ? new Date(row.updated_at).getTime()
      : correctedNow;

  const diffMs = Math.max(0, correctedNow - updatedAtMs);

  const rawStudying = Boolean(row?.is_studying);
  const hasTimer = Boolean(row?.timer_started_at);
  const isOnline = Boolean(row?.online);
  const viewerDay = studyDayKey();
  // Don't leak yesterday's stored totals into "today" — a stale row from a previous
  // study day contributes nothing unless its study_day matches the viewer's day.
  const rowIsToday = !row?.study_day || row.study_day === viewerDay;

  // Presence can expire while a phone sleeps. Only an explicit state change
  // stops a running segment, with a study-day boundary for abandoned timers.
  const online = isOnline && diffMs <= PARTNER_ONLINE_STALE_MS;
  const isStudying = rawStudying && rowIsToday && (hasTimer || online);

  const sessionElapsed = Number(row?.session_elapsed_seconds) || 0;
  const todaySec = Number(row?.today_seconds) || 0;
  const accumulated = Number(row?.accumulated_seconds) || 0;
  const started = Number(row?.timer_started_at);
  const countsTowardToday = !started || studyDayKey(new Date(started)) === studyDayKey(new Date(correctedNow));

  let liveSession = sessionElapsed;
  let liveToday = rowIsToday ? todaySec : 0;

  if (isStudying) {
    if (row?.timer_started_at) {
      const extra = Math.max(0, Math.floor((correctedNow - Number(row.timer_started_at)) / 1000));
      liveSession = accumulated + extra;
    } else {
      const extraSeconds = Math.max(0, Math.floor((correctedNow - updatedAtMs) / 1000));
      liveSession = sessionElapsed + extraSeconds;
    }
    if (countsTowardToday) liveToday = Math.max(0, liveToday - sessionElapsed) + liveSession;
  }

  const partnerName =
    row?.display_name && row.display_name !== settings.myName
      ? row.display_name
      : settings.partnerName;

  return {
    role: partnerRole,
    name: partnerName,
    avatar: getStoredPartnerState().avatar || 'scholar-boy',
    companion: getStoredPartnerState().companion,
    isStudying,
    online,
    subject: row?.subject || (partnerRole === 'wife' ? 'bio' : 'chem'),
    subjectName: row?.subject_name || defaultSubject,
    timerStartedAt: row?.timer_started_at ? Number(row.timer_started_at) : null,
    accumulatedSeconds: accumulated,
    countsTowardToday,
    sessionElapsedSeconds: liveSession,
    todaySeconds: liveToday,
    todayTests: Number(row?.today_tests) || 0,
    studyDay: row?.study_day || studyDayKey(),
    lastHeartbeat: updatedAtMs,
  };
}

export const PARTNER_ONLINE_STALE_MS = 60000;

function parseRowTimestamp(updatedAt: unknown): number | null {
  if (typeof updatedAt === 'number' && Number.isFinite(updatedAt)) return updatedAt;
  if (typeof updatedAt === 'string' && updatedAt) {
    const parsed = new Date(updatedAt).getTime();
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

/**
 * Converts a database row into a snapshot anchored at its server update time.
 * The returned lastHeartbeat is on the local clock, so derivePartnerLive can
 * extrapolate by wall-clock age and every fresh row/poll snaps to real time.
 */
export function buildPartnerSnapshotFromRow(
  row: any,
  settings: CoupleSettings,
  serverOffset: number
): CoupleMemberState {
  const updatedAtMs = parseRowTimestamp(row?.updated_at);
  const authoringServerMs = updatedAtMs ?? Date.now() + serverOffset;
  const snapshot = computePartnerLive(row, settings, authoringServerMs);
  return {
    ...snapshot,
    pairCode: settings.pairCode,
    localStartedAt: snapshot.timerStartedAt ? snapshot.timerStartedAt - serverOffset : undefined,
    lastHeartbeat: authoringServerMs - serverOffset,
    heartbeatClock: 'local',
    serverUpdatedAt: authoringServerMs,
  };
}

/**
 * Extrapolates a partner snapshot locally between Supabase updates, based on
 * the snapshot's local-clock age. Never mutates the input state; a new snapshot
 * fully replaces old extrapolation, so stale overshoots are reconciled.
 */
export function derivePartnerLive(
  state: CoupleMemberState,
  nowLocal: number = Date.now(),
  currentDay: string = studyDayKey(new Date(nowLocal))
): CoupleMemberState {
  const heartbeat = Number(state.lastHeartbeat) || 0;
  const ageMs = nowLocal - heartbeat;
  const hasHeartbeat = heartbeat > 0 && Number.isFinite(ageMs);
  const invalidOrFuture = !hasHeartbeat || ageMs < -PARTNER_ONLINE_STALE_MS;
  const dayMatches = !state.studyDay || state.studyDay === currentDay;
  const applyDay = (next: CoupleMemberState): CoupleMemberState =>
    dayMatches
      ? next
      : { ...next, todaySeconds: 0, todayTests: 0 };

  if (state.isStudying) {
    if (invalidOrFuture || !dayMatches || (!state.timerStartedAt && ageMs > PARTNER_ONLINE_STALE_MS)) {
      return applyDay({ ...state, isStudying: false, online: false, sessionElapsedSeconds: 0 });
    }
    const elapsed = state.localStartedAt
      ? Math.max(0, state.accumulatedSeconds || 0) + Math.max(0, Math.floor((nowLocal - state.localStartedAt) / 1000))
      : state.sessionElapsedSeconds + Math.max(0, Math.floor(ageMs / 1000));
    return applyDay({
      ...state,
      online: state.online && ageMs <= PARTNER_ONLINE_STALE_MS,
      sessionElapsedSeconds: elapsed,
      todaySeconds: state.countsTowardToday === false ? state.todaySeconds
        : Math.max(0, state.todaySeconds - state.sessionElapsedSeconds) + elapsed,
    });
  }

  if (state.online && (invalidOrFuture || ageMs > PARTNER_ONLINE_STALE_MS)) {
    return applyDay({ ...state, isStudying: false, online: false });
  }
  return dayMatches ? state : applyDay(state);
}

/** Compare completed time only. A larger sessions query must never mask a live tick. */
export function partnerStudyTotal(live: CoupleMemberState, logged: number, day: string): number {
  if (live.studyDay !== day) return logged;
  const current = live.countsTowardToday === false ? 0 : live.sessionElapsedSeconds;
  return Math.max(logged, live.todaySeconds - current) + current;
}

function snapshotServerOrderMs(state: CoupleMemberState | null | undefined): number {
  if (!state) return 0;
  const explicit = Number(state.serverUpdatedAt) || 0;
  if (explicit > 0) return explicit;
  const heartbeat = Number(state.lastHeartbeat) || 0;
  if (heartbeat <= 0) return 0;
  return state.heartbeatClock === 'local' ? heartbeat + getServerOffset() : heartbeat;
}

/** Rejects an older periodic poll/broadcast that arrives after a newer update. */
export function shouldAcceptPartnerSnapshot(
  incoming: CoupleMemberState | null | undefined,
  previous: CoupleMemberState | null | undefined
): boolean {
  if (!incoming) return false;
  const incomingOrder = snapshotServerOrderMs(incoming);
  const previousOrder = snapshotServerOrderMs(previous);
  if (incomingOrder <= 0) return false;
  if (previousOrder <= 0) return true;
  return incomingOrder > previousOrder;
}

/** Preserve the phase of the running clock across polls and websocket messages.
 * A pause, resume or new part has a different running segment. */
export function mergePartnerSnapshot(
  previous: CoupleMemberState | null | undefined,
  incoming: CoupleMemberState | null | undefined,
  nowLocal: number = Date.now(),
  currentDay: string = studyDayKey(new Date(nowLocal))
): CoupleMemberState {
  if (!incoming) return previous as CoupleMemberState;
  if (!previous || previous.pairCode !== incoming.pairCode || previous.role !== incoming.role) return incoming;
  // Rebuild a cached baseline after a substantial local clock correction.
  if (previous.lastHeartbeat > nowLocal + PARTNER_ONLINE_STALE_MS && incoming.lastHeartbeat <= nowLocal) return incoming;
  if (!shouldAcceptPartnerSnapshot(incoming, previous)) return previous;
  if (previous.isStudying && incoming.isStudying && previous.studyDay === incoming.studyDay &&
      previous.localStartedAt && incoming.localStartedAt &&
      (previous.timerStartedAt === incoming.timerStartedAt ||
       (Math.abs(previous.localStartedAt - incoming.localStartedAt) < 2000 &&
        previous.accumulatedSeconds === incoming.accumulatedSeconds))) {
    // Calibration noise must not shift the start on every heartbeat. Keep
    // updated totals, tests and subject, even when the elapsed field is stale.
    const stable = { ...incoming, localStartedAt: previous.localStartedAt,
      accumulatedSeconds: previous.accumulatedSeconds };
    return derivePartnerLive(stable, incoming.lastHeartbeat, currentDay);
  }

  return incoming;
}

/**
 * Singleton Managed Realtime Channel with Reconnect Backoff & Broadcast Queue
 */
let sharedPairChannel: any = null;
let currentPairCodeForChannel: string = '';
let channelSubscribed = false;
let pendingBroadcastQueue: Array<{ event: string; payload: any }> = [];
const realtimeSubscribers = new Set<(state: CoupleMemberState) => void>();
let reconnectTimer: any = null;
let reconnectDelayMs = 2000;

function drainPendingBroadcasts(channel: any) {
  if (!channelSubscribed || !channel) return;
  while (pendingBroadcastQueue.length > 0) {
    const item = pendingBroadcastQueue.shift();
    if (item) {
      try {
        channel.send({
          type: 'broadcast',
          event: item.event,
          payload: item.payload,
        });
      } catch (e) {
        console.warn('Failed to drain broadcast message:', e);
      }
    }
  }
}

export function getOrCreatePairChannel(pairCode: string): any {
  const supabase = getSupabaseClient();
  if (!supabase || !pairCode) return null;
  // Realtime channels are a browser-only concern. Node-based tests and SSR
  // imports must not open a WebSocket (which would keep the process alive).
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return null;

  if (sharedPairChannel && currentPairCodeForChannel === pairCode) {
    return sharedPairChannel;
  }

  if (currentPairCodeForChannel !== pairCode) pendingBroadcastQueue = [];
  if (sharedPairChannel) {
    try {
      supabase.removeChannel(sharedPairChannel);
    } catch {}
    sharedPairChannel = null;
    channelSubscribed = false;
  }

  currentPairCodeForChannel = pairCode;
  const settings = getCoupleSettings();
  // Presence key must be unique per device/role — the old shared pairCode key
  // collapsed both partners into a single presence slot.
  const presenceKey = `${settings.myRole || 'me'}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const channel = supabase.channel(`couple-live-${pairCode}`, {
    config: {
      broadcast: { self: false, ack: false },
      presence: { key: presenceKey },
    },
  });

  sharedPairChannel = channel;
  channel
    .on('broadcast', { event: 'timer_heartbeat' }, (event: any) => {
      const payload = event?.payload;
      if (!payload) return;
      const settings = getCoupleSettings();
      const partnerRole = settings.myRole === 'husband' ? 'wife' : 'husband';
      if (payload.role === partnerRole) {
        const defaultSubject = partnerRole === 'wife' ? 'زیست‌شناسی' : 'شیمی';
        const receivedAt = Date.now();
        const serverOffset = getServerOffset();
        const payloadServerTime = Number(payload.serverUpdatedAt);
        const serverUpdatedAt = Number.isFinite(payloadServerTime) && payloadServerTime > 0
          ? payloadServerTime
          : receivedAt + serverOffset;
        // Legacy senders supplied a device-local start; use their own heartbeat
        // to convert it to the same epoch as the Postgres row.
        const startedAt = Number(payload.serverTimerStartedAt) || (payload.timerStartedAt && payload.lastHeartbeat
          ? serverUpdatedAt - (Number(payload.lastHeartbeat) - Number(payload.timerStartedAt)) : null);
        const localHeartbeat = serverUpdatedAt - serverOffset;
        // An uncalibrated sender can be minutes ahead. Never let a future
        // timestamp block subsequent pause/finish rows or shorten the session.
        const ahead = Math.max(0, localHeartbeat - receivedAt);
        const updatedState: CoupleMemberState = {
          pairCode,
          localStartedAt: startedAt ? startedAt - serverOffset - ahead : undefined,
          countsTowardToday: !startedAt || studyDayKey(new Date(startedAt)) === studyDayKey(new Date(serverUpdatedAt)),
          role: partnerRole,
          name: payload.name || settings.partnerName,
          avatar: typeof payload.avatar==='string' ? payload.avatar : 'scholar-boy',
          companion: payload.companion==='girl'||payload.companion==='boy'?payload.companion:undefined,
          isStudying: Boolean(payload.isStudying),
          online: Boolean(payload.online !== false),
          subject: payload.subject || (partnerRole === 'wife' ? 'bio' : 'chem'),
          subjectName: payload.subjectName || defaultSubject,
          timerStartedAt: startedAt,
          accumulatedSeconds: Number(payload.accumulatedSeconds) || 0,
          sessionElapsedSeconds: Math.max(0, Number(payload.sessionElapsedSeconds) || 0),
          todaySeconds: Math.max(0, Number(payload.todaySeconds) || 0),
          todayTests: Number(payload.todayTests) || 0,
          studyDay: payload.studyDay || studyDayKey(),
          lastHeartbeat: localHeartbeat - ahead,
          heartbeatClock: 'local',
          serverUpdatedAt: serverUpdatedAt - ahead,
        };
        publishPartnerState(updatedState);
      }
    })
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'couple_live_states',
        filter: `pair_code=eq.${pairCode}`,
      },
      (payload: any) => {
        const row = payload.new;
        if (!row) return;
        const settings = getCoupleSettings();
        const partnerRole = settings.myRole === 'husband' ? 'wife' : 'husband';
        if (row.role === partnerRole) {
          const updatedState = buildPartnerSnapshotFromRow(row, settings, getServerOffset());
          publishPartnerState(updatedState);
        }
      }
    )
    .subscribe((status: string) => {
      if (channel !== sharedPairChannel) return;
      if (status === 'SUBSCRIBED') {
        channelSubscribed = true;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectDelayMs = 2000;
        drainPendingBroadcasts(channel);
      } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        channelSubscribed = false;
        if (reconnectTimer) clearTimeout(reconnectTimer);
        reconnectTimer = setTimeout(() => {
          if (currentPairCodeForChannel === pairCode) {
            sharedPairChannel = null;
            void supabase.removeChannel(channel).finally(() => {
              if (currentPairCodeForChannel === pairCode && !sharedPairChannel) getOrCreatePairChannel(pairCode);
            });
          }
        }, reconnectDelayMs);
        reconnectDelayMs = Math.min(30000, Math.floor(reconnectDelayMs * 1.5));
      }
    });

  return channel;
}

// Keep local reference to last known state to merge partial updates correctly
let lastMyState: CoupleMemberState | null = null;
let lastDatabasePersistMs = 0;
const DB_PERSIST_INTERVAL_MS = 10000;
let dbPersistInFlight = false;
let pendingDbWrite: {
  state: CoupleMemberState;
  day: string;
  pairCode: string;
  settings: CoupleSettings;
} | null = null;

async function persistMyStateToDb(job: {
  state: CoupleMemberState;
  day: string;
  pairCode: string;
  settings: CoupleSettings;
}): Promise<void> {
  const supabase = getSupabaseClient();
  if (!supabase) return;
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData?.session?.user?.id || null;
  if (!userId) return; // Do not write null user_id

  // Make sure the very first anchor has a calibrated clock before it is stored.
  if (lastClockCalibrationAt === 0) {
    await calibrateServerClock();
  }

  const fullState = job.state;
  // timer_started_at must live on the server clock, not the device clock —
  // the partner's computePartnerLive compares it against the corrected clock.
  const serverEpochTimerStart =
    typeof fullState.timerStartedAt === 'number'
      ? fullState.timerStartedAt + getServerOffset()
      : null;

  // Capture the request start immediately before the upsert (not before the
  // auth call) so a slow/stalled auth lookup cannot poison the clock sample.
  const sentAtMs = Date.now();
  const { data: upsertData, error: upsertError } = await supabase
    .from('couple_live_states')
    .upsert(
      sanitizePayload('couple_live_states', {
        pair_code: job.pairCode,
        role: job.settings.myRole,
        user_id: userId,
        display_name: job.settings.myName,
        email: job.settings.myEmail || null,
        is_studying: fullState.isStudying,
        subject: fullState.subject,
        subject_name: fullState.subjectName,
        timer_started_at: serverEpochTimerStart,
        accumulated_seconds: fullState.accumulatedSeconds || 0,
        session_elapsed_seconds: fullState.sessionElapsedSeconds,
        today_seconds: fullState.todaySeconds,
        today_tests: fullState.todayTests,
        study_day: job.day,
        online: fullState.online,
      }),
      { onConflict: 'pair_code,role' }
    )
    .select('updated_at')
    .maybeSingle();

  if (upsertError) {
    throw upsertError;
  }
  if (upsertData?.updated_at) {
    const serverMs = new Date(upsertData.updated_at).getTime();
    const offset = computeServerOffsetFromRoundTrip(serverMs, sentAtMs, Date.now());
    // Ignore outliers (e.g. a backgrounded tab stalling mid-request) instead of
    // persisting a corrupted offset that would shift every live timer.
    if (offset !== null) setServerOffset(offset);
  }
}

function scheduleDatabasePersist(
  state: CoupleMemberState,
  day: string,
  settings: CoupleSettings
): void {
  // Coalesce to the newest snapshot so an older slow write can never land
  // after a newer pause/resume/part-change transition.
  pendingDbWrite = { state, day, pairCode: settings.pairCode, settings };
  if (dbPersistInFlight) return;
  dbPersistInFlight = true;
  void (async () => {
    try {
      while (pendingDbWrite) {
        const job = pendingDbWrite;
        pendingDbWrite = null;
        try {
          await persistMyStateToDb(job);
        } catch (err: any) {
          console.warn('DB upsert notice in broadcastMyState:', err);
          if (typeof window !== 'undefined' && !pendingDbWrite && Date.now() - job.state.lastHeartbeat < 60_000) {
            window.setTimeout(() => {
              const current = getCoupleSettings();
              if (lastMyState === job.state && current.pairCode === job.pairCode && current.myRole === job.settings.myRole) {
                scheduleDatabasePersist(job.state, job.day, current);
              }
            }, 5000);
          }
        }
      }
    } finally {
      dbPersistInFlight = false;
    }
  })();
}

function getStoredMyState(): CoupleMemberState {
  const settings = getCoupleSettings();
  const day = studyDayKey();
  if (typeof window !== 'undefined') {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.MY_STATE);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed) return parsed;
      }
    } catch {}
  }
  return {
    role: settings.myRole,
    name: settings.myName,
    avatar: loadSettings().avatarId || 'scholar-boy',
    isStudying: false,
    online: true,
    subject: 'bio',
    subjectName: 'زیست‌شناسی',
    timerStartedAt: null,
    accumulatedSeconds: 0,
    sessionElapsedSeconds: 0,
    todaySeconds: 0,
    todayTests: 0,
    studyDay: day,
    lastHeartbeat: Date.now(),
  };
}

/**
 * Broadcast study state.
 * Crucially merges partial updates so { online: false } NEVER turns off an active study timer!
 * Separates high-frequency Realtime broadcasts from low-frequency database persistence.
 */
export async function broadcastMyState(
  state: Partial<CoupleMemberState>,
  options: { persistToDb?: boolean } = {}
): Promise<void> {
  const settings = getCoupleSettings();
  if (!settings.pairCode) return;
  const day = studyDayKey();

  const stored = lastMyState || getStoredMyState();
  const sameRoom = stored.pairCode === settings.pairCode && stored.role === settings.myRole;
  if (!sameRoom && state.isStudying === undefined) return;
  const prev = sameRoom ? stored : { ...stored, timerStartedAt: null, accumulatedSeconds: 0,
    sessionElapsedSeconds: 0, todaySeconds: 0, todayTests: 0, studyDay: day, online: true };

  const now = Date.now();
  const offset = getServerOffset();
  const fullState: CoupleMemberState = {
    pairCode: settings.pairCode,
    role: settings.myRole,
    name: settings.myName,
    avatar: state.avatar || loadSettings().avatarId || 'scholar-boy',
    companion: loadSettings().studyCompanionCollection || 'boy',
    isStudying: state.isStudying !== undefined ? Boolean(state.isStudying) : prev.isStudying,
    online: state.online !== undefined ? Boolean(state.online) : prev.online,
    subject: state.subject !== undefined ? state.subject : prev.subject,
    subjectName: state.subjectName !== undefined ? state.subjectName : prev.subjectName,
    timerStartedAt: state.timerStartedAt !== undefined ? state.timerStartedAt : prev.timerStartedAt,
    accumulatedSeconds: state.accumulatedSeconds !== undefined ? state.accumulatedSeconds : prev.accumulatedSeconds,
    sessionElapsedSeconds: state.sessionElapsedSeconds !== undefined ? state.sessionElapsedSeconds : prev.sessionElapsedSeconds,
    todaySeconds: state.todaySeconds !== undefined ? state.todaySeconds : prev.todaySeconds,
    todayTests: state.todayTests !== undefined ? state.todayTests : prev.todayTests,
    studyDay: state.studyDay ?? (state.todaySeconds !== undefined ? day : prev.studyDay || day),
    lastHeartbeat: now,
    serverUpdatedAt: now + offset,
  };
  // Visibility-only messages must not give an old elapsed value a fresh timestamp.
  if (fullState.isStudying && fullState.timerStartedAt && state.sessionElapsedSeconds === undefined) {
    const elapsed = (fullState.accumulatedSeconds || 0) + Math.max(0, Math.floor((now - fullState.timerStartedAt) / 1000));
    if (studyDayKey(new Date(fullState.timerStartedAt)) === fullState.studyDay) {
      fullState.todaySeconds = Math.max(0, fullState.todaySeconds - fullState.sessionElapsedSeconds) + elapsed;
    }
    fullState.sessionElapsedSeconds = elapsed;
  }
  const payload = { ...fullState, serverTimerStartedAt: fullState.timerStartedAt ? fullState.timerStartedAt + offset : null };
  lastMyState = fullState;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEYS.MY_STATE, JSON.stringify(fullState));
    } catch {}
  }

  // 1. Lightweight Realtime Broadcast
  const channel = getOrCreatePairChannel(settings.pairCode);
  if (channel && channelSubscribed) {
    try {
      channel.send({
        type: 'broadcast',
        event: 'timer_heartbeat',
        payload,
      });
    } catch {
      // Coalesce: only keep latest timer heartbeat
      pendingBroadcastQueue = [{ event: 'timer_heartbeat', payload }];
    }
  } else if (channel) {
    pendingBroadcastQueue = [{ event: 'timer_heartbeat', payload }];
  }

  // 2. Controlled Database Persistence
  // Realtime broadcasts are frequent, but Supabase polling/DB rows refresh
  // every ~10 seconds plus every genuine transition (start/pause/resume/stop).
  const isTransition = prev.isStudying !== fullState.isStudying || prev.online !== fullState.online ||
    prev.subject !== fullState.subject || prev.timerStartedAt !== fullState.timerStartedAt || prev.pairCode !== settings.pairCode;
  const shouldPersist =
    options.persistToDb ||
    isTransition ||
    lastDatabasePersistMs === 0 ||
    now - lastDatabasePersistMs >= DB_PERSIST_INTERVAL_MS;

  if (shouldPersist) {
    lastDatabasePersistMs = now;
    scheduleDatabasePersist(fullState, fullState.studyDay, settings);
  }
}

/**
 * Fetch or get stored partner state
 */
export function getStoredPartnerState(): CoupleMemberState {
  const settings = getCoupleSettings();
  const partnerRole = settings.myRole === 'husband' ? 'wife' : 'husband';
  const defaultSubject = partnerRole === 'wife' ? 'زیست‌شناسی' : 'شیمی';

  if (typeof window === 'undefined') {
    return {
      role: partnerRole,
      name: settings.partnerName,
      avatar: 'scholar-boy',
      isStudying: false,
      online: false,
      subject: partnerRole === 'wife' ? 'bio' : 'chem',
      subjectName: defaultSubject,
      sessionElapsedSeconds: 0,
      todaySeconds: 0,
      todayTests: 0,
      studyDay: studyDayKey(),
      lastHeartbeat: 0,
    };
  }

  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PARTNER_STATE);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.pairCode === settings.pairCode && parsed.role === partnerRole) {
        return {
          ...parsed,
          role: partnerRole,
          name: parsed.name && parsed.name !== settings.myName ? parsed.name : settings.partnerName,
        };
      }
    }
  } catch {}

  return {
    role: partnerRole,
    name: settings.partnerName,
    avatar: 'scholar-boy',
    isStudying: false,
    online: false,
    subject: partnerRole === 'wife' ? 'bio' : 'chem',
    subjectName: defaultSubject,
    sessionElapsedSeconds: 0,
    todaySeconds: 0,
    todayTests: 0,
    studyDay: studyDayKey(),
    lastHeartbeat: 0,
  };
}

function savePartnerState(state: CoupleMemberState): CoupleMemberState | null {
  const settings = getCoupleSettings();
  if (state.pairCode !== settings.pairCode || state.role === settings.myRole) return null;
  const merged = mergePartnerSnapshot(getStoredPartnerState(), state);
  try { localStorage.setItem(STORAGE_KEYS.PARTNER_STATE, JSON.stringify(merged)); } catch {}
  return merged;
}

function publishPartnerState(state: CoupleMemberState) {
  const merged = savePartnerState(state);
  if (merged) realtimeSubscribers.forEach(cb => cb(merged));
}

/**
 * Fetch latest partner record from Supabase table with server-offset calculation
 */
export async function fetchRemotePartnerState(): Promise<CoupleMemberState | null> {
  const settings = getCoupleSettings();
  if (!settings.pairCode) return null;
  const partnerRole = settings.myRole === 'husband' ? 'wife' : 'husband';

  try {
    const supabase = getSupabaseClient();
    if (!supabase) return null;

    // Keep the local clock aligned with Supabase so the row's server anchor maps
    // to an accurate local baseline (best-effort, cached for a minute).
    await calibrateServerClock();

    const { data, error } = await supabase
      .from('couple_live_states')
      .select('*')
      .eq('pair_code', settings.pairCode)
      .eq('role', partnerRole)
      .maybeSingle();

    if (error || !data) return null;

    const partnerState = buildPartnerSnapshotFromRow(data, settings, getServerOffset());

    return savePartnerState(partnerState);
  } catch {
    return null;
  }
}

/**
 * Subscribe to realtime updates for partner state
 */
export function subscribeToPartnerRealtime(onPartnerUpdate: (state: CoupleMemberState) => void): () => void {
  const settings = getCoupleSettings();
  realtimeSubscribers.add(onPartnerUpdate);

  if (settings.pairCode) {
    getOrCreatePairChannel(settings.pairCode);
  }

  return () => {
    realtimeSubscribers.delete(onPartnerUpdate);
  };
}
