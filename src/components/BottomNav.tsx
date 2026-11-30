import React, { useState } from 'react';
import {
  Home,
  Timer,
  CalendarCheck,
  BookOpenCheck,
  LayoutGrid,
  FileCheck2,
  Hourglass,
  BarChart3,
  CalendarDays,
  Users,
  Sparkles,
  Settings,
  Activity,
  X,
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

  const primaryItems: Array<{
    id: ViewId;
    label: string;
    icon: React.FC<any>;
    badge?: number;
    liveDot?: boolean;
  }> = [
    { id: 'home', label: 'خانه', icon: Home },
    { id: 'timer', label: 'تایمر', icon: Timer, liveDot: isTimerRunning },
    { id: 'plan', label: 'برنامه', icon: CalendarCheck, badge: dueTasksCount },
    { id: 'mistakes', label: 'لایتنر', icon: BookOpenCheck, badge: dueMistakesCount },
  ];

  const secondaryViews: Array<{
    id: ViewId;
    label: string;
    subtitle: string;
    icon: React.FC<any>;
    accent?: string;
  }> = [
    { id: 'exams', label: 'آزمون‌ها و درصدها', subtitle: 'ثبت کارنامه و کوییز', icon: FileCheck2 },
    { id: 'sim', label: 'شبیه‌ساز آزمون', subtitle: 'آزمون زمان‌دار کنکور', icon: Hourglass },
    { id: 'stats', label: 'تحلیل هفتگی', subtitle: 'نمودار و روند ۷ روزه', icon: BarChart3 },
    { id: 'monthly', label: 'گزارش ماهانه', subtitle: 'نمای کلی ماه شمسی', icon: CalendarDays },
    { id: 'couple', label: 'فضای اشتراکی', subtitle: 'مطالعه زنده با پارتنر درسی', icon: Users, accent: 'text-emerald-600 dark:text-emerald-400' },
    { id: 'ai', label: 'دستیار هوشمند', subtitle: 'گفت‌وگو، تحلیل و برنامه', icon: Sparkles, accent: 'text-[#2557D6] dark:text-[#5B8AF5]' },
    { id: 'settings', label: 'تنظیمات و خروجی', subtitle: 'تم، بکاپ و همگام‌سازی', icon: Settings },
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
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px] animate-in fade-in duration-150"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[#FFFFFF] dark:bg-[#191B1F] border-t border-[var(--border-hairline)] rounded-t-[28px] p-4 pb-6 pb-safe shadow-2xl animate-in slide-in-from-bottom-6 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-black/15 dark:bg-white/15 mx-auto mb-3" />
            <div className="flex items-center justify-between px-1 mb-3">
              <div>
                <h3 className="text-sm font-black text-[#141619] dark:text-[#F3F4F6]">
                  همه بخش‌های کنکوریار
                </h3>
                <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2]">
                  دسترسی سریع به ابزارهای سنجش، تحلیل و همراهی
                </p>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="w-9 h-9 rounded-xl bg-[#F0EFEA] dark:bg-[#22252A] flex items-center justify-center text-[#4B515A] dark:text-[#B4BAC4] cursor-pointer"
                aria-label="بستن منو"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 max-h-[60vh] overflow-y-auto">
              {secondaryViews.map((item) => {
                const Icon = item.icon;
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectView(item.id)}
                    className={`flex items-start gap-2.5 p-3 rounded-2xl text-right transition-all cursor-pointer border min-h-[60px] ${
                      active
                        ? 'bg-[#2557D6]/10 dark:bg-[#5B8AF5]/15 border-[#2557D6]/30 dark:border-[#5B8AF5]/40'
                        : 'bg-[#F7F7F5] dark:bg-[#202328] border-[var(--border-hairline)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-[#2557D6] text-white dark:bg-[#4B7BF5]'
                          : 'bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] ' +
                            (item.accent || 'text-[#4B515A] dark:text-[#B4BAC4]')
                      }`}
                    >
                      <Icon className="w-4 h-4" strokeWidth={2.1} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`block text-xs font-extrabold truncate ${
                          active
                            ? 'text-[#2557D6] dark:text-[#93B4FF]'
                            : 'text-[#141619] dark:text-[#F3F4F6]'
                        }`}
                      >
                        {item.label}
                      </span>
                      <span className="block text-[10px] text-[#767C86] dark:text-[#8E95A2] truncate mt-0.5">
                        {item.subtitle}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Fixed Mobile Bottom Navigation Bar */}
      <nav
        aria-label="ناوبری اصلی موبایل"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 editorial-glass border-t border-[var(--border-hairline)] pb-safe"
      >
        <div className="grid grid-cols-5 w-full max-w-lg mx-auto px-2 py-1.5 items-center">
          {primaryItems.map((it) => {
            const Icon = it.icon;
            const isActive = activeView === it.id && !moreOpen;

            return (
              <button
                key={it.id}
                type="button"
                onClick={() => handleSelectView(it.id)}
                className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl transition-all relative cursor-pointer min-h-[48px] ${
                  isActive
                    ? 'text-[#2557D6] dark:text-[#5B8AF5] font-extrabold'
                    : 'text-[#767C86] dark:text-[#8E95A2] hover:text-[#141619] dark:hover:text-[#F3F4F6] font-medium'
                }`}
              >
                <div
                  className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
                    isActive ? 'bg-[#2557D6]/12 dark:bg-[#5B8AF5]/18' : ''
                  }`}
                >
                  <Icon
                    className="w-[19px] h-[19px]"
                    strokeWidth={isActive ? 2.4 : 1.9}
                  />
                  {!!it.badge && it.badge > 0 && (
                    <span className="absolute -top-1 -left-0.5 min-w-[16px] h-4 px-1 bg-[#2557D6] dark:bg-[#4B7BF5] text-white rounded-full text-[9px] flex items-center justify-center font-bold tabular-nums shadow-xs">
                      {faNum(it.badge)}
                    </span>
                  )}
                  {it.liveDot && (
                    <span className="absolute top-0.5 right-1.5 w-2 h-2 rounded-full bg-[#0F9D68] ring-2 ring-white dark:ring-[#111214] animate-pulse" />
                  )}
                </div>
                <span className="text-[10.5px] mt-0.5 tracking-tight truncate max-w-full">
                  {it.label}
                </span>
              </button>
            );
          })}

          {/* More / All Sections Button */}
          <button
            type="button"
            onClick={() => setMoreOpen((v) => !v)}
            className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-2xl transition-all relative cursor-pointer min-h-[48px] ${
              moreOpen || isSecondaryActive
                ? 'text-[#2557D6] dark:text-[#5B8AF5] font-extrabold'
                : 'text-[#767C86] dark:text-[#8E95A2] hover:text-[#141619] dark:hover:text-[#F3F4F6] font-medium'
            }`}
          >
            <div
              className={`relative flex items-center justify-center w-10 h-7 rounded-full transition-colors ${
                moreOpen || isSecondaryActive ? 'bg-[#2557D6]/12 dark:bg-[#5B8AF5]/18' : ''
              }`}
            >
              <LayoutGrid
                className="w-[19px] h-[19px]"
                strokeWidth={moreOpen || isSecondaryActive ? 2.4 : 1.9}
              />
            </div>
            <span className="text-[10.5px] mt-0.5 tracking-tight truncate max-w-full">
              بیشتر
            </span>
          </button>
        </div>
      </nav>
    </>
  );
};
