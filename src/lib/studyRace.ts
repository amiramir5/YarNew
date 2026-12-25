import type { Session } from '../types';

const minimum = 8 * 3600;
const goal = 10 * 3600;
type Entry = Pick<Session, 'seconds' | 'created_at'>;
export type Result = 'me' | 'partner' | 'loss' | 'tie' | 'pull';

// Sessions are stamped when saved. Estimate the crossing inside the session,
// ignoring any study after that session, even if the other player catches up.
export function finishTime(entries: Entry[], total: number, anchor: number) {
  if (total < goal) return Infinity;
  let sum = 0;
  for (const entry of [...entries].sort((a,b) => a.created_at - b.created_at)) {
    sum += entry.seconds;
    if (sum >= goal) return entry.created_at - (sum - goal) * 1000;
  }
  return anchor - (total - goal) * 1000;
}

export function studyRace(a: number, b: number, remaining: number, first: number, second: number): Result {
  if (a >= goal || b >= goal) {
    if (a < goal) return 'partner';
    if (b < goal) return 'me';
    return first === second ? 'tie' : first < second ? 'me' : 'partner';
  }
  if (Math.max(a,b) < minimum) return remaining <= 0 ? 'loss' : 'pull';
  if (Math.abs(a-b) > remaining) return a > b ? 'me' : 'partner';
  return remaining <= 0 ? 'tie' : 'pull';
}
