/**
 * Pure helpers for the timed exam simulator. Keeping countdown math and
 * persistence validation here makes reload/background-tab recovery testable.
 */
export interface SimulatorPersistedState {
  subject: string;
  questionCount: number;
  allocatedMinutes: number;
  startedAt: number;
  deadlineAt: number;
  correct: number;
  wrong: number;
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
  const counts = normalizeSimulatorCounts(
    questionCount,
    Number(source.correct),
    Number(source.wrong)
  );
  return {
    subject,
    questionCount,
    allocatedMinutes,
    startedAt,
    deadlineAt,
    correct: counts.correct,
    wrong: counts.wrong,
  };
}
