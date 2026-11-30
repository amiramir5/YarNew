import React, { useRef } from 'react';
import { LiquidSloshTrack } from '../motion/LiquidSloshIndicator';

export interface LiquidTabOption<T extends string> {
  id: T;
  label: string;
  icon?: React.FC<{ className?: string }>;
}

interface LiquidModeTabsProps<T extends string> {
  options: LiquidTabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  liquidBackground?: string;
  className?: string;
}

/**
 * Tactile segmented glass vessel switcher powered by `LiquidSloshTrack`.
 * Liquid fills the selected chamber at rest, surges and stretches across
 * intermediate dividers when switching modes, splashes gently upon impact,
 * and settles flat and calm—keeping Persian typography sharp above the surface.
 */
export function LiquidModeTabs<T extends string>({
  options,
  value,
  onChange,
  liquidBackground = 'var(--accent)',
  className = '',
}: LiquidModeTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.id === value)
  );
  const layoutSignature = options.map((o) => `${o.id}:${o.label}`).join('|');

  return (
    <div
      className={`relative w-full max-w-[390px] mx-auto p-1.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] shadow-[inset_0_1px_2px_rgba(0,0,0,0.03),0_6px_20px_-8px_var(--accent-shadow)] ${className}`}
    >
      <div
        ref={containerRef}
        role="tablist"
        aria-label="حالت تایمر تمرکز"
        className="relative grid grid-cols-3 gap-1 rounded-xl overflow-hidden bg-[var(--bg-subtle)]/75 border border-[var(--border-hairline)]/55 shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]"
      >
        <LiquidSloshTrack
          containerRef={containerRef}
          tabRefs={tabRefs}
          activeIndex={activeIndex}
          layoutSignature={layoutSignature}
          liquidBackground={liquidBackground}
          borderRadius={10}
          tabCount={options.length}
        />

        {options.map((opt, idx) => {
          const active = opt.id === value;
          const Icon = opt.icon;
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
              className={`relative z-10 h-[38px] px-2 rounded-[10px] flex items-center justify-center gap-1.5 text-xs font-bold whitespace-nowrap cursor-pointer select-none transition-colors duration-200 ${
                active
                  ? 'text-[var(--accent-on-solid)] shadow-xs'
                  : 'text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]'
              }`}
              style={active ? { background: liquidBackground } : undefined}
            >
              {Icon && (
                <Icon
                  className={`w-3.5 h-3.5 shrink-0 transition-transform duration-200 ${
                    active ? 'scale-105' : 'opacity-75'
                  }`}
                />
              )}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
