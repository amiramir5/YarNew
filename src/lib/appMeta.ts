export const APP_VERSION = '2.0.0';

export function getBuildTime(): string {
  try {
    // Injected by Vite `define` at build time; absent in plain tsx runs.
    if (typeof __BUILD_TIME__ !== 'undefined') return __BUILD_TIME__;
  } catch {
    // ignore
  }
  return '';
}
