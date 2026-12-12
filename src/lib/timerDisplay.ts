export const TIMER_MODE_STORAGE_KEY = 'yarnew_timer_mode';
export const TIMER_TARGET_STORAGE_KEY = 'yarnew_timer_target_minutes';
export type TimerMode = 'pomodoro' | 'custom' | 'stopwatch';

export function loadSavedTimerMode(): TimerMode {
  try {
    const saved = window.localStorage.getItem(TIMER_MODE_STORAGE_KEY);
    if (saved === 'pomodoro' || saved === 'custom' || saved === 'stopwatch') return saved;
  } catch { /* Storage may be unavailable. */ }
  return 'stopwatch';
}

export function loadSavedTargetMinutes(): number {
  try {
    const saved = Number(window.localStorage.getItem(TIMER_TARGET_STORAGE_KEY));
    if (Number.isFinite(saved) && saved >= 5 && saved <= 240) return saved;
  } catch { /* Storage may be unavailable. */ }
  return 25;
}

export function timerDisplaySeconds(elapsed: number, mode: TimerMode, minutes: number): number {
  return mode === 'stopwatch' ? elapsed : Math.max(0, minutes * 60 - elapsed);
}
