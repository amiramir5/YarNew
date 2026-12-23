import React, { useState } from 'react';
import {
  Home,
  Timer,
  CalendarDays,
  BookOpenCheck,
  LayoutGrid,
  ClipboardCheck,
  FileSpreadsheet,
  BarChart3,
  CalendarRange,
  Users,
  Bot,
  Settings,
  Activity,
  X,
  HeartHandshake,
} from 'lucide-react';
import { ViewId } from '../types';
import { faNum } from '../lib/jalali';

interface BottomNavProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  dueMistakesCount: number;
  dueTasksCount?: number;
  isTimerRunning?: boolean;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeView,
  onNavigate,
  dueMistakesCount,
  dueTasksCount = 0,
  isTimerRunning = false,
}) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const sheet = React.useRef<HTMLDialogElement>(null);
  React.useLayoutEffect(() => {
    const dialog = sheet.current;
    if (!moreOpen || !dialog) return;
    dialog.showModal();
    return () => {
      dialog.close();
    };
  }, [moreOpen]);

  const primaryItems: Array<{
    id: ViewId;
    label: string;
    icon: React.FC<any>;
    badge?: number;
    liveDot?: boolean;
    warmBadge?: boolean;
  }> = [
    { id: 'home', label: 'خانه', icon: Home },
    { id: 'timer', label: 'تمرکز', icon: Timer, liveDot: isTimerRunning },
    { id: 'plan', label: 'برنامه', icon: CalendarDays, badge: dueTasksCount },
    { id: 'mistakes', label: 'لایتنر', icon: BookOpenCheck, badge: dueMistakesCount, warmBadge: true },
  ];

  const secondaryViews: Array<{
    id: ViewId;
    label: string;
    subtitle: string;
    icon: React.FC<any>;
    accent?: boolean;
  }> = [
    { id: 'companions', label: 'دستاوردها', subtitle: 'همراه مطالعه و مسیر پیشرفت', icon: HeartHandshake },
    { id: 'exams', label: 'آزمون‌ها و نتایج', subtitle: 'کارنامه و آزمون‌ساز', icon: ClipboardCheck },
    { id: 'sim', label: 'شبیه‌ساز آزمون', subtitle: 'آزمون زمان‌دار کنکور', icon: FileSpreadsheet },
    { id: 'stats', label: 'آمار هفتگی', subtitle: 'نمودار و روند ۷ روزه', icon: BarChart3 },
    { id: 'monthly', label: 'گزارش ماهانه', subtitle: 'نمای کلی ماه شمسی', icon: CalendarRange },
    { id: 'couple', label: 'مطالعه اشتراکی', subtitle: 'مطالعه زنده با پارتنر', icon: Users, accent: true },
    { id: 'ai', label: 'دستیار هوشمند', subtitle: 'گفت‌وگو، تحلیل و برنامه', icon: Bot, accent: true },
    { id: 'settings', label: 'تنظیمات', subtitle: 'ظاهر و همگام‌سازی', icon: Settings },
    { id: 'diag', label: 'سلامت سیستم', subtitle: 'حافظه آفلاین و عیب‌یابی', icon: Activity },
  ];

  const isSecondaryActive = secondaryViews.some((v) => v.id === activeView);
  const selectedIndex = moreOpen || isSecondaryActive
    ? primaryItems.length
    : primaryItems.findIndex(item => item.id === activeView);

  const handleSelectView = (view: ViewId) => {
    setMoreOpen(false);
    onNavigate(view);
  };

  return (
    <>
      {/* More Views Sheet */}
      {moreOpen && (
        <dialog
          ref={sheet}
          aria-label="همه بخش‌های یارنو"
          onCancel={() => setMoreOpen(false)}
          className="nav-sheet fixed inset-x-0 top-auto bottom-0 mx-auto w-full max-w-lg max-h-none bg-transparent text-[var(--ink-primary)] backdrop:bg-black/45"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="nav-sheet-panel w-full max-w-lg max-h-[88dvh] overflow-y-auto overscroll-contain p-4 pb-6 pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="nav-sheet-handle" aria-hidden="true" />
            <div className="nav-sheet-head flex items-start justify-between gap-3 px-1 mb-3">
              <div className="min-w-0">
                <span className="nav-sheet-eyebrow inline-flex items-center gap-1.5">
                  <LayoutGrid className="w-3 h-3 shrink-0" aria-hidden="true" />
                  دسترسی سریع
                </span>
                <h3 className="text-sm font-black text-[var(--ink-primary)]">
                  همه بخش‌های یارنو
                </h3>
                <p className="text-[11px] font-semibold text-[var(--ink-muted)] mt-0.5">
                  دسترسی سریع به ابزارهای سنجش، تحلیل و همراهی
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="nav-sheet-close cursor-pointer"
                aria-label="بستن منو"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="nav-sheet-grid grid grid-cols-2 gap-2.5">
              {secondaryViews.map((item, idx) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                const isLastOdd = idx === secondaryViews.length - 1 && secondaryViews.length % 2 === 1;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectView(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`nav-sheet-item flex items-center gap-2.5 p-3 rounded-2xl border text-right cursor-pointer active:scale-[0.98] ${
                      active ? 'is-active' : ''
                    } ${item.accent ? 'is-accent' : ''} ${isLastOdd ? 'is-wide col-span-2' : ''}`}
                  >
                    <span className="nav-sheet-icon flex items-center justify-center shrink-0" aria-hidden="true">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="nav-sheet-item-body min-w-0 flex-1">
                      <span className="nav-sheet-item-title block text-xs font-extrabold truncate">{item.label}</span>
                      <span className="nav-sheet-item-sub block text-[10px] font-semibold text-[var(--ink-muted)] truncate mt-0.5">
                        {item.subtitle}
                      </span>
                    </span>
                    {active && <span className="nav-sheet-active-dot shrink-0" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          </div>
        </dialog>
      )}

      {/* Floating dock (all viewports) */}
      <nav aria-label="بخش‌های اصلی" className="rn-dock" dir="rtl">
        <span
          aria-hidden="true"
          className="rn-dock-indicator"
          hidden={selectedIndex < 0}
          style={{ transform: `translateX(calc(${-selectedIndex} * (100% + var(--dock-gap))))` }}
        />
        {primaryItems.map((item) => {
          const Icon = item.icon;
          const isActive = !moreOpen && activeView === item.id;
          return (
            <button
              key={item.id}
              aria-current={activeView === item.id ? 'page' : undefined}
              type="button"
              onClick={() => handleSelectView(item.id)}
              className={`rn-dock-item${isActive ? ' is-active' : ''}`}
            >
              <span className="rn-dock-ico">
                <Icon strokeWidth={isActive ? 2.3 : 1.9} aria-hidden="true" />
                {item.badge !== undefined && item.badge > 0 && (
                  <span className={`rn-dock-badge${item.warmBadge ? ' is-warm' : ''}`}>
                    {faNum(item.badge > 99 ? '99+' : item.badge)}
                  </span>
                )}
                {item.liveDot && <span className="rn-live-dot" aria-hidden="true" />}
              </span>
              <span>{item.label}</span>
            </button>
          );
        })}

        <button
          type="button"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen((v) => !v)}
          className={`rn-dock-item${moreOpen || isSecondaryActive ? ' is-active' : ''}`}
        >
          <span className="rn-dock-ico">
            <LayoutGrid strokeWidth={moreOpen || isSecondaryActive ? 2.3 : 1.9} aria-hidden="true" />
          </span>
          <span>بیشتر</span>
        </button>
      </nav>
    </>
  );
};
