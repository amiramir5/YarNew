/**
 * Pure helpers for the timed exam simulator. Keeping countdown math and
 * persistence validation here makes reload/background-tab recovery testable.
 */
export interface SimulatorPersistedState {
  ids?: {exam:string;session:string};
  sheet?: Sheet;
  subject: string;
  questionCount: number;
  allocatedMinutes: number;
  startedAt: number;
  deadlineAt: number;
  correct: number;
  wrong: number;
}

export interface Sheet { flags?: number[]; key: string; answers: number[]; milliseconds: number[]; index: number; since: number }

export function sheetBreakdown(sheet:Sheet){
  return [0,1,2].map(i=>{
    const start=Math.floor(i*sheet.key.length/3),end=Math.floor((i+1)*sheet.key.length/3);
    return {...scoreSheet({...sheet,key:sheet.key.slice(start,end),answers:sheet.answers.slice(start,end)}),seconds:Math.round(sheet.milliseconds.slice(start,end).reduce((a,b)=>a+b,0)/1000)};
  });
}

export function createSheet(key: string, since: number): Sheet {
  return {key, answers:Array(key.length).fill(0), milliseconds:Array(key.length).fill(0), index:0, since};
}

export function stepSheet(sheet: Sheet, index: number, now: number, answer?: number): Sheet {
  const milliseconds = [...sheet.milliseconds];
  const answers = [...sheet.answers];
  milliseconds[sheet.index] += Math.max(0, now - sheet.since);
  if (answer !== undefined) answers[sheet.index] = answer;
  return {...sheet, index, milliseconds, answers, since:Math.max(now,sheet.since)};
}

export function scoreSheet({answers,key}: Sheet) {
  const correct = answers.filter((a,i)=>a===Number(key[i])).length;
  const blank = answers.filter(a=>!a).length;
  return {correct,blank,wrong:answers.length-blank-correct};
}

export function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(num)));
}

export function normalizeSimulatorCounts(
  questionCount: number,
  correct: number,
  wrong: number
): { correct: number; wrong: number; blank: number } {
  const total = clampInt(questionCount, 1, 1000, 30);
  const safeCorrect = clampInt(correct, 0, total, 0);
  const safeWrong = clampInt(wrong, 0, total - safeCorrect, 0);
  return {
    correct: safeCorrect,
    wrong: safeWrong,
    blank: Math.max(0, total - safeCorrect - safeWrong),
  };
}

export function simulatorRemainingSeconds(deadlineAt: number, now = Date.now()): number {
  if (!Number.isFinite(deadlineAt)) return 0;
  return Math.max(0, Math.ceil((deadlineAt - now) / 1000));
}

export function simulatorElapsedSeconds(
  deadlineAt: number,
  totalSeconds: number,
  now = Date.now()
): number {
  return Math.max(0, Math.min(totalSeconds, totalSeconds - simulatorRemainingSeconds(deadlineAt, now)));
}

export function sanitizeSimulatorState(raw: unknown): SimulatorPersistedState | null {
  if (!raw || typeof raw !== 'object') return null;
  const source = raw as Record<string, unknown>;
  const subject = typeof source.subject === 'string' ? source.subject.trim() : '';
  const startedAt = Number(source.startedAt);
  const deadlineAt = Number(source.deadlineAt);
  if (!subject || !Number.isFinite(startedAt) || !Number.isFinite(deadlineAt)) return null;
  if (deadlineAt <= startedAt) return null;

  const questionCount = clampInt(source.questionCount, 5, 100, 30);
  const allocatedMinutes = clampInt(source.allocatedMinutes, 1, 240, 35);
  const sheet = source.sheet as Sheet | undefined;
  const ids = source.ids as SimulatorPersistedState['ids'];
  if (sheet && (typeof sheet.key !== 'string' || sheet.key.length !== questionCount || !/^[1-4]+$/.test(sheet.key)
    || !Array.isArray(sheet.answers) || !Array.isArray(sheet.milliseconds))) return null;
  const counts = normalizeSimulatorCounts(
    questionCount,
    Number(source.correct),
    Number(source.wrong)
  );
  return {
    ...(typeof ids?.exam === 'string' && ids.exam && typeof ids.session === 'string' && ids.session ? {ids} : {}),
    ...(sheet ? {sheet:{key:sheet.key, since:clampInt(sheet.since,startedAt,deadlineAt), index:clampInt(sheet.index,0,questionCount-1),
      answers:Array.from(sheet.key,(_,i)=>clampInt(sheet.answers[i],0,4)),
      ...(Array.isArray(sheet.flags)?{flags:[...new Set(sheet.flags.filter(n=>Number.isInteger(n)&&n>=0&&n<questionCount))]}:{}),
      milliseconds:Array.from(sheet.key,(_,i)=>clampInt(sheet.milliseconds[i],0,deadlineAt-startedAt))}} : {}),
    subject,
    questionCount,
    allocatedMinutes,
    startedAt,
    deadlineAt,
    correct: counts.correct,
    wrong: counts.wrong,
  };
}
