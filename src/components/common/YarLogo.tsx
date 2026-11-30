import React from 'react';

interface YarLogoProps {
  compact?: boolean;
  showTagline?: boolean;
}

export const YarLogo: React.FC<YarLogoProps> = ({ compact = false, showTagline = false }) => {
  return (
    <div className="inline-flex items-center gap-2.5 select-none shrink-0" dir="ltr">
      <svg
        width={compact ? 28 : 30}
        height={compact ? 28 : 30}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          x="1"
          y="1"
          width="34"
          height="34"
          rx="9"
          className="fill-[var(--accent)]"
        />
        <path
          d="M9.5 11.5C12.8 11.9 15.6 13.4 17.3 15.6V25.5C15.1 23.8 12.4 22.8 9.5 22.5V11.5Z"
          className="fill-[var(--accent-on-solid)]"
        />
        <path
          d="M26.5 11.5C23.2 11.9 20.4 13.4 18.7 15.6V25.5C20.9 23.8 23.6 22.8 26.5 22.5V11.5Z"
          className="fill-[var(--accent-on-solid)]"
          fillOpacity="0.76"
        />
      </svg>
      {!compact && (
        <div className="flex flex-col leading-none text-left">
          <span className="font-latin text-[16px] font-bold tracking-[-0.02em] text-[var(--ink-primary)]">
            YarNew
          </span>
          {showTagline && (
            <span className="text-[10.5px] font-medium text-[var(--ink-muted)] mt-0.5 font-sans">
              فضای مطالعه هوشمند
            </span>
          )}
        </div>
      )}
    </div>
  );
};
