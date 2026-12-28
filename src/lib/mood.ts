import { addDays, faNum, studyDayKey } from './jalali';
import { getUserScopedKey } from './storage';

export type MoodId = 'energized' | 'good' | 'okay' | 'tired' | 'stressed';
export type MoodSlot = 'morning' | 'noon' | 'night';

export interface MoodOption {
  id: MoodId;
  label: string;
  /** Persian short description used only for accessibility/tooltips. */
  hint: string;
  file: string;
  score: number;
}

export const MOOD_OPTIONS: readonly MoodOption[] = [
  { id: 'energized', label: 'پرانرژی', hint: 'سرحال و آمادهٔ شروع', file: 'mood-energized.png', score: 5 },
  { id: 'good', label: 'خوب', hint: 'خوب و راحت', file: 'mood-good.png', score: 4 },
  { id: 'okay', label: 'معمولی', hint: 'معمولی و آرام', file: 'mood-okay.png', score: 3 },
  { id: 'tired', label: 'خسته', hint: 'خسته یا کم‌انرژی', file: 'mood-tired.png', score: 2 },
  { id: 'stressed', label: 'پراسترس', hint: 'دل‌شوره یا پراسترس', file: 'mood-stressed.png', score: 1 },
];

export const MOOD_SLOTS: readonly { id: MoodSlot; label: string; greeting: string }[] = [
  { id: 'morning', label: 'صبح', greeting: 'صبح‌بخیر! حال صبحت چطوره؟' },
  { id: 'noon', label: 'ظهر', greeting: 'ظهر بخیر! حال این وقت روزت چطوره؟' },
  { id: 'night', label: 'شب', greeting: 'شب بخیر! حال امشبت چطوره؟' },
];

export interface MoodRecord {
  day: string;
  slot: MoodSlot;
  /** null means the user explicitly skipped this slot. */
  mood: MoodId | null;
  at: number;
}

export interface MoodSnapshotEntry {
  slot: MoodSlot;
  slotLabel: string;
  mood: MoodId;
  label: string;
  score: number;
  at: number;
}

export interface MoodSnapshot {
  today: MoodSnapshotEntry[];
  recent: Array<{ day: string; entries: Array<{ slot: MoodSlot; mood: MoodId; label: string }> }>;
  hasAny: boolean;
}

const MOOD_STORAGE_KEY = 'yarnew_mood_checkins_v1';
const MAX_STORED_RECORDS = 120;
const MAX_RECENT_DAYS = 3;
const MORNING_START_MINUTES = 5 * 60;
const NOON_START_MINUTES = 12 * 60;
const NIGHT_START_MINUTES = 18 * 60;
const MORNING_END_MINUTES = 12 * 60;

function getMoodStorageKey(): string {
  return getUserScopedKey(MOOD_STORAGE_KEY);
}

function isMoodId(value: unknown): value is MoodId {
  return typeof value === 'string' && MOOD_OPTIONS.some((option) => option.id === value);
}

function isMoodSlot(value: unknown): value is MoodSlot {
  return value === 'morning' || value === 'noon' || value === 'night';
}

function sanitizeMoodRecords(value: unknown): MoodRecord[] {
  if (!Array.isArray(value)) return [];
  const byKey = new Map<string, MoodRecord>();
  value.forEach((item: any) => {
    if (!item || typeof item !== 'object') return;
    if (typeof item.day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(item.day)) return;
    if (!isMoodSlot(item.slot)) return;
    if (item.mood !== null && !isMoodId(item.mood)) return;
    if (typeof item.at !== 'number' || !Number.isFinite(item.at)) return;
    const record: MoodRecord = { day: item.day, slot: item.slot, mood: item.mood, at: item.at };
    const key = item.day + ':' + item.slot;
    const existing = byKey.get(key);
    // Closing a stale prompt on a second device must never erase an answer.
    if (!existing || (existing.mood === null && record.mood !== null) ||
      ((existing.mood === null) === (record.mood === null) &&
        (record.at > existing.at || (record.at === existing.at && String(record.mood) > String(existing.mood))))) byKey.set(key, record);
  });
  return Array.from(byKey.values())
    .sort((a, b) => a.at - b.at || a.day.localeCompare(b.day) || a.slot.localeCompare(b.slot))
    .slice(-MAX_STORED_RECORDS);
}

export function mergeMoodRecords(...sets: unknown[]): MoodRecord[] {
  return sanitizeMoodRecords(sets.flatMap(set => Array.isArray(set) ? set : []));
}

export function loadMoodRecords(): MoodRecord[] {
  try {
    const raw = localStorage.getItem(getMoodStorageKey());
    if (!raw) return [];
    return sanitizeMoodRecords(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function saveMoodRecords(records: MoodRecord[]): void {
  try {
    localStorage.setItem(getMoodStorageKey(), JSON.stringify(sanitizeMoodRecords(records)));
  } catch {
    /* Storage may be unavailable or full; the check-in modal still works for this session. */
  }
}

function upsertMoodRecord(record: MoodRecord): MoodRecord[] {
  const records = loadMoodRecords().filter(
    (item) => !(item.day === record.day && item.slot === record.slot)
  );
  const next = sanitizeMoodRecords([...records, record]);
  saveMoodRecords(next);
  return next;
}

export function saveMoodAnswer(day: string, slot: MoodSlot, mood: MoodId, at = Date.now()): MoodRecord[] {
  return upsertMoodRecord({ day, slot, mood, at });
}

export function dismissMoodSlot(day: string, slot: MoodSlot, at = Date.now()): MoodRecord[] {
  const records = loadMoodRecords();
  if (records.some(r => r.day === day && r.slot === slot && r.mood)) return records;
  return upsertMoodRecord({ day, slot, mood: null, at });
}

export function parseWakeMinutes(wakeTime: string | null | undefined): number | null {
  if (typeof wakeTime !== 'string') return null;
  const match = wakeTime.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

export function getMoodSlotForDate(now: Date | number = Date.now()): MoodSlot {
  const date = now instanceof Date ? now : new Date(now);
  const minutes = date.getHours() * 60 + date.getMinutes();
  if (minutes >= MORNING_START_MINUTES && minutes < NOON_START_MINUTES) return 'morning';
  if (minutes >= NOON_START_MINUTES && minutes < NIGHT_START_MINUTES) return 'noon';
  return 'night';
}

/**
 * Returns the mood check-in that should be asked right now (if any).
 * One prompt per time-of-day slot, and the morning slot waits for the user's
 * recorded wake time so it never fires before they wake up.
 */
export function getDueMoodSlot(
  now: Date | number = Date.now(),
  wakeTime?: string | null,
  records: MoodRecord[] = loadMoodRecords()
): { day: string; slot: MoodSlot } | null {
  const date = now instanceof Date ? now : new Date(now);
  const day = studyDayKey(date);
  const slot = getMoodSlotForDate(date);
  if (records.some((record) => record.day === day && record.slot === slot)) return null;

  if (slot === 'morning') {
    const wakeMinutes = parseWakeMinutes(wakeTime);
    if (wakeMinutes !== null) {
      const start = Math.max(
        MORNING_START_MINUTES,
        Math.min(wakeMinutes, MORNING_END_MINUTES - 1)
      );
      const current = date.getHours() * 60 + date.getMinutes();
      if (current < start) return null;
    }
  }

  return { day, slot };
}

export function getMoodOption(id: MoodId): MoodOption {
  return MOOD_OPTIONS.find((option) => option.id === id) || MOOD_OPTIONS[2];
}

export function getMoodSlotLabel(slot: MoodSlot): string {
  return MOOD_SLOTS.find((item) => item.id === slot)?.label || '';
}

/** Pure summary used by the AI snapshot and the Home mood strip. */
export function summarizeMoodRecords(
  records: MoodRecord[],
  today = studyDayKey(),
  now = Date.now()
): MoodSnapshot {
  const valid = sanitizeMoodRecords(records);
  const slotOrder: Record<MoodSlot, number> = { morning: 0, noon: 1, night: 2 };
  const todayEntries: MoodSnapshotEntry[] = valid
    .filter((record): record is MoodRecord & { mood: MoodId } => record.day === today && record.mood !== null)
    .sort((a, b) => slotOrder[a.slot] - slotOrder[b.slot] || a.at - b.at)
    .map((record) => {
      const option = getMoodOption(record.mood);
      return {
        slot: record.slot,
        slotLabel: getMoodSlotLabel(record.slot),
        mood: record.mood,
        label: option.label,
        score: option.score,
        at: record.at,
      };
    });

  const recent: MoodSnapshot['recent'] = [];
  for (let offset = MAX_RECENT_DAYS; offset >= 1; offset -= 1) {
    const day = addDays(today, -offset);
    const entries = valid
      .filter((record): record is MoodRecord & { mood: MoodId } => record.day === day && record.mood !== null)
      .sort((a, b) => slotOrder[a.slot] - slotOrder[b.slot] || a.at - b.at)
      .map((record) => ({
        slot: record.slot,
        mood: record.mood,
        label: getMoodOption(record.mood).label,
      }));
    if (entries.length) recent.push({ day, entries });
  }

  void now;
  return { today: todayEntries, recent, hasAny: todayEntries.length > 0 || recent.length > 0 };
}

export function formatMoodSummaryForPrompt(snapshot: MoodSnapshot): string {
  const lines: string[] = [];
  if (snapshot.today.length) {
    const parts = snapshot.today.map((entry) => `${entry.slotLabel}: ${entry.label}`);
    lines.push(`حال امروز (ثبت خودکار با ایموجی، خودگزارشی): ${parts.join('، ')}.`);
  } else {
    lines.push('حال امروز: هنوز ثبت نشده است.');
  }
  if (snapshot.recent.length) {
    const recentText = snapshot.recent
      .map((day) => {
        const parts = day.entries.map(
          (entry) => `${getMoodSlotLabel(entry.slot)} ${entry.label}`
        );
        return `${day.day} (${parts.join('، ')})`;
      })
      .join('؛ ');
    lines.push(`حال روزهای اخیر: ${recentText}.`);
  }
  if (snapshot.hasAny) {
    lines.push(
      'این حال‌وهواها را در لحن و شدت پیشنهادها به کار ببر: خستگی یا استرس زیاد یعنی مرور سبک‌تر، پارت کوتاه‌تر یا استراحت؛ انرژی و حال خوب یعنی برنامهٔ عادی یا چالش ملایم. تشخیص پزشکی نده و حال ثبت‌نشده را حدس نزن.'
    );
  }
  return lines.join('\n');
}

export function getMoodLabel(mood: MoodId): string {
  return getMoodOption(mood).label;
}

export function getMoodAsset(file: string): string {
  return `${import.meta.env.BASE_URL}moods/${file}`;
}

export function formatMoodScore(score: number): string {
  return faNum(score);
}
