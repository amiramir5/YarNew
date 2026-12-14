import React, { useMemo, useState, useRef, useEffect } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Rows3, Plane } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_SMOOTH } from '../motion/MotionPrimitives';
import {
  JALALI_MONTHS,
  getCurrentPersianWeekDates,
  getDateISO,
  getJalaliDayNumber,
  getJalaliMonthGrid,
  getShortPersianWeekday,
  isoToJalali,
  toPersianDigits,
} from '../../utils/persian';

interface DayStatusInfo {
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

/**
 * Minimal, tactile Persian Jalali calendar shaped like a modern desk/wall calendar.
 * Supports full monthly calendar view (default) and compact weekly view toggle.
 */
export const PersianCalendar: React.FC<PersianCalendarProps> = ({
  selectedDate,
  onSelectDate,
  dayStatusMap,
  daysOff = [], onToggleDayOff,
}) => {
  const [menuDay,setMenuDay]=useState<string | null>(null);
  const hold=useRef<ReturnType<typeof setTimeout> | null>(null);
  const held=useRef(false);
  const holdStart=useRef({x:0,y:0});
  const clearHold=()=>{if(hold.current)clearTimeout(hold.current);hold.current=null;};
  useEffect(()=>()=>clearHold(),[]);
  const dayActions=(day:string)=>({
    onPointerDown:(e:React.PointerEvent)=>{if(e.button!==0)return;clearHold();held.current=false;holdStart.current={x:e.clientX,y:e.clientY};hold.current=setTimeout(()=>{held.current=true;setMenuDay(day);},550);},
    onPointerMove:(e:React.PointerEvent)=>{if(Math.hypot(e.clientX-holdStart.current.x,e.clientY-holdStart.current.y)>8)clearHold();},
    onPointerUp:clearHold,onPointerCancel:clearHold,onPointerLeave:clearHold,
    onContextMenu:(e:React.MouseEvent)=>{e.preventDefault();clearHold();setMenuDay(day);},
    onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='ContextMenu' || (e.shiftKey && e.key==='F10')){e.preventDefault();setMenuDay(day);}},
  });
  const prefersReduced = useReducedMotion();
  const todayISO = getDateISO(0);
  const initialJ = isoToJalali(selectedDate);

  const [viewYear, setViewYear] = useState(initialJ.jy);
  const [viewMonth, setViewMonth] = useState(initialJ.jm);
  const [mode, setMode] = useState<'month' | 'week'>('month');

  const monthCells = useMemo(() => getJalaliMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekDates = useMemo(() => getCurrentPersianWeekDates(), []);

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
    <div className="rounded-2xl overflow-hidden border border-[#DDE2F0] dark:border-[var(--border-hairline)] bg-white dark:bg-[var(--bg-surface)] shadow-[0_2px_10px_-3px_rgba(23,33,74,0.06)] dark:shadow-[0_6px_18px_-6px_rgba(0,0,0,0.4)]">
      {/* Printed Desk-Calendar Top Header Bar */}
      <div className="relative overflow-hidden bg-gradient-to-b from-[var(--accent-soft)] via-[var(--accent-soft)]/55 to-white dark:from-[var(--bg-subtle)] dark:via-[var(--bg-surface)] dark:to-[var(--bg-surface)] border-b border-dashed border-[var(--accent)]/25 dark:border-[var(--border-strong)] px-3.5 pt-3.5 pb-2.5 flex items-center justify-between gap-2">
        {/* Bound top spine ribbon like a printed tear-off desk calendar */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 inset-x-0 h-[4px]"
          style={{
            backgroundImage: 'linear-gradient(to left, var(--accent), var(--accent-gradient-end))',
          }}
        />

        {/* Subtle printed cardstock micro-pattern */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 yar-dot-texture opacity-45 dark:opacity-30 [mask-image:linear-gradient(to_bottom,rgba(0,0,0,0.75),transparent)]"
        />

        {/* Month + Year Printed Title & Navigation */}
        <div className="relative z-10 flex items-center gap-1.5">
          {mode === 'month' && (
            <button
              type="button"
              onClick={handlePrevMonth}
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/75 dark:bg-[var(--bg-subtle)] border border-[#DCE2F3]/80 dark:border-[var(--border-strong)] text-[#4C5578] dark:text-[#B4BDD9] hover:bg-white dark:hover:bg-[var(--bg-hover)] hover:text-[var(--accent-ink)] active:scale-90 transition-all cursor-pointer shadow-[0_1px_2px_rgba(23,33,74,0.04)]"
              aria-label="ماه قبل"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-2 px-1.5">
            <span className="text-[14.5px] font-black tracking-tight text-[#171B36] dark:text-[#F3F4FC]">
              {JALALI_MONTHS[viewMonth - 1]}
            </span>
            <span
              aria-hidden="true"
              className="w-px h-3.5 bg-[var(--accent)]/30 dark:bg-[var(--border-strong)]"
            />
            <span className="text-[11.5px] font-bold tabular-nums px-1.5 py-0.5 rounded-md bg-white/80 dark:bg-[var(--bg-subtle)] border border-[#DCE2F3]/80 dark:border-[var(--border-strong)] text-[var(--accent-ink)]">
              {toPersianDigits(viewYear)}
            </span>
          </div>

          {mode === 'month' && (
            <button
              type="button"
              onClick={handleNextMonth}
              className="w-7 h-7 rounded-lg flex items-center justify-center bg-white/75 dark:bg-[var(--bg-subtle)] border border-[#DCE2F3]/80 dark:border-[var(--border-strong)] text-[#4C5578] dark:text-[#B4BDD9] hover:bg-white dark:hover:bg-[var(--bg-hover)] hover:text-[var(--accent-ink)] active:scale-90 transition-all cursor-pointer shadow-[0_1px_2px_rgba(23,33,74,0.04)]"
              aria-label="ماه بعد"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Right Actions: Today jump + Compact Week/Month Toggle */}
        <div className="relative z-10 flex items-center gap-1.5">
          {(!isViewingTodayMonth || selectedDate !== todayISO) && (
            <button
              type="button"
              onClick={handleJumpToday}
              className="h-7 px-2.5 rounded-lg bg-white/90 dark:bg-[var(--bg-subtle)] border border-[var(--accent)]/25 dark:border-[var(--border-strong)] text-[11px] font-bold text-[var(--accent-ink)] hover:bg-white dark:hover:bg-[var(--bg-hover)] active:scale-95 transition-all cursor-pointer shadow-[0_1px_2px_rgba(23,33,74,0.04)]"
            >
              امروز
            </button>
          )}

          <button
            type="button"
            onClick={() => setMode((m) => (m === 'month' ? 'week' : 'month'))}
            className="h-7 px-2.5 rounded-lg bg-white/85 dark:bg-[var(--bg-subtle)] border border-[#DCE2F5] dark:border-[var(--border-strong)] text-[11px] font-semibold text-[#4E5678] dark:text-[#B5BED8] hover:text-[var(--accent-ink)] active:scale-95 transition-all inline-flex items-center gap-1 cursor-pointer shadow-[0_1px_2px_rgba(23,33,74,0.04)]"
            title={mode === 'month' ? 'نمای فشرده هفتگی' : 'نمای تقویم ماهانه'}
          >
            {mode === 'month' ? (
              <>
                <Rows3 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">هفتگی</span>
              </>
            ) : (
              <>
                <CalendarDays className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ماهانه</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Calendar Body */}
      <div className="p-2.5 sm:p-3">
        {menuDay && onToggleDayOff && <div className="mb-3 rounded-xl yar-surface p-3 flex flex-wrap items-center gap-3" role="group" aria-label="تعطیلی روز انتخاب‌شده"><span className="text-xs">{toPersianDigits(menuDay)}</span><button type="button" onClick={()=>{onToggleDayOff(menuDay);setMenuDay(null);}} className="neu-btn-primary px-3 py-2 rounded-lg text-xs flex gap-2 items-center"><Plane size={16}/>{daysOff.includes(menuDay)?'حذف تعطیلی':'ثبت روز تعطیل'}</button><button type="button" onClick={()=>setMenuDay(null)} className="text-xs p-2">بستن</button></div>}
        <AnimatePresence mode="wait" initial={false}>
          {mode === 'month' ? (
            <motion.div
              key={`${viewYear}-${viewMonth}`}
              initial={prefersReduced ? false : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: EASE_SMOOTH }}
              className="space-y-1.5"
            >
              {/* Weekday Header Strip */}
              <div className="grid grid-cols-7 gap-1 text-center pb-1 border-b border-[#F0F2FA] dark:border-[var(--border-hairline)]">
                {WEEKDAY_HEADERS.map((wd, idx) => (
                  <span
                    key={wd}
                    className={`text-[11px] font-bold py-0.5 ${
                      idx === 6
                        ? 'text-[#D95C6B] dark:text-[#F07A88]'
                        : 'text-[#7C84A1] dark:text-[#8E97B5]'
                    }`}
                  >
                    {wd}
                  </span>
                ))}
              </div>

              {/* Monthly Date Grid */}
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
                      onClick={() => {
                        if(held.current){held.current=false;return;}
                        onSelectDate(cell.iso);
                        if (!cell.inCurrentMonth) {
                          setViewYear(cell.jy);
                          setViewMonth(cell.jm);
                        }
                      }}
                      className={`relative flex flex-col items-center justify-center h-9 sm:h-10 rounded-xl text-[13px] transition-all active:scale-[0.93] cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] font-extrabold shadow-[0_6px_14px_-4px_var(--accent-shadow)]'
                          : isToday
                            ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] font-extrabold ring-1 ring-[var(--accent)]/40'
                            : cell.inCurrentMonth
                              ? cell.isFriday
                                ? 'text-[#D95C6B] dark:text-[#F07A88] font-semibold hover:bg-[#FDF2F4] dark:hover:bg-[#2E1E2B]'
                                : 'text-[#1E2440] dark:text-[#E8ECF8] font-semibold hover:bg-[#F3F5FC] dark:hover:bg-[var(--bg-hover)]'
                              : 'text-[#B5BCD3] dark:text-[#4B5474] font-medium hover:bg-[#F7F8FD] dark:hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <span className="leading-none">{toPersianDigits(cell.jd)}</span>
                      {daysOff.includes(cell.iso) && <Plane size={10} className="absolute top-1 left-1" aria-label="روز تعطیل"/>}
                      <span
                        className={`w-1 h-1 rounded-full mt-1 ${
                          hasTasks
                            ? isSelected
                              ? 'bg-[var(--accent-on-solid)]'
                              : allDone
                                ? 'bg-[#19B889]'
                                : 'bg-[var(--accent)]'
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
                    onClick={() => {if(held.current){held.current=false;return;}onSelectDate(iso);}}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl transition-all active:scale-[0.95] cursor-pointer min-h-[56px] ${
                      active
                        ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] shadow-[0_6px_14px_-4px_var(--accent-shadow)]'
                        : isToday
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] ring-1 ring-[var(--accent)]/40'
                          : 'bg-[#F5F7FD] dark:bg-[var(--bg-subtle)] text-[#4C5370] dark:text-[#A4ABC4] hover:bg-[#EBEEF9] dark:hover:bg-[var(--bg-hover)]'
                    }`}
                  >
                    <span className="text-[10.5px] font-semibold">
                      {daysOff.includes(iso) && <Plane size={10} className="inline" aria-label="روز تعطیل"/>}
                      {getShortPersianWeekday(iso)}
                    </span>
                    <span className="text-sm font-extrabold mt-0.5 leading-none">
                      {getJalaliDayNumber(iso)}
                    </span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-1 ${
                        hasTasks
                          ? active
                            ? 'bg-[var(--accent-on-solid)]'
                            : allDone
                              ? 'bg-[#19B889]'
                              : 'bg-[var(--accent)]'
                          : 'bg-transparent'
                      }`}
                    />
                  </button>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      {onToggleDayOff && <p className="px-3 pb-3 text-[11px] text-[var(--ink-muted)]">انگشتت را روی روز نگه دار تا تعطیل شود یا به برنامه برگردد. هواپیما یعنی روز تعطیل.</p>}
    </div>
  );
};
