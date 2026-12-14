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
    const desktop = matchMedia('(min-width: 64rem)');
    const close = () => setMoreOpen(false);
    desktop.addEventListener('change', close);
    return () => {
      desktop.removeEventListener('change', close);
      dialog.close();
    };
  }, [moreOpen]);

  const primaryItems: Array<{
    id: ViewId;
    label: string;
    icon: React.FC<any>;
    badge?: number;
    liveDot?: boolean;
  }> = [
    { id: 'home', label: 'خانه', icon: Home },
    { id: 'timer', label: 'تمرکز', icon: Timer, liveDot: isTimerRunning },
    { id: 'plan', label: 'برنامه', icon: CalendarDays, badge: dueTasksCount },
    { id: 'mistakes', label: 'لایتنر', icon: BookOpenCheck, badge: dueMistakesCount },
  ];

  const secondaryViews: Array<{
    id: ViewId;
    label: string;
    subtitle: string;
    icon: React.FC<any>;
    accent?: boolean;
  }> = [
    { id: 'companions', label:'دستاوردها', subtitle:'همراه مطالعه و مسیر پیشرفت', icon:HeartHandshake },
    { id: 'exams', label: 'آزمون‌ها و نتایج', subtitle: 'ثبت کارنامه و کوییز', icon: ClipboardCheck },
    { id: 'sim', label: 'شبیه‌ساز آزمون', subtitle: 'آزمون زمان‌دار کنکور', icon: FileSpreadsheet },
    { id: 'stats', label: 'آمار هفتگی', subtitle: 'نمودار و روند ۷ روزه', icon: BarChart3 },
    { id: 'monthly', label: 'گزارش ماهانه', subtitle: 'نمای کلی ماه شمسی', icon: CalendarRange },
    { id: 'couple', label: 'مطالعه اشتراکی', subtitle: 'مطالعه زنده با پارتنر', icon: Users, accent: true },
    { id: 'ai', label: 'دستیار هوشمند', subtitle: 'گفت‌وگو، تحلیل و برنامه', icon: Bot, accent: true },
    { id: 'settings', label: 'تنظیمات', subtitle: 'ظاهر و همگام‌سازی', icon: Settings },
    { id: 'diag', label: 'سلامت سیستم', subtitle: 'حافظه آفلاین و عیب‌یابی', icon: Activity },
  ];

  const isSecondaryActive = secondaryViews.some((v) => v.id === activeView);

  const handleSelectView = (view: ViewId) => {
    setMoreOpen(false);
    onNavigate(view);
  };

  return (
    <>
      {/* More Views Bottom Sheet Drawer (Mobile & Tablet) */}
      {moreOpen && (
        <dialog ref={sheet} aria-label="همه بخش‌های یارنو" onCancel={() => setMoreOpen(false)}
          className="fixed inset-x-0 top-auto bottom-0 mx-auto w-full max-w-lg max-h-none bg-transparent text-[var(--ink-primary)] backdrop:bg-black/45"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[var(--bg-surface)] border-t border-[var(--border-hairline)] max-h-[88dvh] overflow-y-auto overscroll-contain rounded-t-2xl p-4 pb-6 pb-safe shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto mb-3" />
            <div className="flex items-center justify-between px-1 mb-3">
              <div>
                <h3 className="text-sm font-black text-[var(--ink-primary)]">
                  همه بخش‌های یارنو
                </h3>
                <p className="text-[11px] text-[var(--ink-muted)]">
                  دسترسی سریع به ابزارهای سنجش، تحلیل و همراهی
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="w-9 h-9 rounded-xl bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer"
                aria-label="بستن منو"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {secondaryViews.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectView(item.id)}
                    className={`flex items-center gap-2.5 p-3 rounded-2xl border text-right transition-all cursor-pointer active:scale-[0.98] ${
                      active
                        ? 'bg-[var(--accent-soft)] border-[var(--border-strong)] text-[var(--accent-ink)]'
                        : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-[var(--ink-primary)]'
                    }`}
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[var(--accent)] text-[var(--accent-on-solid)]'
                          : 'bg-[var(--bg-surface)] border border-[var(--border-hairline)]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 ${
                          active ? 'text-[var(--accent-on-solid)]' : item.accent ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-secondary)]'
                        }`}
                      />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{item.label}</div>
                      <div className="text-[10px] text-[var(--ink-muted)] truncate mt-0.5">
                        {item.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </dialog>
      )}

      {/* Persistent Mobile Bottom Navigation Bar (4 Primary + More) */}
      <nav aria-label="بخش‌های اصلی" className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--bg-surface)] border-t border-[var(--border-hairline)] pb-safe">
        <div className="grid grid-cols-5 items-center px-1.5 py-1.5 max-w-lg mx-auto">
          {primaryItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                aria-current={isActive ? "page" : undefined}
                type="button"
                onClick={() => handleSelectView(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
                  isActive
                    ? 'text-[var(--accent-ink)]'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
                }`}
              >
                <div
                  className={`relative p-1.5 rounded-xl transition-colors ${
                    isActive ? 'bg-[var(--accent-soft)]' : ''
                  }`}
                >
                  <Icon className="w-[19px] h-[19px]" strokeWidth={isActive ? 2.3 : 1.9} />
                  {item.badge !== undefined && item.badge > 0 && (
                    <span className="absolute -top-1 -left-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--accent)] text-[var(--accent-on-solid)] text-[9px] font-bold flex items-center justify-center tabular-nums">
                      {faNum(item.badge > 99 ? '99+' : item.badge)}
                    </span>
                  )}
                  {item.liveDot && (
                    <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-[var(--success)] animate-ping" />
                  )}
                </div>
                <span className={`text-xs leading-none ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {item.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            aria-expanded={moreOpen}
            onClick={() => setMoreOpen((v) => !v)}
            className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-xl transition-all cursor-pointer active:scale-95 ${
              moreOpen || isSecondaryActive
                ? 'text-[var(--accent-ink)]'
                : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <div
              className={`p-1.5 rounded-xl transition-colors ${
                moreOpen || isSecondaryActive ? 'bg-[var(--accent-soft)]' : ''
              }`}
            >
              <LayoutGrid className="w-[19px] h-[19px]" strokeWidth={moreOpen || isSecondaryActive ? 2.3 : 1.9} />
            </div>
            <span className={`text-xs leading-none ${moreOpen || isSecondaryActive ? 'font-bold' : 'font-medium'}`}>
              بیشتر
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
