import React from 'react';
import { LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  kicker?: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  kicker,
  title,
  subtitle,
  action,
  className = '',
}) => (
  <header className={`flex flex-col sm:flex-row sm:items-end justify-between gap-3 ${className}`}>
    <div className="min-w-0">
      {kicker && (
        <span className="inline-block text-[11px] font-bold tracking-wide text-[#2557D6] dark:text-[#5B8AF5] mb-1">
          {kicker}
        </span>
      )}
      <h1 className="text-xl sm:text-2xl font-black tracking-tight text-[#141619] dark:text-[#F3F4F6] leading-snug">
        {title}
      </h1>
      {subtitle && (
        <p className="text-xs sm:text-[13px] text-[#767C86] dark:text-[#8E95A2] mt-1 leading-relaxed">
          {subtitle}
        </p>
      )}
    </div>
    {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
  </header>
);

interface BentoCardProps {
  children: React.ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  subtle?: boolean;
  onClick?: () => void;
}

export const BentoCard: React.FC<BentoCardProps> = ({
  children,
  className = '',
  padding = 'md',
  subtle = false,
  onClick,
}) => {
  const padMap = {
    none: '',
    sm: 'p-3.5',
    md: 'p-4 sm:p-5',
    lg: 'p-5 sm:p-6',
  };

  const baseClass = subtle ? 'editorial-card-subtle' : 'editorial-card';
  const interactive = onClick ? 'cursor-pointer hover:border-[#2557D6]/30 dark:hover:border-[#5B8AF5]/35 active:scale-[0.99]' : '';

  return (
    <div onClick={onClick} className={`${baseClass} ${padMap[padding]} ${interactive} ${className}`}>
      {children}
    </div>
  );
};

interface EditorialEmptyStateProps {
  illustrationSrc?: string;
  illustrationAlt?: string;
  icon?: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

export const EditorialEmptyState: React.FC<EditorialEmptyStateProps> = ({
  illustrationSrc,
  illustrationAlt = '',
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}) => (
  <div className={`editorial-card-subtle p-6 sm:p-8 text-center flex flex-col items-center justify-center ${className}`}>
    {illustrationSrc ? (
      <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden mb-4 bg-[#F7F7F5] dark:bg-[#1E2025] border border-[var(--border-hairline)] shadow-xs">
        <img
          src={illustrationSrc}
          alt={illustrationAlt || title}
          className="w-full h-full object-cover dark:brightness-95"
          loading="lazy"
        />
      </div>
    ) : Icon ? (
      <div className="w-12 h-12 rounded-2xl bg-[#2557D6]/10 dark:bg-[#5B8AF5]/15 text-[#2557D6] dark:text-[#5B8AF5] flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" strokeWidth={2} />
      </div>
    ) : null}

    <h3 className="text-sm sm:text-base font-extrabold text-[#141619] dark:text-[#F3F4F6]">
      {title}
    </h3>
    <p className="text-xs text-[#767C86] dark:text-[#8E95A2] mt-1.5 max-w-xs leading-relaxed">
      {description}
    </p>
    {actionLabel && onAction && (
      <button
        type="button"
        onClick={onAction}
        className="mt-4 px-4 py-2.5 rounded-xl neu-btn-primary text-xs font-bold cursor-pointer min-h-[40px]"
      >
        {actionLabel}
      </button>
    )}
  </div>
);

interface SegmentedTabsProps<T extends string> {
  options: Array<{ id: T; label: string; badge?: number | string }>;
  value: T;
  onChange: (val: T) => void;
  className?: string;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  className = '',
}: SegmentedTabsProps<T>) {
  return (
    <div
      className={`inline-flex items-center p-1 rounded-2xl bg-[#F0EFEA] dark:bg-[#191B1F] border border-[var(--border-hairline)] gap-1 overflow-x-auto no-scrollbar max-w-full ${className}`}
    >
      {options.map((opt) => {
        const active = opt.id === value;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 min-h-[36px] ${
              active
                ? 'bg-white dark:bg-[#252830] text-[#141619] dark:text-[#F3F4F6] shadow-xs border border-[var(--border-hairline)]'
                : 'text-[#767C86] dark:text-[#8E95A2] hover:text-[#141619] dark:hover:text-white'
            }`}
          >
            <span>{opt.label}</span>
            {opt.badge !== undefined && (
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                  active
                    ? 'bg-[#2557D6]/12 text-[#2557D6] dark:bg-[#5B8AF5]/20 dark:text-[#93B4FF]'
                    : 'bg-black/5 dark:bg-white/10 text-[#767C86] dark:text-[#8E95A2]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
