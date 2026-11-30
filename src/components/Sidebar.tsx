import React from 'react';
import {
  Home,
  Timer,
  FileCheck2,
  BookOpenCheck,
  Hourglass,
  CalendarCheck,
  BarChart3,
  CalendarDays,
  Sparkles,
  Users,
  Settings,
  Activity,
} from 'lucide-react';
import { ViewId } from '../types';
import { faNum } from '../lib/jalali';

interface SidebarProps {
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  dueMistakesCount: number;
  dueTasksCount: number;
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeView,
  onNavigate,
  dueMistakesCount,
  dueTasksCount,
}) => {
  const sections: Array<{
    title: string;
    items: Array<{
      id: ViewId;
      label: string;
      icon: React.FC<any>;
      badge?: number;
      hot?: boolean;
      ping?: boolean;
      highlight?: boolean;
    }>;
  }> = [
    {
      title: 'مطالعه و تمرکز',
      items: [
        { id: 'home', label: 'داشبورد اصلی', icon: Home },
        { id: 'timer', label: 'اتاق تمرکز (تایمر)', icon: Timer, hot: true },
        {
          id: 'plan',
          label: 'برنامه روزانه',
          icon: CalendarCheck,
          badge: dueTasksCount > 0 ? dueTasksCount : undefined,
        },
      ],
    },
    {
      title: 'سنجش و تحلیل',
      items: [
        { id: 'exams', label: 'آزمون‌ها و درصدها', icon: FileCheck2 },
        {
          id: 'mistakes',
          label: 'دفترچه غلط (لایتنر)',
          icon: BookOpenCheck,
          badge: dueMistakesCount > 0 ? dueMistakesCount : undefined,
        },
        { id: 'sim', label: 'شبیه‌ساز آزمون', icon: Hourglass },
        { id: 'stats', label: 'تحلیل هفتگی', icon: BarChart3 },
        { id: 'monthly', label: 'گزارش ماهانه', icon: CalendarDays },
      ],
    },
    {
      title: 'همراهی و سیستم',
      items: [
        { id: 'couple', label: 'فضای اشتراکی', icon: Users, ping: true },
        { id: 'ai', label: 'دستیار هوش مصنوعی', icon: Sparkles, highlight: true },
        { id: 'settings', label: 'تنظیمات و خروجی', icon: Settings },
        { id: 'diag', label: 'سلامت سیستم', icon: Activity },
      ],
    },
  ];

  return (
    <aside className="w-60 shrink-0 hidden lg:flex flex-col border-l border-[var(--border-hairline)] bg-[#F4F6FB]/95 dark:bg-[#0B1120]/95 px-3 py-4 gap-4 h-[calc(100vh-3.5rem)] sticky top-14 overflow-y-auto">
      <nav className="flex flex-col gap-5 flex-1">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 pb-1 text-[10.5px] font-bold tracking-wide text-[#767C86] dark:text-[#8E95A2]">
              {section.title}
            </div>

            <div className="flex flex-col gap-1">
              {section.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-[12.5px] transition-all duration-150 group text-right cursor-pointer ${
                      isActive
                        ? 'bg-[#2557D6] dark:bg-[#4B7BF5] text-white font-bold shadow-xs'
                        : 'text-[#4B515A] dark:text-[#B4BAC4] hover:bg-black/[0.04] dark:hover:bg-white/[0.05] hover:text-[#141619] dark:hover:text-white font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 transition-transform group-hover:scale-105 ${
                          isActive
                            ? 'text-white'
                            : item.highlight
                            ? 'text-[#2557D6] dark:text-[#5B8AF5]'
                            : item.ping
                            ? 'text-[#0F9D68] dark:text-[#22C58B]'
                            : 'text-[#767C86] dark:text-[#8E95A2] group-hover:text-[#141619] dark:group-hover:text-white'
                        }`}
                        strokeWidth={isActive ? 2.2 : 1.9}
                      />
                      <span className="truncate">{item.label}</span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {item.badge !== undefined && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full tabular-nums ${
                            isActive
                              ? 'bg-white/20 text-white'
                              : 'bg-[#2557D6]/10 text-[#2557D6] dark:bg-[#5B8AF5]/20 dark:text-[#93B4FF]'
                          }`}
                        >
                          {faNum(item.badge)}
                        </span>
                      )}
                      {item.hot && !isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#2557D6] dark:bg-[#5B8AF5]" />
                      )}
                      {item.ping && !isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[#0F9D68] animate-pulse" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Study Duo Quick Footer */}
      <button
        type="button"
        onClick={() => onNavigate('couple')}
        className="p-3 rounded-2xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] mt-auto text-right transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 text-[#141619] dark:text-[#F3F4F6] text-xs font-extrabold">
          <span className="w-2 h-2 rounded-full bg-[#0F9D68] shrink-0" />
          <span>فضای مطالعه اشتراکی</span>
        </div>
        <span className="text-[10.5px] text-[#767C86] dark:text-[#8E95A2] block mt-0.5">
          پارتنر درسی و پیشرفت مشترک
        </span>
      </button>
    </aside>
  );
};
