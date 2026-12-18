import React, { useMemo, useState, useRef, useEffect } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Rows3, Plane } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_SMOOTH } from '../motion/MotionPrimitives';
import { formatPersianDate, getWeekDays, studyDayKey } from '../../lib/jalali';
import {
  JALALI_MONTHS,
  getJalaliDayNumber,
  getJalaliMonthGrid,
  getShortPersianWeekday,
  isoToJalali,
  toPersianDigits,
} from '../../utils/persian';

interface DayStatusInfo {
  activity?: boolean;
  total: number;
  completed: number;
}

interface PersianCalendarProps {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  dayStatusMap: Record<string, DayStatusInfo>;
  daysOff?: string[];
  onToggleDayOff?: (day: string) => void;
}

const WEEKDAY_HEADERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const RING_COUNT = 18;

/**
 * Planner calendar shaped like a spiral-bound study notebook.
 * Keeps the existing month/week modes and day-off interactions.
 */
export const PersianCalendar: React.FC<PersianCalendarProps> = ({
  selectedDate,
  onSelectDate,
  dayStatusMap,
  daysOff = [],
  onToggleDayOff,
}) => {
  const [menuDay, setMenuDay] = useState<string | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const held = useRef(false);
  const holdStart = useRef({ x: 0, y: 0 });
  const clearHold = () => {
    if (hold.current) clearTimeout(hold.current);
    hold.current = null;
  };
  useEffect(() => () => clearHold(), []);
  const dayActions = (day: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      clearHold();
      held.current = false;
      holdStart.current = { x: e.clientX, y: e.clientY };
      hold.current = setTimeout(() => {
        held.current = true;
        setMenuDay(day);
      }, 550);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.hypot(e.clientX - holdStart.current.x, e.clientY - holdStart.current.y) > 8) clearHold();
    },
    onPointerUp: clearHold,
    onPointerCancel: clearHold,
    onPointerLeave: clearHold,
    onContextMenu: (e: React.MouseEvent) => {
      e.preventDefault();
      clearHold();
      setMenuDay(day);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
        e.preventDefault();
        setMenuDay(day);
      }
    },
  });
  const prefersReduced = useReducedMotion();
  const todayISO = studyDayKey();
  const initialJ = isoToJalali(selectedDate);

  const [viewYear, setViewYear] = useState(initialJ.jy);
  const [viewMonth, setViewMonth] = useState(initialJ.jm);
  const [mode, setMode] = useState<'month' | 'week'>('month');

  const monthCells = useMemo(() => getJalaliMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekDates = useMemo(() => getWeekDays(selectedDate).map((d) => d.iso), [selectedDate]);
  useEffect(() => {
    setMenuDay(null);
  }, [selectedDate, viewYear, viewMonth, mode]);

  const handlePrevMonth = () => {
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const tj = isoToJalali(todayISO);
    setViewYear(tj.jy);
    setViewMonth(tj.jm);
    onSelectDate(todayISO);
  };

  const todayJ = isoToJalali(todayISO);
  const isViewingTodayMonth = viewYear === todayJ.jy && viewMonth === todayJ.jm;

  return (
    <div className="plan-notebook relative" role="group" aria-label="تقویم مطالعه">
      <div className="plan-notebook-rings" aria-hidden="true">
        {Array.from({ length: RING_COUNT }).map((_, index) => (
          <span key={index} className="plan-notebook-ring" />
        ))}
      </div>

      <div className="relative z-10 px-2.5 pb-1 pt-4 sm:px-3">
        {/* Calendar toolbar */}
        <div className="flex items-center justify-between gap-1.5 pb-2">
          <div className="flex items-center gap-1">
            {mode === 'month' && (
              <button type="button" onClick={handlePrevMonth} className="plan-calendar-nav" aria-label="ماه قبل">
                <ChevronRight className="h-4 w-4" />
              </button>
            )}

            <button
              type="button"
              onClick={handleJumpToday}
              className="plan-calendar-month-pill"
              title="رفتن به امروز"
              aria-label="رفتن به امروز"
            >
              <span>{JALALI_MONTHS[viewMonth - 1]}</span>
              <span aria-hidden="true" className="plan-calendar-divider" />
              <span className="tabular-nums">{toPersianDigits(viewYear)}</span>
            </button>

            {mode === 'month' && (
              <button type="button" onClick={handleNextMonth} className="plan-calendar-nav" aria-label="ماه بعد">
                <ChevronLeft className="h-4 w-4" />
              </button>
            )}

            {(!isViewingTodayMonth || selectedDate !== todayISO) && (
              <button type="button" onClick={handleJumpToday} className="plan-calendar-today">
                امروز
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              setViewYear(initialJ.jy);
              setViewMonth(initialJ.jm);
              setMode((m) => (m === 'month' ? 'week' : 'month'));
            }}
            className="plan-calendar-nav"
            title={mode === 'month' ? 'نمای فشرده هفتگی' : 'نمای تقویم ماهانه'}
            aria-label={mode === 'month' ? 'نمایش هفتگی' : 'نمایش ماهانه'}
          >
            {mode === 'month' ? <Rows3 className="h-4 w-4" /> : <CalendarDays className="h-4 w-4" />}
          </button>
        </div>

        {/* Calendar body */}
        <AnimatePresence mode="wait" initial={false}>
          {mode === 'month' ? (
            <motion.div
              key={`${viewYear}-${viewMonth}`}
              initial={prefersReduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_SMOOTH }}
              className="space-y-2"
            >
              <div className="grid grid-cols-7 gap-1 border-b border-[var(--border-hairline)] pb-1 text-center">
                {WEEKDAY_HEADERS.map((wd, idx) => (
                  <span
                    key={wd}
                    className={`py-0.5 text-[10.5px] font-bold ${
                      idx === 6 ? 'text-[#D95C6B] dark:text-[#F07A88]' : 'text-[var(--ink-muted)]'
                    }`}
                  >
                    {wd}
                  </span>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1">
                {monthCells.map((cell) => {
                  const isSelected = cell.iso === selectedDate;
                  const isToday = cell.iso === todayISO;
                  const status = dayStatusMap[cell.iso];
                  const hasTasks = !!status && status.total > 0;
                  const allDone = hasTasks && status.completed === status.total;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      {...dayActions(cell.iso)}
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      aria-label={`${formatPersianDate(cell.iso, 'short')}${hasTasks || status?.activity ? '، دارای فعالیت' : ''}${daysOff.includes(cell.iso) ? '، تعطیل' : ''}`}
                      onClick={() => {
                        if (held.current) {
                          held.current = false;
                          return;
                        }
                        onSelectDate(cell.iso);
                        if (!cell.inCurrentMonth) {
                          setViewYear(cell.jy);
                          setViewMonth(cell.jm);
                        }
                      }}
                      className={`plan-calendar-day relative flex h-10 flex-col items-center justify-center rounded-[13px] text-[13px] transition-all active:scale-[0.93] cursor-pointer sm:h-11 ${
                        isSelected
                          ? 'is-selected'
                          : isToday
                            ? 'is-today'
                            : cell.inCurrentMonth
                              ? cell.isFriday
                                ? 'is-friday'
                                : 'is-current'
                              : 'is-outside'
                      }`}
                    >
                      <span className="leading-none">{toPersianDigits(cell.jd)}</span>
                      {daysOff.includes(cell.iso) && (
                        <Plane size={10} className="absolute left-1 top-1" aria-label="روز تعطیل" />
                      )}
                      <span
                        className={`mt-1 h-1 w-1 rounded-full ${
                          hasTasks || status?.activity
                            ? isSelected
                              ? 'bg-[var(--plan-on-teal)]'
                              : allDone
                                ? 'bg-[#19B889]'
                                : 'bg-[var(--plan-teal)]'
                            : 'bg-transparent'
                        }`}
                      />
                    </button>
                  );
                })}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="week-strip"
              initial={prefersReduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_SMOOTH }}
              className="grid grid-cols-7 gap-1.5"
            >
              {weekDates.map((iso) => {
                const active = iso === selectedDate;
                const isToday = iso === todayISO;
                const status = dayStatusMap[iso];
                const hasTasks = !!status && status.total > 0;
                const allDone = hasTasks && status.completed === status.total;

                return (
                  <button
                    key={iso}
                    type="button"
                    {...dayActions(iso)}
                    aria-pressed={active}
                    aria-current={isToday ? 'date' : undefined}
                    onClick={() => {
                      if (held.current) {
                        held.current = false;
                        return;
                      }
                      const d = isoToJalali(iso);
                      setViewYear(d.jy);
                      setViewMonth(d.jm);
                      onSelectDate(iso);
                    }}
                    className={`plan-calendar-weekday flex min-h-[58px] flex-col items-center justify-center rounded-[13px] px-1 py-2 transition-all active:scale-[0.95] cursor-pointer ${
                      active ? 'is-selected' : isToday ? 'is-today' : 'is-current'
                    }`}
                  >
                    <span className="text-[10.5px] font-semibold">
                      {daysOff.includes(iso) && <Plane size={10} className="inline" aria-label="روز تعطیل" />}
                      {getShortPersianWeekday(iso)}
                    </span>
                    <span className="mt-0.5 text-sm font-extrabold leading-none">{getJalaliDayNumber(iso)}</span>
                    <span
                      className={`mt-1 h-1.5 w-1.5 rounded-full ${
                        hasTasks || status?.activity
                          ? active
                            ? 'bg-[var(--plan-on-teal)]'
                            : allDone
                              ? 'bg-[#19B889]'
                              : 'bg-[var(--plan-teal)]'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>

        <div
          className="mt-2 flex min-h-9 items-center justify-between gap-2 border-t border-dashed border-[var(--border-hairline)] px-0.5 pb-1 pt-2 text-[11px]"
          role="group"
          aria-label="تعطیلی روز انتخاب‌شده"
        >
          <span className="font-semibold tabular-nums text-[var(--plan-ink)]" aria-live="polite">
            {formatPersianDate(menuDay || selectedDate, 'short')}
            {daysOff.includes(menuDay || selectedDate) && (
              <span className="font-normal text-[var(--ink-muted)]"> · تعطیل</span>
            )}
          </span>

          {onToggleDayOff &&
            (menuDay ? (
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  className="plan-calendar-link"
                  onClick={() => {
                    onToggleDayOff(menuDay);
                    setMenuDay(null);
                  }}
                >
                  {daysOff.includes(menuDay) ? 'حذف تعطیلی' : 'ثبت روز تعطیل'}
                </button>
                <button type="button" className="plan-calendar-link is-muted" onClick={() => setMenuDay(null)}>
                  بستن
                </button>
              </span>
            ) : (
              <button type="button" className="plan-calendar-link" onClick={() => setMenuDay(selectedDate)}>
                <Plane size={14} />
                تنظیم تعطیلی
              </button>
            ))}
        </div>
      </div>
    </div>
  );
};
