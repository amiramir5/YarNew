import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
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
  Download,
  Sun,
  Volume2,
  HeartHandshake,
  PlusCircle,
  UserRound,
  ArrowDown,
  ArrowUp,
  CornerDownLeft,
  Palette,
  Target,
  Bot,
  Cloud,
  FileDown,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ViewId } from '../types';
import { useModalA11y } from '../hooks/useModalA11y';

interface CommandPaletteProps {
  isOpen: boolean;
  onOpen?: () => void;
  onClose: () => void;
  onNavigate: (view: ViewId) => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onExport: () => void;
  onOpenManualSession?: () => void;
  onOpenAuth?: () => void;
}

type CommandItem = {
  id: string;
  label: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  group: 'صفحات' | 'مطالعه' | 'تنظیمات' | 'ابزارها';
  run: () => void;
};

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\s\u200f\u200e]/g, '');

const SETTINGS_SECTIONS: Array<{ index: number; label: string; hint: string; icon: React.ComponentType<{ className?: string }> }> = [
  { index: 0, label: 'ظاهر و تم بصری', hint: 'پوسته، رنگ تأکیدی و پوفی', icon: Palette },
  { index: 1, label: 'اهداف و تاریخ کنکور', hint: 'هدف روزانه، بازه مطالعه و تاریخ آزمون', icon: Target },
  { index: 2, label: 'پوفی و هوش مصنوعی', hint: 'مدل، حالت و جای پوفی', icon: Bot },
  { index: 3, label: 'همگام‌سازی و حساب', hint: 'ورود، همگام‌سازی ابری و دستگاه‌ها', icon: Cloud },
  { index: 4, label: 'خروجی و گزارش‌ها', hint: 'Excel، CSV و گزارش مطالعه', icon: FileDown },
  { index: 5, label: 'پشتیبان‌گیری و بازیابی', hint: 'نسخه پشتیبان JSON و بازیابی امن', icon: ShieldCheck },
];

const jumpToSetting = (index: number) => {
  const started = performance.now();
  const tryScroll = () => {
    const section = document.getElementById(`setting-${index}`);
    if (section) {
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      section.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
      const heading = section.matches('h2, h3')
        ? section
        : section.querySelector<HTMLElement>('h2, h3');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
      return;
    }
    if (performance.now() - started < 1800) {
      window.setTimeout(tryScroll, 60);
    }
  };
  window.setTimeout(tryScroll, 90);
};

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isOpen,
  onOpen,
  onClose,
  onNavigate,
  onToggleTheme,
  onToggleSound,
  onExport,
  onOpenManualSession,
  onOpenAuth,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  // Global shortcut: Ctrl/Cmd+K toggles the palette from anywhere in the app.
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (isOpen) {
        onClose();
        return;
      }
      // Do not stack the palette above another open dialog.
      if (document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (onOpen) onOpen();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, onOpen]);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  const actions = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      { id: 'view-home', label: 'داشبورد اصلی', keywords: 'خانه امروز برنامه نمای کلی', icon: Home, group: 'صفحات', run: () => onNavigate('home') },
      { id: 'view-timer', label: 'اتاق تمرکز (تایمر)', keywords: 'پومودورو مطالعه زمان‌دار', icon: Timer, group: 'صفحات', run: () => onNavigate('timer') },
      { id: 'view-plan', label: 'برنامه روزانه و چک‌لیست', keywords: 'پلنر دفتر کارها', icon: CalendarCheck, group: 'صفحات', run: () => onNavigate('plan') },
      { id: 'view-mistakes', label: 'دفترچه غلط (لایتنر)', keywords: 'اشتباهات مرور کارت', icon: BookOpenCheck, group: 'صفحات', run: () => onNavigate('mistakes') },
      { id: 'view-stats', label: 'تحلیل هفتگی و سهم دروس', keywords: 'آمار نمودار', icon: BarChart3, group: 'صفحات', run: () => onNavigate('stats') },
      { id: 'view-monthly', label: 'گزارش ماهانه و تقویم', keywords: 'ماهانه تداوم', icon: CalendarDays, group: 'صفحات', run: () => onNavigate('monthly') },
      { id: 'view-exams', label: 'آزمون‌ها و درصدها', keywords: 'کارنامه آزمون آزمایشی', icon: FileCheck2, group: 'صفحات', run: () => onNavigate('exams') },
      { id: 'view-sim', label: 'شبیه‌ساز زمان‌دار آزمون', keywords: 'کنکور شبیه ساز', icon: Hourglass, group: 'صفحات', run: () => onNavigate('sim') },
      { id: 'view-companions', label: 'اتاق دستاوردها و همراه مطالعه', keywords: 'جایزه مدال پوفی', icon: HeartHandshake, group: 'صفحات', run: () => onNavigate('companions') },
      { id: 'view-couple', label: 'فضای مطالعه اشتراکی (پارتنر درسی)', keywords: 'رقابت دوستانه', icon: Users, group: 'صفحات', run: () => onNavigate('couple') },
      { id: 'view-ai', label: 'دستیار هوش مصنوعی و آزمون‌ساز', keywords: 'پوفی مشاور سوال', icon: Sparkles, group: 'صفحات', run: () => onNavigate('ai') },
      { id: 'view-settings', label: 'تنظیمات و اطلاعات پایه', keywords: 'پیکربندی', icon: Settings, group: 'صفحات', run: () => onNavigate('settings') },
      { id: 'view-diag', label: 'سلامت سیستم و پایگاه داده', keywords: 'عیب یابی دیاگ', icon: Activity, group: 'صفحات', run: () => onNavigate('diag') },
      { id: 'act-start-focus', label: 'شروع تمرکز (تایمر)', keywords: 'مطالعه شروع', icon: Timer, group: 'مطالعه', run: () => onNavigate('timer') },
    ];

    if (onOpenManualSession) {
      items.push({
        id: 'act-manual-session',
        label: 'ثبت دستی جلسه مطالعه',
        keywords: 'اضافه کردن زمان مطالعه دستی',
        icon: PlusCircle,
        group: 'مطالعه',
        run: () => onOpenManualSession(),
      });
    }

    const goToSetting = (index: number) => {
      onNavigate('settings');
      jumpToSetting(index);
    };

    SETTINGS_SECTIONS.forEach((section) => {
      items.push({
        id: `setting-${section.index}`,
        label: `تنظیمات: ${section.label}`,
        keywords: section.hint,
        icon: section.icon,
        group: 'تنظیمات',
        run: () => goToSetting(section.index),
      });
    });

    items.push(
      { id: 'act-theme', label: 'تغییر پوسته (روشن / تاریک / سیستم)', keywords: 'تم رنگ دارک لایت', icon: Sun, group: 'ابزارها', run: onToggleTheme },
      { id: 'act-sound', label: 'قطع / وصل صدا', keywords: 'بی صدا بلندگو', icon: Volume2, group: 'ابزارها', run: onToggleSound },
      { id: 'act-export', label: 'تهیه نسخه پشتیبان (JSON)', keywords: 'بکاپ دانلود خروجی', icon: Download, group: 'ابزارها', run: onExport }
    );

    if (onOpenAuth) {
      items.push({
        id: 'act-auth',
        label: 'ورود / حساب کاربری و همگام‌سازی',
        keywords: 'ثبت نام ایمیل ابری',
        icon: UserRound,
        group: 'ابزارها',
        run: () => onOpenAuth(),
      });
    }

    return items;
  }, [onNavigate, onOpenManualSession, onToggleTheme, onToggleSound, onExport, onOpenAuth]);

  const filtered = useMemo(() => {
    const q = normalize(query.trim());
    if (!q) return actions;
    const tokens = q.split(/\s+/).filter(Boolean);
    return actions.filter((action) => {
      const haystack = normalize(`${action.label} ${action.keywords} ${action.group}`);
      return tokens.every((token) => haystack.includes(token));
    });
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen || filtered.length === 0) return;
    if (activeIndex >= filtered.length) {
      setActiveIndex(0);
      return;
    }
    const option = document.getElementById(`rn-cmd-opt-${activeIndex}`);
    option?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, filtered, isOpen]);

  if (!isOpen) return null;

  const runCommand = (item: CommandItem) => {
    item.run();
    onClose();
  };

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (filtered.length > 0) setActiveIndex((prev) => (prev + 1) % filtered.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (filtered.length > 0) setActiveIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      if (filtered.length > 0) setActiveIndex(filtered.length - 1);
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = filtered[activeIndex] || filtered[0];
      if (item) runCommand(item);
    }
  };

  const activeOptionId = filtered.length > 0 ? `rn-cmd-opt-${Math.min(activeIndex, filtered.length - 1)}` : undefined;

  return (
    <div className="rn-cmd-overlay fixed inset-0 z-[70] flex items-start justify-center px-3 pt-[9vh] sm:px-4 sm:pt-[12vh]" dir="rtl">
      <div className="rn-modal-backdrop fixed inset-0 bg-slate-950/55 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label="پالت فرمان‌ها"
        tabIndex={-1}
        className="rn-cmd-panel relative z-10 flex max-h-[min(78dvh,34rem)] w-full max-w-xl flex-col overflow-hidden rounded-[26px] border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] shadow-2xl outline-none"
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--line)] px-3.5 py-3 sm:px-4">
          <Search className="size-[18px] shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            aria-controls="rn-cmd-list"
            aria-activedescendant={activeOptionId}
            aria-label="جستجوی فرمان‌ها"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="جستجو در بخش‌ها، ابزارها و تنظیمات…"
            className="min-h-11 w-full min-w-0 flex-1 bg-transparent text-base font-semibold text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none sm:min-h-0 sm:text-sm"
            autoComplete="off"
            spellCheck={false}
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus();
              }}
              aria-label="پاک کردن جستجو"
              className="grid size-9 shrink-0 place-items-center rounded-xl text-[var(--muted)] transition-colors hover:bg-[var(--surface-2)] hover:text-[var(--ink)] sm:size-8"
            >
              <X className="size-4" aria-hidden="true" />
            </button>
          ) : null}
          <kbd className="hidden shrink-0 items-center rounded-lg border border-[var(--line)] bg-[var(--surface-2)] px-2 py-1 font-mono text-[10px] font-semibold text-[var(--muted)] sm:inline-flex">
            Esc
          </kbd>
        </div>

        <div
          id="rn-cmd-list"
          role="listbox"
          aria-label="فرمان‌های موجود"
          className="rn-cmd-list min-h-0 flex-1 overflow-y-auto overscroll-contain p-2"
        >
          {filtered.length === 0 ? (
            <div role="status" className="flex flex-col items-center gap-2 px-4 py-10 text-center">
              <span className="grid size-12 place-items-center rounded-2xl bg-[var(--surface-2)] text-[var(--muted)]">
                <Search className="size-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-bold text-[var(--ink)]">موردی پیدا نشد</p>
              <p className="max-w-xs text-xs leading-6 text-[var(--muted)]">
                عبارت کوتاه‌تری امتحان کن؛ مثلاً «تایمر»، «لایتنر»، «پشتیبان» یا «پوفی».
              </p>
            </div>
          ) : (
            filtered.map((item, index) => {
              const Icon = item.icon;
              const isActive = index === activeIndex;
              const previous = filtered[index - 1];
              const showGroupHeading = !previous || previous.group !== item.group;
              return (
                <React.Fragment key={item.id}>
                  {showGroupHeading ? (
                    <div className="px-2.5 pb-1 pt-2.5 text-[10px] font-bold text-[var(--muted)] first:pt-1">
                      {item.group}
                    </div>
                  ) : null}
                  <button
                    type="button"
                    id={`rn-cmd-opt-${index}`}
                    role="option"
                    aria-selected={isActive}
                    tabIndex={-1}
                    onMouseMove={() => {
                      if (activeIndex !== index) setActiveIndex(index);
                    }}
                    onClick={() => runCommand(item)}
                    className={`rn-cmd-item flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-3 py-2.5 text-right transition-colors ${
                      isActive
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                        : 'text-[var(--ink)] hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-3">
                      <span
                        className={`grid size-8 shrink-0 place-items-center rounded-xl ${
                          isActive ? 'bg-[var(--surface)] text-[var(--accent-ink)] shadow-sm' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                        }`}
                      >
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <span className="truncate text-[13px] font-semibold">{item.label}</span>
                    </span>
                    {isActive ? (
                      <CornerDownLeft className="size-4 shrink-0 text-[var(--accent-ink)]" aria-hidden="true" />
                    ) : null}
                  </button>
                </React.Fragment>
              );
            })
          )}
        </div>

        <div className="hidden items-center justify-between border-t border-[var(--line)] bg-[var(--surface-2)]/60 px-4 py-2.5 text-[10px] font-semibold text-[var(--muted)] sm:flex">
          <span className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <ArrowUp className="size-3" aria-hidden="true" />
              <ArrowDown className="size-3" aria-hidden="true" />
              حرکت
            </span>
            <span className="inline-flex items-center gap-1">
              <CornerDownLeft className="size-3" aria-hidden="true" />
              انتخاب
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-[var(--line)] bg-[var(--surface)] px-1.5 py-0.5 font-mono">Esc</kbd>
              بستن
            </span>
          </span>
          <span className="tabular-nums">{filtered.length.toLocaleString('fa-IR')} فرمان</span>
        </div>
      </div>
    </div>
  );
};
