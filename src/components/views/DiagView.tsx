import React, { useState, useEffect } from 'react';
import {
  Activity,
  Cpu,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Database,
  Target,
  HardDrive,
  ShieldCheck,
  Layers,
} from 'lucide-react';
import { AppSettings, Exam, MistakeCard, Session } from '../../types';
import { faNum, studyDayKey } from '../../lib/jalali';

interface DiagViewProps {
  settings: AppSettings;
  sessions: Session[];
  exams: Exam[];
  mistakes: MistakeCard[];
  onRefresh: () => void;
}

export const DiagView: React.FC<DiagViewProps> = ({
  settings,
  sessions,
  exams,
  mistakes,
  onRefresh,
}) => {
  const [approximateSize, setApproximateSize] = useState('0');

  useEffect(() => {
    if (typeof window !== 'undefined') {
      try {
        const totalStr =
          JSON.stringify(sessions) +
          JSON.stringify(exams) +
          JSON.stringify(mistakes) +
          JSON.stringify(settings);
        const kb = (totalStr.length / 1024).toFixed(1);
        setApproximateSize(kb);
      } catch (_) {}
    }
  }, [sessions, exams, mistakes, settings]);

  const hasWakeLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator;
  const hasVibration = typeof navigator !== 'undefined' && 'vibrate' in navigator;
  const hasAudioContext =
    typeof window !== 'undefined' &&
    ('AudioContext' in window || 'webkitAudioContext' in window);

  const stats = [
    { label: 'جلسات ثبت‌شده', value: faNum(sessions.length), icon: Database, tone: 'is-blue', hint: 'دفتر مطالعه' },
    { label: 'کارنامه‌ها', value: faNum(exams.length), icon: Target, tone: 'is-violet', hint: 'آزمون‌های ثبت‌شده' },
    { label: 'کارت‌های لایتنر', value: faNum(mistakes.length), icon: Layers, tone: 'is-amber', hint: 'در جعبه مرور' },
    {
      label: 'حجم حافظه محلی',
      value: `${faNum(approximateSize)} KB`,
      icon: HardDrive,
      tone: 'is-emerald',
      hint: 'داده‌های روی این دستگاه',
      ltr: true,
    },
  ];

  const features = [
    { label: 'روشن نگه‌داشتن صفحه (Wake Lock)', ok: hasWakeLock, okText: 'پشتیبانی می‌شود', noText: 'پشتیبانی نمی‌شود' },
    { label: 'موتور صوتی Web Audio API', ok: hasAudioContext, okText: 'پشتیبانی می‌شود', noText: 'پشتیبانی نمی‌شود' },
    { label: 'موتور لرزش لمسی (Vibration)', ok: hasVibration, okText: 'پشتیبانی می‌شود', noText: 'غیرفعال در دسکتاپ' },
  ];

  return (
    <div className="diag-view space-y-4 sm:space-y-5 pb-12 animate-in fade-in duration-200">
      <section className="diag-hero relative overflow-hidden rounded-[26px] border p-4 sm:p-5">
        <div className="relative z-[1] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="diag-eyebrow inline-flex items-center gap-1.5 text-[11px] font-extrabold">
              <Activity className="w-3.5 h-3.5" />
              عیب‌یابی و وضعیت
            </span>
            <h1 className="text-base sm:text-xl font-black text-[var(--ink-primary)] leading-tight flex items-center gap-2">
              <span>سلامت سیستم</span>
            </h1>
            <p className="text-[11.5px] font-semibold text-[var(--ink-secondary)] leading-relaxed">
              وضعیت پایداری داده‌های آفلاین، قابلیت‌های مرورگر و حافظه محلی
            </p>
          </div>
          <span className="diag-hero-icon shrink-0" aria-hidden="true">
            <Activity className="w-5 h-5" />
          </span>
        </div>
        <div className="relative z-[1] mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onRefresh}
            className="diag-refresh cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بازخوانی حافظه</span>
          </button>
          <span className="diag-hero-chip">
            <ShieldCheck className="w-3.5 h-3.5" />
            داده‌ها فقط روی همین دستگاه ذخیره می‌شوند
          </span>
        </div>
      </section>

      <div className="diag-stats grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {stats.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.label} className={`diag-stat editorial-card ${s.tone} p-3.5 sm:p-4`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <span className="diag-stat-label block text-[11px] font-bold text-[var(--ink-muted)] mb-1">
                    {s.label}
                  </span>
                  <span
                    className="diag-stat-value block text-xl sm:text-2xl font-black font-mono text-[var(--ink-primary)] tabular-nums"
                    dir={s.ltr ? 'ltr' : undefined}
                  >
                    {s.value}
                  </span>
                </div>
                <span className="diag-stat-icon shrink-0" aria-hidden="true">
                  <Icon className="w-4 h-4" />
                </span>
              </div>
              <span className="diag-stat-hint block text-[10.5px] font-semibold text-[var(--ink-muted)] mt-1.5">
                {s.hint}
              </span>
            </div>
          );
        })}
      </div>

      <section className="diag-panel editorial-card p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center gap-2.5 pb-3 border-b border-[var(--border-hairline)]">
          <span className="diag-panel-icon" aria-hidden="true">
            <Cpu className="w-4 h-4" />
          </span>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)] leading-tight">
              پشتیبانی از فناوری‌های مرورگر
            </h2>
            <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5">
              قابلیت‌هایی که مرورگر فعلی برای تجربه مطالعه در اختیار برنامه می‌گذارد
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {features.map((row) => (
            <div
              key={row.label}
              className={`diag-feature flex items-center justify-between gap-2.5 p-3.5 rounded-xl ${row.ok ? 'is-ok' : 'is-warn'}`}
            >
              <span className="font-bold text-[var(--ink-primary)] leading-relaxed">{row.label}</span>
              <span className="diag-feature-pill shrink-0 inline-flex items-center gap-1">
                {row.ok ? (
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{row.ok ? row.okText : row.noText}</span>
              </span>
            </div>
          ))}

          <div className="diag-feature is-neutral flex items-center justify-between gap-2.5 p-3.5 rounded-xl">
            <span className="font-bold text-[var(--ink-primary)]">مرز شبانه‌روز (۵ صبح)</span>
            <span className="diag-feature-pill shrink-0 inline-flex items-center gap-1" dir="ltr">
              {studyDayKey()}
            </span>
          </div>
        </div>
      </section>

      <section className="diag-device editorial-card p-4 sm:p-5">
        <div className="flex items-start gap-2.5">
          <span className="diag-panel-icon is-violet" aria-hidden="true">
            <ShieldCheck className="w-4 h-4" />
          </span>
          <div className="min-w-0 flex-1 space-y-2">
            <div>
              <h2 className="text-xs font-extrabold text-[var(--ink-primary)] leading-tight">
                شناسه یکتای دستگاه (Device ID)
              </h2>
              <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] mt-0.5 leading-relaxed">
                این شناسه برای اتصال پشتیبان ابری و همگام‌سازی امن بین دستگاه‌ها استفاده می‌شود.
              </p>
            </div>
            <code dir="ltr" className="diag-device-id block text-left">
              {settings.deviceId || '—'}
            </code>
          </div>
        </div>
      </section>
    </div>
  );
};
