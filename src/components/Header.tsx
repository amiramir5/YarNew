import React from 'react';
import {
  Flame,
  Moon,
  Sun,
  Monitor,
  Volume2,
  VolumeX,
  Command,
  Users,
  Sparkles,
} from 'lucide-react';
import { formatPersianDate, studyDayKey, faNum } from '../lib/jalali';
import { playSound } from '../lib/audio';
import { AppSettings, ViewId } from '../types';
import { getCoupleSettings } from '../lib/coupleSync';
import { useAuth } from '../hooks/useAuth';

interface HeaderProps {
  settings: AppSettings;
  streak: number;
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onToggleTheme: () => void;
  onToggleSound: () => void;
  onOpenCommandPalette: () => void;
  onOpenAuth?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  streak,
  activeView,
  onNavigate,
  onToggleTheme,
  onToggleSound,
  onOpenCommandPalette,
  onOpenAuth,
}) => {
  const today = studyDayKey();
  const dateFormatted = formatPersianDate(today, 'weekday');
  const isDark = settings.theme === 'dark';
  const couple = getCoupleSettings();
  const { name: authName, email: authEmail } = useAuth();
  const displayName = authName || couple.myName;
  const displayEmail = authEmail || couple.myEmail;

  return (
    <header className="sticky top-0 z-40 w-full editorial-glass border-b border-[var(--border-hairline)] pt-safe transition-colors">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand & Date */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="flex items-center gap-2.5 text-right focus:outline-none group cursor-pointer min-w-0"
        >
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-[13px] bg-[#2557D6] dark:bg-[#4B7BF5] flex items-center justify-center text-white shadow-xs group-hover:scale-[1.03] transition-transform shrink-0">
            <svg
              viewBox="0 0 24 24"
              className="w-[18px] h-[18px] text-white stroke-[2.2] fill-none stroke-current"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M2 6c3-1.5 6-1 10 1v13c-4-2-7-2-10-1V6z" />
              <path d="M22 6c-3-1.5-6-1-10 1v13c4-2 7-2 10-1V6z" />
              <circle cx="12" cy="4" r="1.4" className="fill-amber-300 stroke-amber-300" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-black text-[15px] sm:text-base tracking-tight text-[#141619] dark:text-[#F3F4F6]">
                کنکوریار
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[#2557D6]/10 text-[#2557D6] dark:bg-[#5B8AF5]/15 dark:text-[#93B4FF]">
                ۲.۰
              </span>
            </div>
            <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2] truncate">
              {dateFormatted}
            </p>
          </div>
        </button>

        {/* Desktop Quick Pills */}
        <div className="hidden lg:flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('couple')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl whitespace-nowrap transition-all cursor-pointer border ${
              activeView === 'couple'
                ? 'bg-[#2557D6]/10 dark:bg-[#5B8AF5]/15 border-[#2557D6]/30 text-[#2557D6] dark:text-[#93B4FF] font-extrabold'
                : 'bg-white/70 dark:bg-[#191B1F] border-[var(--border-hairline)] text-[#4B515A] dark:text-[#B4BAC4] hover:border-[var(--border-strong)] font-semibold'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[#0F9D68] dark:text-[#22C58B]" />
            <span>فضای اشتراکی</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all cursor-pointer border ${
              activeView === 'ai'
                ? 'bg-[#2557D6]/10 dark:bg-[#5B8AF5]/15 border-[#2557D6]/30 text-[#2557D6] dark:text-[#93B4FF] font-extrabold'
                : 'bg-white/70 dark:bg-[#191B1F] border-[var(--border-hairline)] text-[#4B515A] dark:text-[#B4BAC4] hover:border-[var(--border-strong)] font-semibold'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5]" />
            <span>مشاور هوشمند</span>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Streak indicator */}
          <div
            title={`تداوم مطالعه: ${streak} روز پیوسته`}
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-amber-500/10 dark:bg-amber-400/12 border border-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-extrabold tabular-nums"
          >
            <Flame className="w-3.5 h-3.5 fill-amber-500 text-amber-500 shrink-0" />
            <span>{faNum(streak)} روز</span>
          </div>

          {/* User Account Login / Profile button */}
          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              title={`حساب کاربری: ${displayName} (${displayEmail})`}
              className="flex items-center gap-1.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] text-xs font-bold transition-colors cursor-pointer text-[#141619] dark:text-[#F3F4F6] min-h-[36px]"
            >
              <div className="w-6 h-6 rounded-lg bg-[#2557D6] dark:bg-[#4B7BF5] text-white flex items-center justify-center text-[10px] font-black shrink-0">
                {displayName.slice(0, 1)}
              </div>
              <span className="hidden lg:inline text-[11px] font-bold max-w-[84px] truncate">
                {displayName}
              </span>
            </button>
          )}

          {/* Sound Toggle */}
          <button
            type="button"
            onClick={() => {
              onToggleSound();
              playSound('click', !settings.soundEnabled);
            }}
            title={settings.soundEnabled ? 'صدا فعال است' : 'صدا غیرفعال است'}
            className="w-9 h-9 rounded-xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] flex items-center justify-center text-[#4B515A] dark:text-[#B4BAC4] cursor-pointer transition-colors"
            aria-label="تغییر وضعیت صدا"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[#767C86] dark:text-[#8E95A2]" />
            )}
          </button>

          {/* Theme Toggle: Light / Dark / System */}
          <button
            type="button"
            onClick={onToggleTheme}
            title={
              settings.theme === 'light'
                ? 'پوسته فعلی: روشن (کلیک برای تاریک)'
                : settings.theme === 'dark'
                ? 'پوسته فعلی: تاریک (کلیک برای خودکار/سیستم)'
                : 'پوسته فعلی: خودکار بر اساس سیستم (کلیک برای روشن)'
            }
            className="h-9 px-2.5 rounded-xl bg-white dark:bg-[#191B1F] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] flex items-center gap-1.5 cursor-pointer text-[#141619] dark:text-[#F3F4F6] transition-colors"
            aria-label="تغییر پوسته روشنایی"
          >
            {settings.theme === 'system' ? (
              <Monitor className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
            ) : isDark ? (
              <Moon className="w-4 h-4 text-amber-400" />
            ) : (
              <Sun className="w-4 h-4 text-amber-500" />
            )}
            <span className="text-[11px] font-bold hidden sm:inline">
              {settings.theme === 'system' ? 'سیستم' : isDark ? 'تاریک' : 'روشن'}
            </span>
          </button>

          {/* Command Palette Button */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="hidden sm:flex items-center gap-1.5 h-9 px-2.5 rounded-xl bg-[#F0EFEA] dark:bg-[#202328] border border-[var(--border-hairline)] text-[#767C86] dark:text-[#8E95A2] hover:text-[#141619] dark:hover:text-white text-xs font-mono transition-colors cursor-pointer"
            title="جستجوی سریع و ناوبری (Ctrl+K)"
          >
            <span className="text-[11px] font-medium">Ctrl+K</span>
            <Command className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
};
