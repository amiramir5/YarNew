import React, { useRef } from 'react';
import { toPersianDigits } from '../../utils/persian';
import { LiquidSloshTrack } from '../motion/LiquidSloshIndicator';

export interface TabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

interface TabsProps<T extends string> {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  compact?: boolean;
  className?: string;
}

export function Tabs<T extends string>({
  options,
  value,
  onChange,
  compact = false,
  className = '',
}: TabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.id === value)
  );
  const layoutSignature = options
    .map((o) => `${o.id}:${o.label}:${o.count ?? ''}`)
    .join('|');

  return (
    <div
      className={`inline-flex max-w-full rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]/85 shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden ${className}`}
    >
      <div
        ref={containerRef}
        role="tablist"
        className={`relative flex items-center gap-0.5 sm:gap-1 p-1 w-full ${
          compact ? 'flex-nowrap justify-between sm:justify-start' : 'flex-nowrap'
        }`}
      >
        <LiquidSloshTrack
          containerRef={containerRef}
          tabRefs={tabRefs}
          activeIndex={activeIndex}
          layoutSignature={layoutSignature}
          borderRadius={8}
          tabCount={options.length}
        />

        {options.map((opt, idx) => {
          const active = opt.id === value;
          return (
            <button
              key={opt.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onChange(opt.id)}
              className={`relative z-10 rounded-lg font-semibold transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer min-h-[34px] flex items-center justify-center gap-1 ${
                compact
                  ? 'px-2 sm:px-3 py-1.5 text-[10.5px] sm:text-xs'
                  : 'px-2.5 sm:px-3.5 py-1.5 sm:py-2 text-[11px] sm:text-xs'
              } ${
                active
                  ? 'text-[var(--accent-on-solid)]'
                  : 'text-[#5E6582] dark:text-[#A4ABC4] hover:text-[#171B36] dark:hover:text-white'
              }`}
            >
              <span>{opt.label}</span>
              {opt.count !== undefined && (
                <span
                  className={`text-[10px] sm:text-[11px] tabular-nums ${
                    active
                      ? 'text-[var(--accent-on-solid)]/80'
                      : 'text-[#7A819E] dark:text-[#868EAC]'
                  }`}
                >
                  ({toPersianDigits(opt.count)})
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
