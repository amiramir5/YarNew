/** Wall time includes time spent asleep; never subtract accrued study time. */
export function timerElapsedMs(accumulated: number, startedAt: number, now: number, limit = Infinity): number {
  const accrued = Number.isFinite(accumulated) ? Math.max(0, accumulated) : 0;
  const delta = Number.isFinite(now) && Number.isFinite(startedAt) ? Math.max(0, now - startedAt) : 0;
  return Math.min(Math.max(limit, accrued), accrued + delta);
}
