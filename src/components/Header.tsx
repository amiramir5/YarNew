import React, { useEffect, useState } from 'react';
import {
  Flame,
  Moon,
  Sun,
  Monitor,
  Volume2,
  VolumeX,
  Search,
  Users,
  Sparkles,
  Cloud,
  CloudOff,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { getSyncStatus, subscribeToSyncStatus, type SyncStatus } from '../lib/cloudSync';
import { formatPersianDate, studyDayKey, faNum } from '../lib/jalali';
import { playSound } from '../lib/audio';
import { AppSettings, ViewId } from '../types';
import { getCoupleSettings } from '../lib/coupleSync';
import { useAuth } from '../hooks/useAuth';
import { YarLogo } from './common/YarLogo';
import { Avatar } from './common/Avatar';
import { ThemeSwitch } from './common/ThemeSwitch';

interface HeaderProps {
  settings: AppSettings;
  streak: number;
  activeView: ViewId;
  onNavigate: (view: ViewId) => void;
  onToggleTheme: () => void;
  onSelectTheme: (theme: AppSettings['theme']) => void;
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
  onSelectTheme,
  onToggleSound,
  onOpenCommandPalette,
  onOpenAuth,
}) => {
  const today = studyDayKey();
  const dateFormatted = formatPersianDate(today, 'weekday');
  const isDark =
    settings.theme === 'dark' ||
    (settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);
  const couple = getCoupleSettings();
  const { name: authName, email: authEmail } = useAuth();
  const displayName = authName || couple.myName;
  const displayEmail = authEmail || couple.myEmail;
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() => getSyncStatus());
  useEffect(() => subscribeToSyncStatus(setSyncStatus), []);

  const syncLabel: Record<SyncStatus, string> = {
    synced: 'همگام',
    syncing: 'در حال همگام‌سازی',
    pending: 'در انتظار همگام‌سازی',
    error: 'خطای همگام‌سازی',
  };
  const syncTitle: Record<SyncStatus, string> = {
    synced: 'همه تغییرات با فضای ابری همگام است',
    syncing: 'در حال ارسال و دریافت تغییرات از فضای ابری',
    pending: 'تغییرات محلی در صف همگام‌سازی هستند و پس از اتصال ارسال می‌شوند',
    error: 'همگام‌سازی با خطا مواجه شد؛ تغییرات در صف تلاش مجدد باقی مانده‌اند',
  };

  return (
    <header className="app-header sticky top-0 z-40 w-full bg-[var(--bg-surface)] pt-safe transition-colors">
      <div className="max-w-7xl mx-auto px-3.5 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Brand & Date */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-right group cursor-pointer min-w-0"
            aria-label="بازگشت به خانه"
          >
            <YarLogo showTagline />
          </button>
          <span className="hidden md:inline-block h-5 w-px bg-[var(--border-hairline)]" />
          <p className="hidden md:block text-xs text-[var(--ink-secondary)] font-medium truncate">
            {dateFormatted}
          </p>
        </div>

        {/* Desktop Quick Pills */}
        <div className="hidden lg:flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('couple')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl whitespace-nowrap transition-all cursor-pointer border ${
              activeView === 'couple'
                ? 'bg-[var(--accent-soft)] border-[var(--border-strong)] text-[var(--accent-ink)] font-bold'
                : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] font-semibold'
            }`}
          >
            <Users className="w-3.5 h-3.5 text-[var(--success)]" />
            <span>مطالعه اشتراکی</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('ai')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl transition-all cursor-pointer border ${
              activeView === 'ai'
                ? 'bg-[var(--accent-soft)] border-[var(--border-strong)] text-[var(--accent-ink)] font-bold'
                : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)] font-semibold'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
            <span>مشاور هوشمند</span>
          </button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {displayEmail && (
            <div
              role="status"
              aria-live="polite"
              title={syncTitle[syncStatus]}
              className={`flex items-center gap-1 px-2 py-1.5 rounded-xl border text-[10px] sm:text-[11px] font-bold shrink-0 ${
                syncStatus === 'error'
                  ? 'bg-[var(--danger-soft,var(--bg-subtle))] border-[var(--danger,#ef4444)]/30 text-[var(--danger,#ef4444)]'
                  : syncStatus === 'synced'
                    ? 'bg-[var(--success-soft,var(--bg-subtle))] border-[var(--success)]/25 text-[var(--success)]'
                    : 'bg-[var(--warning-soft,var(--bg-subtle))] border-[var(--warning)]/25 text-[var(--warning)]'
              }`}
            >
              {syncStatus === 'synced' ? (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              ) : syncStatus === 'syncing' ? (
                <RefreshCw className="w-3.5 h-3.5 shrink-0 animate-spin" />
              ) : syncStatus === 'error' ? (
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden sm:inline">{syncLabel[syncStatus]}</span>
            </div>
          )}

          {/* Streak indicator */}
          <div
            title={`تداوم مطالعه: ${streak} روز پیوسته`}
            className="hidden sm:flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[var(--warning-soft)] border border-[var(--warning)]/20 text-[var(--warning)] text-[11px] font-bold tabular-nums shrink-0"
          >
            <Flame className="w-3.5 h-3.5 fill-current shrink-0" />
            <span>{faNum(streak)} روز</span>
          </div>

          {/* User Account Login / Profile button */}
          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              title={`حساب کاربری: ${displayName} (${displayEmail})`}
              className="flex items-center gap-2 p-1 sm:px-2 sm:py-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] text-xs font-bold transition-colors cursor-pointer text-[var(--ink-primary)] min-h-[36px]"
            >
              <Avatar
                name={displayName}
                avatarId={settings.avatarId}
                size="sm"
                className="w-7 h-7 rounded-lg"
              />
              <span className="hidden lg:inline text-[11px] font-bold max-w-[88px] truncate">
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
            className="w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-hover)] flex items-center justify-center text-[var(--ink-secondary)] cursor-pointer transition-colors"
            aria-label="تغییر وضعیت صدا"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[var(--accent-ink)]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[var(--ink-muted)]" />
            )}
          </button>

          {/* Quick Search Button */}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="flex items-center justify-center w-9 h-9 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            title="جستجوی سریع و ناوبری"
            aria-label="جستجوی سریع"
          >
            <Search className="w-4 h-4" />
          </button>
        </div>
      </div>
    </header>
  );
};
