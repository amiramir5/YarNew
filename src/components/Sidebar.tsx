import React from 'react';
import {
  Home,
  Timer,
  ClipboardCheck,
  BookOpenCheck,
  FileSpreadsheet,
  CalendarDays,
  BarChart3,
  CalendarRange,
  Bot,
  Users,
  Settings,
  Activity,
  HeartHandshake,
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
      title: 'اصلی',
      items: [
        { id: 'home', label: 'خانه', icon: Home },
        { id: 'timer', label: 'اتاق تمرکز', icon: Timer, hot: true },
        { id: 'companions', label: 'اتاق دستاوردها', icon: HeartHandshake },
        {
          id: 'plan',
          label: 'برنامه روزانه',
          icon: CalendarDays,
          badge: dueTasksCount > 0 ? dueTasksCount : undefined,
        },
      ],
    },
    {
      title: 'آزمون و یادگیری',
      items: [
        { id: 'exams', label: 'آزمون‌ها و نتایج', icon: ClipboardCheck },
        {
          id: 'mistakes',
          label: 'دفترچه اشتباهات',
          icon: BookOpenCheck,
          badge: dueMistakesCount > 0 ? dueMistakesCount : undefined,
        },
        { id: 'sim', label: 'شبیه‌ساز آزمون', icon: FileSpreadsheet },
      ],
    },
    {
      title: 'تحلیل و همراهی',
      items: [
        { id: 'stats', label: 'آمار هفتگی', icon: BarChart3 },
        { id: 'monthly', label: 'گزارش ماهانه', icon: CalendarRange },
        { id: 'couple', label: 'مطالعه اشتراکی', icon: Users, ping: true },
        { id: 'ai', label: 'دستیار هوشمند', icon: Bot, highlight: true },
        { id: 'settings', label: 'تنظیمات', icon: Settings },
        { id: 'diag', label: 'سلامت سیستم', icon: Activity },
      ],
    },
  ];

  return (
    <aside className="w-64 shrink-0 hidden lg:flex flex-col border-l border-[var(--border-hairline)] bg-[var(--bg-surface)] px-3 py-4 gap-4 h-[calc(100vh-4rem)] sticky top-16 overflow-y-auto transition-colors">
      <nav className="flex flex-col gap-5 flex-1">
        {sections.map((section) => (
          <div key={section.title} className="space-y-1">
            <div className="px-3 pb-1 text-[10.5px] font-bold tracking-wide text-[var(--ink-muted)]">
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
                    className={`flex items-center justify-between px-3 py-2.5 rounded-xl text-[13px] transition-all duration-150 group text-right cursor-pointer ${
                      isActive
                        ? 'bg-[var(--accent)] text-[var(--accent-on-solid)] font-bold shadow-[0_4px_12px_var(--accent-shadow)]'
                        : 'text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] font-medium'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 transition-transform group-hover:scale-105 ${
                          isActive
                            ? 'text-[var(--accent-on-solid)]'
                            : item.highlight
                            ? 'text-[var(--accent-ink)]'
                            : item.ping
                            ? 'text-[var(--success)]'
                            : 'text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]'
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
                              : 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                          }`}
                        >
                          {faNum(item.badge)}
                        </span>
                      )}
                      {item.hot && !isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                      )}
                      {item.ping && !isActive && (
                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--success)] animate-pulse" />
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
        className="p-3 rounded-2xl yar-inset hover:border-[var(--border-strong)] mt-auto text-right transition-colors cursor-pointer"
      >
        <div className="flex items-center gap-2 text-[var(--ink-primary)] text-xs font-bold">
          <span className="w-2 h-2 rounded-full bg-[var(--success)] shrink-0" />
          <span>فضای مطالعه اشتراکی</span>
        </div>
        <span className="text-[11px] text-[var(--ink-muted)] block mt-0.5">
          پارتنر درسی و پیشرفت مشترک
        </span>
      </button>
    </aside>
  );
};
