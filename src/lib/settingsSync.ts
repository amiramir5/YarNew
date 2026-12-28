import type { AppSettings } from '../types';
import { mergeMoodRecords, type MoodRecord } from './mood';
import { mergeStudyPaths, normalizeStudyPaths } from './studyPaths';
import { withoutCoachHistory } from './coachMemory';
import { mergeTimers, type TimerChange } from './timerSync';

export type CloudPreferences = AppSettings & { moodRecords?: MoodRecord[]; preferencesAt?: number; timerChanges?: TimerChange[] };
type Row = { settings: CloudPreferences; updated_at: number };

export function unpackSettings(row: Row) {
  const { moodRecords, preferencesAt, timerChanges, ...settings } = withoutCoachHistory(row.settings) as CloudPreferences;
  return { settings, timers: mergeTimers(timerChanges), moods: mergeMoodRecords(moodRecords),
    updatedAt: Number.isFinite(preferencesAt) ? Number(preferencesAt) : Number(row.updated_at) || 0 };
}

// Every writer, including login and outbox replay, must merge against the row
// it replaces. A competing writer invalidates the comparison and forces a reread.
export async function writePreferences(db: any, owner: () => boolean,
  identity: {user_id: string; user_email: string | null; device_id: string; pair_code: string | null},
  local: CloudPreferences, updatedAt: number) {
  for (let attempt = 0; attempt < 3 && owner(); attempt++) {
    const table = db.from('user_settings');
    const {data, error} = await table.select('settings, updated_at').eq('user_id', identity.user_id).maybeSingle();
    if (error) throw error;
    if (!owner()) return false;
    const remote = data ? unpackSettings(data) : null;
    const studyPaths = mergeStudyPaths(local.studyPaths, remote?.settings.studyPaths);
    const moodRecords = mergeMoodRecords(local.moodRecords, remote?.moods);
    const timerChanges = mergeTimers(remote?.timers, local.timerChanges);
    const keepRemote = remote && remote.updatedAt >= updatedAt;
    if (keepRemote && JSON.stringify(remote.timers) === JSON.stringify(timerChanges) && JSON.stringify(remote.moods) === JSON.stringify(moodRecords) &&
        JSON.stringify(normalizeStudyPaths(remote.settings.studyPaths)) === JSON.stringify(studyPaths)) return true;
    const base = keepRemote ? remote.settings : local;
    const preferencesAt = Math.max(updatedAt, remote?.updatedAt ?? 0);
    const settings = { ...base, studyPaths, moodRecords, preferencesAt, timerChanges,
      ai: { ...base.ai, geminiKey: '', openrouterKey: '', groqKey: '', customKey: '' } };
    const row = { ...identity, settings, updated_at: Math.max(preferencesAt, Number(data?.updated_at || 0) + 1) };
    const result = await (data ? table.update(row).eq('user_id', identity.user_id).eq('updated_at', data.updated_at)
      : table.insert(row)).select('user_id');
    if (result.error?.code === '23505' && !data) continue;
    if (result.error) throw result.error;
    if (result.data?.length) return true;
  }
  return false;
}
