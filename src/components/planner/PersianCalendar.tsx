import React, { useMemo, useState, useRef, useEffect } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Rows3 } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_SMOOTH } from '../motion/MotionPrimitives';
import { formatPersianDate, getWeekDays, studyDayKey } from '../../lib/jalali';
import { playSound } from '../../lib/audio';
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
  min?: string;
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  dayStatusMap: Record<string, DayStatusInfo>;
  daysOff?: string[];
  onToggleDayOff?: (day: string) => void;
  soundEnabled?: boolean;
}

const WEEKDAY_HEADERS = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];
const RING_COUNT = 18;

/**
 * Planner calendar shaped like a spiral-bound study notebook.
 * Keeps the existing month/week modes and day-off interactions.
 */
export const PersianCalendar: React.FC<PersianCalendarProps> = ({
  min,
  selectedDate,
  onSelectDate,
  dayStatusMap,
  daysOff = [],
  onToggleDayOff,
  soundEnabled = true,
}) => {
  const playTap = () => playSound('tap', soundEnabled);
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
    playTap();
    if (viewMonth === 1) {
      setViewMonth(12);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    playTap();
    if (viewMonth === 12) {
      setViewMonth(1);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    playTap();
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
        <svg className="plan-notebook-ring-defs" width="0" height="0" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="plan-ring-metal" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" style={{ stopColor: 'var(--plan-ring-1)' }} />
              <stop offset="30%" style={{ stopColor: 'var(--plan-ring-2)' }} />
              <stop offset="58%" style={{ stopColor: 'var(--plan-ring-3)' }} />
              <stop offset="100%" style={{ stopColor: 'var(--plan-ring-4)' }} />
            </linearGradient>
          </defs>
        </svg>
        {Array.from({ length: RING_COUNT }).map((_, index) => (
          <svg
            key={index}
            className="plan-notebook-ring"
            viewBox="0 0 18 42"
            aria-hidden="true"
            focusable="false"
          >
            <path
              d="M4.6 40.5 C2.7 35.5 2.2 27.5 3.6 19.5 C4.6 12.5 6.5 5.8 9 5.8 C11.5 5.8 13.4 12.5 14.4 19.5 C15.8 27.5 15.3 35.5 13.4 40.5"
              fill="none"
              stroke="url(#plan-ring-metal)"
              strokeWidth="2.7"
              strokeLinecap="round"
            />
            <path
              d="M7 39.5 C5.7 34.5 5.3 27.5 6.3 20.5 C6.9 15.5 8 10 9 10 C10 10 11.1 15.5 11.7 20.5 C12.7 27.5 12.3 34.5 11 39.5"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.48"
              strokeWidth="0.9"
              strokeLinecap="round"
            />
            <path
              d="M12.1 38.8 C13.2 33.5 13.6 26.5 12.7 19.8"
              fill="none"
              stroke="#1f2930"
              strokeOpacity="0.3"
              strokeWidth="0.7"
              strokeLinecap="round"
            />
          </svg>
        ))}
      </div>

      <div className="plan-notebook-holes" aria-hidden="true">
        {Array.from({ length: RING_COUNT }).map((_, index) => (
          <span key={index} className="plan-notebook-hole" />
        ))}
      </div>

      <div className="plan-notebook-body relative z-10 px-2.5 pb-1 pt-4 sm:px-3">
        {/* Calendar toolbar */}
        <div className="plan-calendar-toolbar flex items-center justify-between gap-1.5 pb-2">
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
              playTap();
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
              <div className="plan-calendar-weekdays grid grid-cols-7 gap-1 pb-1 text-center">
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

              <div className="plan-calendar-grid grid grid-cols-7 gap-1">
                {monthCells.map((cell) => {
                  const isSelected = cell.iso === selectedDate;
                  const isToday = cell.iso === todayISO;
                  const status = dayStatusMap[cell.iso];
                  const hasTasks = !!status && status.total > 0;

                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      disabled={!!min && cell.iso < min}
                      {...(onToggleDayOff ? dayActions(cell.iso) : {})}
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      aria-label={`${formatPersianDate(cell.iso, 'short')}${hasTasks || status?.activity ? '، دارای فعالیت' : ''}${daysOff.includes(cell.iso) ? '، تعطیل' : ''}`}
                      onClick={() => {
                        if (held.current) {
                          held.current = false;
                          return;
                        }
                        playTap();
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
                      }${daysOff.includes(cell.iso) && cell.inCurrentMonth ? ' is-off' : ''}`}
                    >
                      <span className="leading-none">{toPersianDigits(cell.jd)}</span>
                      {daysOff.includes(cell.iso) && (
                        <span className="plan-calendar-off-badge" aria-label="روز تعطیل" title="روز تعطیل" />
                      )}
                      <span
                        className={`mt-1 h-1 w-1 rounded-full ${
                          hasTasks || status?.activity
                            ? isSelected
                              ? 'bg-[var(--plan-on-accent)]'
                              : 'bg-[var(--plan-accent)]'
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

                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={!!min && iso < min}
                    {...(onToggleDayOff ? dayActions(iso) : {})}
                    aria-pressed={active}
                    aria-current={isToday ? 'date' : undefined}
                    onClick={() => {
                      if (held.current) {
                        held.current = false;
                        return;
                      }
                      playTap();
                      const d = isoToJalali(iso);
                      setViewYear(d.jy);
                      setViewMonth(d.jm);
                      onSelectDate(iso);
                    }}
                    className={`plan-calendar-weekday flex min-h-[58px] flex-col items-center justify-center rounded-[13px] px-1 py-2 transition-all active:scale-[0.95] cursor-pointer ${
                      active ? 'is-selected' : isToday ? 'is-today' : 'is-current'
                    }`}
                  >
                    <span className="flex items-center gap-0.5 text-[10.5px] font-semibold">
                      {getShortPersianWeekday(iso)}
                      {daysOff.includes(iso) && (
                        <span className="plan-calendar-off-badge" aria-label="روز تعطیل" title="روز تعطیل" />
                      )}
                    </span>
                    <span className="mt-0.5 text-sm font-extrabold leading-none">{getJalaliDayNumber(iso)}</span>
                    <span
                      className={`mt-1 h-1.5 w-1.5 rounded-full ${
                        hasTasks || status?.activity
                          ? active
                            ? 'bg-[var(--plan-on-accent)]'
                            : 'bg-[var(--plan-accent)]'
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
          className="plan-calendar-foot mt-2 flex min-h-9 items-center justify-between gap-2 px-0.5 pb-1 pt-2 text-[11px]"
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
                    playTap();
                    onToggleDayOff(menuDay);
                    setMenuDay(null);
                  }}
                >
                  {daysOff.includes(menuDay) ? 'حذف تعطیلی' : 'ثبت روز تعطیل'}
                </button>
                <button type="button" className="plan-calendar-link is-muted" onClick={() => {
                  playTap();
                  setMenuDay(null);
                }}>
                  بستن
                </button>
              </span>
            ) : (
              <button type="button" className="plan-calendar-link" onClick={() => {
                playTap();
                onToggleDayOff(selectedDate);
              }}>
                {daysOff.includes(selectedDate) ? 'حذف تعطیلی' : 'ثبت تعطیلی'}
              </button>
            ))}
        </div>
      </div>
    </div>
  );
};
