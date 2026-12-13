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
  { id: 'scholar-boy', label: 'پسر درس‌خون', bgClass: 'bg-[#D7E6FF] dark:bg-[#1B2A4A]', src: scholarBoyPng },
  { id: 'scholar-girl', label: 'دختر پرانرژی', bgClass: 'bg-[#FFE0EA] dark:bg-[#3B1E2B]', src: scholarGirlPng },
  { id: 'smart-owl', label: 'جغد کنکوری', bgClass: 'bg-[#EFE1D0] dark:bg-[#36291D]', src: smartOwlPng },
  { id: 'glasses-fox', label: 'روباه باهوش', bgClass: 'bg-[#FFE3C8] dark:bg-[#402514]', src: glassesFoxPng },
  { id: 'cozy-cat', label: 'گربه آرام', bgClass: 'bg-[#FFF1B8] dark:bg-[#3B3014]', src: cozyCatPng },
  { id: 'happy-panda', label: 'پاندای شاد', bgClass: 'bg-[#E2EFE8] dark:bg-[#1D3028]', src: happyPandaPng },
  { id: 'cool-rabbit', label: 'خرگوش سریع', bgClass: 'bg-[#FBE6F0] dark:bg-[#352130]', src: coolRabbitPng },
  { id: 'calm-bear', label: 'خرس مهربان', bgClass: 'bg-[#EAD9C9] dark:bg-[#32241B]', src: calmBearPng },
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
      className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden flex items-center justify-center shrink-0 select-none ${className}`}
      aria-label={name}
    >
      {resolvedId==='scholar-boy' || resolvedId==='scholar-girl' ? <svg viewBox="0 0 80 80" className="w-full h-full" aria-hidden="true"><circle cx="40" cy="40" r="40" fill="var(--accent-soft)"/><path d="M12 80Q13 55 40 55T68 80" fill="var(--accent)"/><path d="M30 51h20v14q-10 9-20 0" fill="#f1cbb8"/><path d={resolvedId==='scholar-girl'?'M17 53V28Q17 5 40 5T63 28v32H17Z':'M18 37V27Q17 6 40 7T63 29v13Z'} fill="#493e3d"/><ellipse cx="40" cy="35" rx="20" ry="24" fill="#ffe4d2"/><path d="M20 29Q15 10 36 10q23-5 26 20Q50 29 43 19q-10 12-23 10" fill="#493e3d"/><path d="M29 36h7m8 0h7" stroke="#58464b" strokeWidth="2" strokeLinecap="round"/><path d="M35 47q5 4 10 0" fill="none" stroke="#b87b7e" strokeWidth="2" strokeLinecap="round"/><ellipse cx="27" cy="43" rx="4" ry="2" fill="#f4b6ad"/><ellipse cx="53" cy="43" rx="4" ry="2" fill="#f4b6ad"/>{resolvedId==='scholar-girl' && <path d="M19 24q-5 22 0 37h9q-6-17-4-34M61 24q5 22 0 37h-9q6-17 4-34" fill="#493e3d"/>}</svg> : <img
        src={meta.src}
        alt={name}
        className="w-full h-full object-contain pointer-events-none"
        loading="lazy"
      />}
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
