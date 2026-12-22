import React, { useEffect, useState } from 'react';
import {
  Moon,
  Sun,
  Volume2,
  VolumeX,
  Search,
  Cloud,
  CloudOff,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import { getSyncStatus, subscribeToSyncStatus, type SyncStatus } from '../lib/cloudSync';
import { playSound } from '../lib/audio';
import { AppSettings, ViewId } from '../types';
import { getCoupleSettings } from '../lib/coupleSync';
import { useAuth } from '../hooks/useAuth';
import { Avatar } from './common/Avatar';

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
  onStorage: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  settings,
  onNavigate,
  onSelectTheme,
  onToggleSound,
  onOpenCommandPalette,
  onOpenAuth,
  onStorage,
}) => {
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
    synced: 'صف ارسال خالی است؛ بررسی وضعیت و پشتیبان‌گیری',
    syncing: 'در حال ارسال و دریافت تغییرات از فضای ابری',
    pending: 'تغییرات محلی در صف همگام‌سازی هستند و پس از اتصال ارسال می‌شوند',
    error: 'همگام‌سازی با خطا مواجه شد؛ بررسی وضعیت',
  };
  const syncToneClass =
    syncStatus === 'synced'
      ? 'is-synced'
      : syncStatus === 'error'
        ? 'is-error'
        : syncStatus === 'pending'
          ? 'is-pending'
          : 'is-syncing';

  return (
    <header className="rn-header">
      <div className="rn-header-inner">
        <button
          type="button"
          className="rn-brand"
          onClick={() => onNavigate('home')}
          aria-label="بازگشت به خانه"
        >
          <span className="rn-brand-mark" aria-hidden="true">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M12 7v14" />
              <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
            </svg>
          </span>
          <span className="rn-brand-text">
            <b>YarNew</b>
            <small>فضای مطالعهٔ هوشمند</small>
          </span>
        </button>

        <div className="rn-header-actions">
          <button
            type="button"
            className="rn-theme-btn"
            onClick={() => onSelectTheme(isDark ? 'light' : 'dark')}
            title={isDark ? 'تغییر به نمای روشن' : 'تغییر به نمای تاریک'}
            aria-label={isDark ? 'نمای روشن' : 'نمای تاریک'}
          >
            {isDark ? <Sun aria-hidden="true" /> : <Moon aria-hidden="true" />}
            <span>{isDark ? 'نمای روشن' : 'نمای تاریک'}</span>
          </button>

          {displayEmail && (
            <button
              type="button"
              onClick={onStorage}
              aria-label={`وضعیت ذخیره‌سازی و پشتیبان‌گیری؛ ${syncLabel[syncStatus]}`}
              title={syncTitle[syncStatus]}
              className={`rn-sync-chip ${syncToneClass}`}
            >
              {syncStatus === 'synced' ? (
                <Cloud aria-hidden="true" />
              ) : syncStatus === 'syncing' ? (
                <RefreshCw className="animate-spin" aria-hidden="true" />
              ) : syncStatus === 'error' ? (
                <AlertCircle aria-hidden="true" />
              ) : (
                <CloudOff aria-hidden="true" />
              )}
              <span role="status" aria-live="polite">{syncLabel[syncStatus]}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onToggleSound();
              playSound('click', !settings.soundEnabled);
            }}
            title={settings.soundEnabled ? 'صدا فعال است' : 'صدا غیرفعال است'}
            className="rn-icon-btn"
            aria-label="تغییر وضعیت صدا"
          >
            {settings.soundEnabled ? (
              <Volume2 aria-hidden="true" />
            ) : (
              <VolumeX aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="rn-icon-btn"
            title="جستجوی سریع و ناوبری"
            aria-label="جستجوی سریع"
          >
            <Search aria-hidden="true" />
          </button>

          {onOpenAuth && (
            <button
              type="button"
              onClick={onOpenAuth}
              title={`حساب کاربری: ${displayName} (${displayEmail})`}
              className="rn-profile-btn"
              aria-label="حساب کاربری"
            >
              <Avatar
                name={displayName || 'کاربر'}
                avatarId={settings.avatarId}
                size="sm"
              />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
