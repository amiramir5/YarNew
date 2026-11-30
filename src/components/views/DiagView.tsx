import React, { useState, useEffect } from 'react';
import {
  Activity,
  Cpu,
  RefreshCw,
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

  return (
    <div className="space-y-4 sm:space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <span className="inline-block text-[11px] font-bold text-[#2557D6] dark:text-[#5B8AF5] mb-0.5">
            عیب‌یابی و وضعیت
          </span>
          <h1 className="text-xl sm:text-2xl font-black text-[#141619] dark:text-[#F3F4F6] flex items-center gap-2">
            <span>سلامت سیستم</span>
            <Activity className="w-5 h-5 text-[#0F9D68] dark:text-[#22C58B]" />
          </h1>
          <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-0.5">
            وضعیت پایداری داده‌های آفلاین، قابلیت‌های مرورگر و حافظه محلی
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="h-9 px-3.5 rounded-xl neu-btn-secondary text-xs font-bold flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className="w-3.5 h-3.5 text-[#2557D6] dark:text-[#5B8AF5]" />
          <span>بازخوانی حافظه</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="editorial-card p-3.5 sm:p-4">
          <span className="block text-[11px] font-bold text-[#767C86] dark:text-[#8E95A2] mb-1">جلسات ثبت‌شده</span>
          <span className="text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {faNum(sessions.length)}
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <span className="block text-[11px] font-bold text-[#767C86] dark:text-[#8E95A2] mb-1">کارنامه‌ها</span>
          <span className="text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {faNum(exams.length)}
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <span className="block text-[11px] font-bold text-[#767C86] dark:text-[#8E95A2] mb-1">کارت‌های لایتنر</span>
          <span className="text-2xl font-black font-mono text-[#141619] dark:text-[#F3F4F6] tabular-nums">
            {faNum(mistakes.length)}
          </span>
        </div>

        <div className="editorial-card p-3.5 sm:p-4">
          <span className="block text-[11px] font-bold text-[#767C86] dark:text-[#8E95A2] mb-1">حجم حافظه محلی</span>
          <span className="text-2xl font-black font-mono text-[#2557D6] dark:text-[#5B8AF5] tabular-nums" dir="ltr">
            {faNum(approximateSize)} KB
          </span>
        </div>
      </div>

      <div className="editorial-card p-4 sm:p-5 space-y-4">
        <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
          <Cpu className="w-4 h-4 text-[#2557D6] dark:text-[#5B8AF5]" />
          <h2 className="text-xs sm:text-sm font-extrabold text-[#141619] dark:text-[#F3F4F6]">
            پشتیبانی از فناوری‌های مرورگر
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {[
            { label: 'روشن نگه‌داشتن صفحه (Wake Lock)', ok: hasWakeLock, okText: 'پشتیبانی می‌شود', noText: 'پشتیبانی نمی‌شود' },
            { label: 'موتور صوتی Web Audio API', ok: hasAudioContext, okText: 'پشتیبانی می‌شود', noText: 'پشتیبانی نمی‌شود' },
            { label: 'موتور لرزش لمسی (Vibration)', ok: hasVibration, okText: 'پشتیبانی می‌شود', noText: 'غیرفعال در دسکتاپ' },
          ].map((row, idx) => (
            <div key={idx} className="p-3.5 rounded-xl editorial-card-subtle flex items-center justify-between gap-2">
              <span className="font-bold text-[#141619] dark:text-[#F3F4F6]">{row.label}</span>
              <span className={`font-bold shrink-0 ${row.ok ? 'text-[#0F9D68] dark:text-[#22C58B]' : 'text-amber-600 dark:text-amber-400'}`}>
                {row.ok ? row.okText : row.noText}
              </span>
            </div>
          ))}

          <div className="p-3.5 rounded-xl editorial-card-subtle flex items-center justify-between gap-2">
            <span className="font-bold text-[#141619] dark:text-[#F3F4F6]">مرز شبانه‌روز (۵ صبح)</span>
            <span className="font-mono font-bold text-[#2557D6] dark:text-[#5B8AF5] tabular-nums">
              {studyDayKey()}
            </span>
          </div>
        </div>

        <div className="pt-1 text-[11px] text-[#767C86] dark:text-[#8E95A2] font-mono">
          Device ID: {settings.deviceId.slice(0, 16)}…
        </div>
      </div>
    </div>
  );
};
