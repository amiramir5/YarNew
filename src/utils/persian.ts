const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

/**
 * Convert Latin digits to Persian digits cleanly.
 */
export function toPersianDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)] ?? d);
}

/**
 * Convert Persian/Arabic digits back to Latin digits for parsing.
 */
export function toEnglishDigits(input: string): string {
  return input
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

/**
 * Format a number with Persian thousands separators and digits.
 */
export function formatPersianNumber(value: number): string {
  try {
    return new Intl.NumberFormat('fa-IR').format(value);
  } catch {
    return toPersianDigits(value);
  }
}

/**
 * Return local YYYY-MM-DD string for a Date object (with optional day offset).
 */
export function getDateISO(offsetDays = 0): string {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Parse YYYY-MM-DD safely in local noon time to avoid timezone drift.
 */
export function parseDateISO(dateISO: string): Date {
  const [y, m, d] = dateISO.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

/**
 * Exact Gregorian -> Jalali conversion (Borkowski algorithm).
 */
export function gregorianToJalali(gy: number, gm: number, gd: number): { jy: number; jm: number; jd: number } {
  const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy: number;
  if (gy > 1600) {
    jy = 979;
    gy -= 1600;
  } else {
    jy = 0;
    gy -= 621;
  }
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) -
    80 +
    gd +
    g_d_m[gm - 1];
  jy += 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}

/**
 * Exact Jalali -> Gregorian conversion.
 */
export function jalaliToGregorian(jy: number, jm: number, jd: number): { gy: number; gm: number; gd: number } {
  let gy: number;
  if (jy > 979) {
    gy = 1600;
    jy -= 979;
  } else {
    gy = 621;
  }
  let days =
    365 * jy +
    Math.floor(jy / 33) * 8 +
    Math.floor(((jy % 33) + 3) / 4) +
    78 +
    jd +
    (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  gy += 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const sal_a = [
    0,
    31,
    (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ];
  let gm = 0;
  for (gm = 1; gm <= 12; gm++) {
    const v = sal_a[gm];
    if (gd <= v) break;
    gd -= v;
  }
  return { gy, gm, gd };
}

export function isoToJalali(dateISO: string): { jy: number; jm: number; jd: number } {
  const [y, m, d] = dateISO.split('-').map(Number);
  return gregorianToJalali(y || 2026, m || 1, d || 1);
}

export function isJalaliLeapYear(jy: number): boolean {
  // Check if Esfand 30 rolls over to Farvardin 1 of jy+1 via exact conversion
  const esfand30 = jalaliToGregorian(jy, 12, 30);
  const back = gregorianToJalali(esfand30.gy, esfand30.gm, esfand30.gd);
  return back.jy === jy && back.jm === 12 && back.jd === 30;
}

export function getJalaliMonthLength(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

export function jalaliToISO(jy: number, jm: number, jd: number): string {
  const maxDay = getJalaliMonthLength(jy, jm);
  const safeDay = Math.max(1, Math.min(maxDay, jd));
  const { gy, gm, gd } = jalaliToGregorian(jy, jm, safeDay);
  return `${gy}-${String(gm).padStart(2, '0')}-${String(gd).padStart(2, '0')}`;
}

export interface JalaliCalendarCell {
  iso: string;
  jy: number;
  jm: number;
  jd: number;
  inCurrentMonth: boolean;
  isFriday: boolean;
}

/**
 * Generate a 35- or 42-cell Persian calendar grid (Sat=col 0 .. Fri=col 6)
 * for a given Jalali year and 1-based month.
 */
export function getJalaliMonthGrid(jy: number, jm: number): JalaliCalendarCell[] {
  const daysInMonth = getJalaliMonthLength(jy, jm);
  const firstISO = jalaliToISO(jy, jm, 1);
  const firstDate = parseDateISO(firstISO);
  // JS getDay(): 0=Sun..6=Sat -> Persian col: Sat=0, Sun=1, ..., Fri=6
  const startOffset = (firstDate.getDay() + 1) % 7;

  const prevMonth = jm === 1 ? 12 : jm - 1;
  const prevYear = jm === 1 ? jy - 1 : jy;
  const prevMonthLen = getJalaliMonthLength(prevYear, prevMonth);

  const nextMonth = jm === 12 ? 1 : jm + 1;
  const nextYear = jm === 12 ? jy + 1 : jy;

  const totalCells = startOffset + daysInMonth > 35 ? 42 : 35;
  const cells: JalaliCalendarCell[] = [];

  for (let i = 0; i < totalCells; i++) {
    const isFriday = i % 7 === 6;
    if (i < startOffset) {
      const jd = prevMonthLen - startOffset + i + 1;
      cells.push({
        iso: jalaliToISO(prevYear, prevMonth, jd),
        jy: prevYear,
        jm: prevMonth,
        jd,
        inCurrentMonth: false,
        isFriday,
      });
    } else if (i < startOffset + daysInMonth) {
      const jd = i - startOffset + 1;
      cells.push({
        iso: jalaliToISO(jy, jm, jd),
        jy,
        jm,
        jd,
        inCurrentMonth: true,
        isFriday,
      });
    } else {
      const jd = i - (startOffset + daysInMonth) + 1;
      cells.push({
        iso: jalaliToISO(nextYear, nextMonth, jd),
        jy: nextYear,
        jm: nextMonth,
        jd,
        inCurrentMonth: false,
        isFriday,
      });
    }
  }

  return cells;
}

const PERSIAN_WEEKDAYS_LONG = [
  'یکشنبه',
  'دوشنبه',
  'سه‌شنبه',
  'چهارشنبه',
  'پنجشنبه',
  'جمعه',
  'شنبه',
];

/**
 * Return 0-based Persian weekday index (0 = شنبه ... 6 = جمعه).
 */
export function getPersianWeekdayIndex(dateInput: Date | string): number {
  const date = typeof dateInput === 'string' ? parseDateISO(dateInput) : dateInput;
  return (date.getDay() + 1) % 7;
}

/**
 * Format a Gregorian Date or YYYY-MM-DD ISO string into an exact Persian Jalali date.
 * Uses deterministic Jalali calendar math + exact local weekday to prevent browser ICU drift.
 */
export function formatJalaliDate(
  dateInput: Date | string,
  options: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'long' }
): string {
  const date = typeof dateInput === 'string' ? parseDateISO(dateInput) : dateInput;
  const j = gregorianToJalali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  const weekdayName = PERSIAN_WEEKDAYS_LONG[date.getDay()] ?? '';
  const dayStr = toPersianDigits(j.jd);
  const monthName = JALALI_MONTHS[j.jm - 1] ?? '';
  const yearStr = toPersianDigits(j.jy);

  const parts: string[] = [];
  if (options.weekday) parts.push(weekdayName);
  if (options.day) parts.push(dayStr);
  if (options.month) parts.push(monthName);
  if (options.year) parts.push(yearStr);

  if (parts.length > 0) {
    return parts.join(' ');
  }

  return `${dayStr} ${monthName} ${yearStr}`;
}

/**
 * Short Persian weekday label (شنبه، یک، دو، سه، چهار، پنج، جمعه)
 */
export function getShortPersianWeekday(dateInput: Date | string): string {
  const date = typeof dateInput === 'string' ? parseDateISO(dateInput) : dateInput;
  const day = date.getDay(); // 0=Sun..6=Sat
  const map: Record<number, string> = {
    6: 'شنبه',
    0: 'یک',
    1: 'دو',
    2: 'سه',
    3: 'چهار',
    4: 'پنج',
    5: 'جمعه',
  };
  return map[day] ?? 'روز';
}

export function getJalaliDayNumber(dateInput: Date | string): string {
  return formatJalaliDate(dateInput, { day: 'numeric' });
}

export function getJalaliMonthYear(dateInput: Date | string): string {
  return formatJalaliDate(dateInput, { month: 'long', year: 'numeric' });
}

/**
 * Calculate days remaining from today until target ISO date.
 */
export function calculateDaysRemaining(targetDateISO: string): number {
  const today = parseDateISO(getDateISO(0));
  const target = parseDateISO(targetDateISO);
  const diffMs = target.getTime() - today.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

/**
 * Determine whether a task for a date is done, in-progress, or remaining.
 */
export function getTaskTemporalState(
  completed: boolean,
  dateISO: string,
  startTime: string,
  endTime: string
): 'completed' | 'active' | 'upcoming' {
  if (completed) return 'completed';
  const today = getDateISO(0);
  if (dateISO !== today) return 'upcoming';

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const startMin = (sh || 0) * 60 + (sm || 0);
  const endMin = (eh || 0) * 60 + (em || 0);

  if (nowMinutes >= startMin && nowMinutes <= endMin) {
    return 'active';
  }
  return 'upcoming';
}

/**
 * Format duration in minutes to clean Persian form.
 */
export function formatStudyDuration(minutes: number, compact = false): string {
  const safeMin = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safeMin / 60);
  const rem = safeMin % 60;

  if (compact) {
    if (safeMin < 60) {
      return `${toPersianDigits(safeMin)} دقیقه`;
    }
    const decimalHours = (safeMin / 60).toFixed(1).replace(/\.0$/, '');
    return `${toPersianDigits(decimalHours)} ساعت`;
  }

  if (hours === 0) return `${toPersianDigits(rem)} دقیقه`;
  if (rem === 0) return `${toPersianDigits(hours)} ساعت`;
  return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(rem)} دقیقه`;
}

/**
 * Format seconds into MM:SS or HH:MM:SS in Persian digits.
 */
export function formatTimerClock(totalSeconds: number, forceHours = false): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  if (hrs > 0 || forceHours) {
    return toPersianDigits(`${pad(hrs)}:${pad(mins)}:${pad(secs)}`);
  }
  return toPersianDigits(`${pad(mins)}:${pad(secs)}`);
}

/**
 * Iranian Konkur official negative-marking percentage formula:
 * ((3 * correct - incorrect) / (3 * total)) * 100
 */
export function calculateKonkurPercentage(
  correct: number,
  incorrect: number,
  total: number
): number {
  if (total <= 0) return 0;
  const raw = ((3 * correct - incorrect) / (3 * total)) * 100;
  return Math.round(raw * 10) / 10;
}

/**
 * Accuracy percentage out of answered questions.
 */
export function calculateAccuracy(correct: number, incorrect: number): number {
  const answered = correct + incorrect;
  if (answered <= 0) return 0;
  return Math.round((correct / answered) * 100);
}

/**
 * Leitner box interval in days.
 */
export function getLeitnerIntervalDays(box: 1 | 2 | 3 | 4 | 5): number {
  const intervals: Record<number, number> = {
    1: 1,
    2: 3,
    3: 7,
    4: 15,
    5: 30,
  };
  return intervals[box] ?? 1;
}

/**
 * Return days until review (negative means overdue, 0 means today).
 */
export function getDaysUntil(dateISO: string): number {
  const today = parseDateISO(getDateISO(0));
  const target = parseDateISO(dateISO);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

/**
 * Build a 7-day Persian week array starting from the most recent Saturday (شنبه)
 * relative to today, ensuring today is always included.
 */
export function getCurrentPersianWeekDates(): string[] {
  const today = parseDateISO(getDateISO(0));
  const day = today.getDay(); // 0=Sun, 6=Sat
  const offsetFromSat = (day + 1) % 7; // Sat->0, Sun->1, ..., Fri->6
  const dates: string[] = [];
  for (let i = 0; i < 7; i++) {
    dates.push(getDateISO(i - offsetFromSat));
  }
  return dates;
}
