import type { Session, StudyCompanionCollection } from '../types';
import { addDays, normalizeStudyDay, studyDayKey } from './jalali';
import sprites from '../data/dentalSprites.json';

// Daily appearances are independent of achievements. The portrait is a separate
// background-use asset, not a seven-hour study stage.
export const DENTAL_STAGES = [
  { id: 'surgery', title: 'جراحی دندان‌پزشکی', seconds: 10 * 3600, time: '۱۰ ساعت' },
  { id: 'intense', title: 'مطالعهٔ بسیار جدی', seconds: 8 * 3600, time: '۸ ساعت' },
  { id: 'focused', title: 'مطالعهٔ متمرکز', seconds: 7 * 3600, time: '۷ ساعت' },
  { id: 'long-study', title: 'مطالعهٔ طولانی', seconds: 6 * 3600, time: '۶ ساعت' },
  { id: 'clinic', title: 'در کلینیک', seconds: 5 * 3600, time: '۵ ساعت' },
  { id: 'details', title: 'مطالعه با جزئیات بیشتر', seconds: 4 * 3600, time: '۴ ساعت' },
  { id: 'active', title: 'مطالعهٔ فعال', seconds: 3 * 3600, time: '۳ ساعت' },
  { id: 'study', title: 'مطالعه', seconds: 2 * 3600, time: '۲ ساعت' },
  { id: 'light', title: 'مطالعهٔ سبک', seconds: 3600, time: '۱ ساعت' },
  { id: 'start', title: 'شروع مسیر مطالعه', seconds: 0, time: 'کمتر از ۱ ساعت' },
] as const;

export type DentalStage = (typeof DENTAL_STAGES)[number];
export type DentalStageId = DentalStage['id'] | 'portrait';
export const DENTAL_SPRITE_IDS = [...DENTAL_STAGES.map((stage) => stage.id), 'portrait'] as const;
const progression = [...DENTAL_STAGES].sort((a, b) => a.seconds - b.seconds);
export const STEADY_WEEK_DAYS = 7;
export const STEADY_WEEK_SECONDS = 4 * 3600;
export function studyMilestones(sessions: Session[], today=studyDayKey(), saved:Record<string,string>={}) {
  const totals=savedStudyByDay(sessions,today);
  const rows=[...totals].sort(([a],[b])=>a.localeCompare(b));
  const definitions=[{id:'first',title:'اولین قدم',hours:1,reward:'دفتر شروع'},{id:'ten',title:'روی ریتم',hours:10,reward:'چراغ مطالعه'},{id:'fifty',title:'پژوهشگر',hours:50,reward:'کتابخانهٔ کوچک'},{id:'hundred',title:'صد ساعت تلاش',hours:100,reward:'میز افتخار'},{id:'two-fifty',title:'مسیر بلند',hours:250,reward:'نشان پشتکار'}];
  const total=[...totals.values()].reduce((a,b)=>a+b,0);
  return definitions.map(d=>{
    let sum=0;let earnedOn:string|null=null;
    for(const [day,seconds] of rows){sum+=seconds;if(sum>=d.hours*3600){earnedOn=day;break;}}
    const previous=normalizeStudyDay(saved[d.id]);
    if(previous && previous<=today)earnedOn=previous;
    return {...d,earnedOn,percent:earnedOn?100:Math.min(100,total/(d.hours*3600)*100)};
  });

}

export function companionCollection(value: unknown): StudyCompanionCollection {
  return value === 'girl' ? 'girl' : 'boy';
}

export function dentalSprite(collection: StudyCompanionCollection, id: DentalStageId) {
  return sprites[collection].sprites.find((sprite) => sprite.id === id)!;
}

function savedStudyByDay(sessions: Session[], today: string) {
  // LWW merge protects against duplicate ids from an import or a cloud page.
  // A newer tombstone wins over an older active row with the same id.
  const byId = new Map<string, Session>();
  for (const session of sessions) {
    if (!session?.id) continue;
    const previous = byId.get(session.id);
    if (!previous || (session.updated_at || session.created_at || 0) >=
      (previous.updated_at || previous.created_at || 0)) byId.set(session.id, session);
  }
  const totals = new Map<string, number>();
  for (const session of byId.values()) {
    const day = normalizeStudyDay(session.day);
    if (session.deleted_at || !day || day > today ||
      !Number.isFinite(session.seconds) || session.seconds <= 0) continue;
    totals.set(day, (totals.get(day) ?? 0) + Math.floor(session.seconds));
  }
  return totals;
}

export function companionStageAt(seconds: number): DentalStage {
  const safeSeconds = Number.isFinite(seconds) ? Math.max(0, seconds) : 0;
  return [...progression].reverse().find((stage) => safeSeconds >= stage.seconds)!;
}

export function companionProgress(sessions: Session[], day = studyDayKey()) {
  const seconds = savedStudyByDay(sessions, day).get(day) ?? 0;
  const current = companionStageAt(seconds);
  const next = progression.find((stage) => seconds < stage.seconds) ?? null;
  const from = current?.seconds ?? 0;
  const percent = next ? Math.min(100, ((seconds - from) / (next.seconds - from)) * 100) : 100;
  return {
    day, seconds, current, next, percent,
    remaining: next ? Math.max(0, next.seconds - seconds) : 0,
  };
}

export function companionAchievement(sessions: Session[], today = studyDayKey(), savedEarnedOn?: string) {
  const totals = savedStudyByDay(sessions, today);
  let earnedOn = normalizeStudyDay(savedEarnedOn);
  if (earnedOn > today) earnedOn = '';
  let previous = '';
  let consecutive = 0;
  // Search all saved history so a completed week remains earned after a break.
  for (const day of [...totals.keys()].sort()) {
    if (totals.get(day)! < STEADY_WEEK_SECONDS) continue;
    consecutive = previous && addDays(previous, 1) === day ? consecutive + 1 : 1;
    previous = day;
    if (consecutive >= STEADY_WEEK_DAYS && !earnedOn) earnedOn = day;
  }
  let streak = 0;
  let cursor = (totals.get(today) ?? 0) >= STEADY_WEEK_SECONDS ? today : addDays(today, -1);
  while ((totals.get(cursor) ?? 0) >= STEADY_WEEK_SECONDS) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return {
    earnedOn: earnedOn || null,
    streak: Math.min(STEADY_WEEK_DAYS, streak),
    todaySeconds: totals.get(today) ?? 0,
    days: Array.from({ length: STEADY_WEEK_DAYS }, (_, index) => {
      const day = addDays(today, index - STEADY_WEEK_DAYS + 1);
      const seconds = totals.get(day) ?? 0;
      return { day, seconds, completed: seconds >= STEADY_WEEK_SECONDS };
    }),
  };
}
