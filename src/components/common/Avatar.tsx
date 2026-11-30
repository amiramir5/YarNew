import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { AvatarId } from '../../types';

import scholarBoyPng from '../../assets/avatars/scholar-boy.png';
import scholarGirlPng from '../../assets/avatars/scholar-girl.png';
import smartOwlPng from '../../assets/avatars/smart-owl.png';
import glassesFoxPng from '../../assets/avatars/glasses-fox.png';
import cozyCatPng from '../../assets/avatars/cozy-cat.png';
import happyPandaPng from '../../assets/avatars/happy-panda.png';
import coolRabbitPng from '../../assets/avatars/cool-rabbit.png';
import calmBearPng from '../../assets/avatars/calm-bear.png';

export interface AvatarPresetMeta {
  id: AvatarId;
  label: string;
  bgClass: string;
  src: string;
}

export const AVATAR_PRESETS: AvatarPresetMeta[] = [
  { id: 'scholar-boy', label: 'پسر درس‌خون', bgClass: 'bg-[#DCE7FF] dark:bg-[#1E2B4D]', src: scholarBoyPng },
  { id: 'scholar-girl', label: 'دختر پرانرژی', bgClass: 'bg-[#FBE2EE] dark:bg-[#3A2033]', src: scholarGirlPng },
  { id: 'smart-owl', label: 'جغد کنکوری', bgClass: 'bg-[#E5E0FF] dark:bg-[#27224A]', src: smartOwlPng },
  { id: 'glasses-fox', label: 'روباه باهوش', bgClass: 'bg-[#FFE6D1] dark:bg-[#3E2718]', src: glassesFoxPng },
  { id: 'cozy-cat', label: 'گربه آرام', bgClass: 'bg-[#FFF0CE] dark:bg-[#3A2E17]', src: cozyCatPng },
  { id: 'happy-panda', label: 'پاندای شاد', bgClass: 'bg-[#DDF5EA] dark:bg-[#19352B]', src: happyPandaPng },
  { id: 'cool-rabbit', label: 'خرگوش سریع', bgClass: 'bg-[#DEF0FF] dark:bg-[#1C3146]', src: coolRabbitPng },
  { id: 'calm-bear', label: 'خرس مهربان', bgClass: 'bg-[#F1E4D8] dark:bg-[#342821]', src: calmBearPng },
];

const AVATAR_BY_ID: Record<AvatarId, AvatarPresetMeta> = AVATAR_PRESETS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AvatarId, AvatarPresetMeta>
);

interface AvatarProps {
  name: string;
  avatarId?: AvatarId;
  variant?: 'student' | 'partner' | 'bot';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  sm: 'w-8 h-8',
  md: 'w-9 h-9',
  lg: 'w-11 h-11',
  xl: 'w-14 h-14',
};

export const Avatar: React.FC<AvatarProps> = ({
  name,
  avatarId,
  variant = 'student',
  size = 'md',
  className = '',
}) => {
  if (variant === 'bot') {
    return (
      <div
        className={`${SIZE_CLASSES[size]} rounded-lg bg-[var(--accent-soft)] text-[var(--accent-ink)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 ${className}`}
        aria-label={name}
      >
        <Sparkles className="w-4 h-4" />
      </div>
    );
  }

  const resolvedId: AvatarId =
    avatarId ?? (variant === 'partner' ? 'glasses-fox' : 'scholar-boy');
  const meta = AVATAR_BY_ID[resolvedId] ?? AVATAR_BY_ID['scholar-boy'];

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden border border-white/85 dark:border-[var(--border-strong)] shadow-xs flex items-center justify-center shrink-0 select-none ${meta.bgClass} ${className}`}
      aria-label={name}
    >
      <img
        src={meta.src}
        alt={name}
        className="w-[84%] h-[84%] object-contain drop-shadow-xs pointer-events-none"
        loading="lazy"
      />
    </div>
  );
};

interface AvatarPickerGridProps {
  value?: AvatarId;
  onChange: (id: AvatarId) => void;
  compact?: boolean;
}

export const AvatarPickerGrid: React.FC<AvatarPickerGridProps> = ({
  value = 'scholar-boy',
  onChange,
  compact = false,
}) => {
  return (
    <div className={`grid grid-cols-4 ${compact ? 'gap-2' : 'gap-2.5'}`}>
      {AVATAR_PRESETS.map((preset) => {
        const selected = value === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onChange(preset.id)}
            aria-pressed={selected}
            title={preset.label}
            className={`relative flex flex-col items-center justify-center gap-1.5 rounded-2xl border transition-all active:scale-95 cursor-pointer ${
              compact ? 'p-1.5' : 'p-2.5'
            } ${
              selected
                ? 'bg-[var(--accent-soft)] border-[var(--accent)] shadow-xs'
                : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] hover:border-[var(--accent)]/50'
            }`}
          >
            <Avatar name={preset.label} avatarId={preset.id} size={compact ? 'md' : 'lg'} />
            {!compact && (
              <span
                className={`text-[10px] font-semibold text-center leading-tight max-w-full ${
                  selected ? 'text-[var(--accent-ink)]' : 'text-[var(--ink-secondary)]'
                }`}
              >
                {preset.label}
              </span>
            )}
            {selected && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 rounded-full bg-[var(--accent)] text-[var(--accent-on-solid)] flex items-center justify-center shadow-xs">
                <Check className="w-2.5 h-2.5 stroke-[3]" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
};
