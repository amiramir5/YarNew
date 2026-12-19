import { useSyncExternalStore } from 'react';

/**
 * Tiny external store for the live elapsed seconds of the study timer.
 *
 * The per-second interval used to call `setElapsedSeconds` in App, which
 * re-rendered the entire component tree (including Recharts charts and
 * Motion wrappers) every second while a session was running. That constant
 * re-render caused chart data arrays to be rebuilt each tick and the CSS
 * chart animations to replay — the "jumping" charts on Home/Stats/Monthly.
 *
 * Now the interval writes here instead, and only the components that actually
 * display the live clock subscribe via `useLiveTimerSeconds()`.
 */
let liveSeconds = 0;
const listeners = new Set<() => void>();

export function setLiveTimerSeconds(value: number): void {
  const next = Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  if (next === liveSeconds) return;
  liveSeconds = next;
  listeners.forEach((listener) => listener());
}

export function getLiveTimerSeconds(): number {
  return liveSeconds;
}

export function subscribeLiveTimer(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useLiveTimerSeconds(): number {
  return useSyncExternalStore(subscribeLiveTimer, getLiveTimerSeconds, getLiveTimerSeconds);
}
