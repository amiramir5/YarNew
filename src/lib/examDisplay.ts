import { toEnNum } from './jalali';

export function simulatorInteger(value: string, min: number, max: number) {
  const digits = toEnNum(value);
  if (!/^\d+$/.test(digits)) return null;
  const n = Number(digits);
  return n >= min && n <= max ? n : null;
}

export function examTicks(months: {min: number; max: number}[]) {
  const low = Math.min(0, ...months.map(m => m.min));
  const high = Math.max(0, ...months.map(m => m.max));
  const step = high <= 20 ? 5 : high <= 50 ? 10 : 25;
  const top = Math.max(step * 2, Math.ceil(high / step) * step);
  const ticks = Array.from({length: top / step + 1}, (_, i) => i * step);
  if (low < 0) ticks.unshift(Math.floor(low / 5) * 5);
  return ticks;
}
