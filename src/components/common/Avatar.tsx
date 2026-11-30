import React from 'react';
import { Check, Sparkles } from 'lucide-react';
import { AvatarId } from '../../types';

export interface AvatarPresetMeta {
  id: AvatarId;
  label: string;
  bgClass: string;
}

export const AVATAR_PRESETS: AvatarPresetMeta[] = [
  { id: 'scholar-boy', label: 'پسر درس‌خون', bgClass: 'bg-[#DCE7FF] dark:bg-[#1E2B4D]' },
  { id: 'scholar-girl', label: 'دختر پرانرژی', bgClass: 'bg-[#FBE2EE] dark:bg-[#3A2033]' },
  { id: 'smart-owl', label: 'جغد کنکوری', bgClass: 'bg-[#E5E0FF] dark:bg-[#27224A]' },
  { id: 'glasses-fox', label: 'روباه باهوش', bgClass: 'bg-[#FFE6D1] dark:bg-[#3E2718]' },
  { id: 'cozy-cat', label: 'گربه آرام', bgClass: 'bg-[#FFF0CE] dark:bg-[#3A2E17]' },
  { id: 'happy-panda', label: 'پاندای شاد', bgClass: 'bg-[#DDF5EA] dark:bg-[#19352B]' },
  { id: 'cool-rabbit', label: 'خرگوش سریع', bgClass: 'bg-[#DEF0FF] dark:bg-[#1C3146]' },
  { id: 'calm-bear', label: 'خرس مهربان', bgClass: 'bg-[#F1E4D8] dark:bg-[#342821]' },
];

const AVATAR_BG_BY_ID: Record<AvatarId, string> = AVATAR_PRESETS.reduce(
  (acc, item) => {
    acc[item.id] = item.bgClass;
    return acc;
  },
  {} as Record<AvatarId, string>
);

/**
 * Clean, sculpted 3D-style character badges with soft gradients & depth (no flat overlays).
 */
const AvatarIllustration: React.FC<{ id: AvatarId }> = ({ id }) => {
  switch (id) {
    case 'scholar-boy':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="sbSkin" cx="40%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#FFE4CC" />
              <stop offset="100%" stopColor="#F1B78F" />
            </radialGradient>
            <linearGradient id="sbShirt" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#5E82F7" />
              <stop offset="100%" stopColor="#3353C4" />
            </linearGradient>
          </defs>
          <path d="M12 64 C14 49 22 45 32 45 C42 45 50 49 52 64 Z" fill="url(#sbShirt)" />
          <path d="M26 45 L32 52 L38 45 Z" fill="#FFFFFF" opacity="0.9" />
          <circle cx="32" cy="30" r="15.5" fill="url(#sbSkin)" />
          <path d="M16 28 C16 14 25 11 33 11 C42 11 48 17 48 27 C44 21 38 20 32 21 C25 22 20 20 16 28 Z" fill="#252C48" />
          <rect x="20" y="26.5" width="10" height="8" rx="4" fill="#FFFFFF" fillOpacity="0.22" stroke="#1E243B" strokeWidth="1.9" />
          <rect x="34" y="26.5" width="10" height="8" rx="4" fill="#FFFFFF" fillOpacity="0.22" stroke="#1E243B" strokeWidth="1.9" />
          <line x1="30" y1="30.5" x2="34" y2="30.5" stroke="#1E243B" strokeWidth="1.9" />
          <circle cx="25" cy="30.5" r="1.9" fill="#1E243B" />
          <circle cx="39" cy="30.5" r="1.9" fill="#1E243B" />
          <path d="M28.5 38.5 Q32 41.5 35.5 38.5" fill="none" stroke="#8C4F3E" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'scholar-girl':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="sgSkin" cx="40%" cy="32%" r="68%">
              <stop offset="0%" stopColor="#FFE6D1" />
              <stop offset="100%" stopColor="#F2BA94" />
            </radialGradient>
            <linearGradient id="sgTop" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F4729C" />
              <stop offset="100%" stopColor="#C93B6B" />
            </linearGradient>
          </defs>
          <circle cx="19" cy="36" r="9.5" fill="#3D2430" />
          <circle cx="45" cy="36" r="9.5" fill="#3D2430" />
          <path d="M12 64 C14 49 22 45 32 45 C42 45 50 49 52 64 Z" fill="url(#sgTop)" />
          <circle cx="32" cy="30" r="15" fill="url(#sgSkin)" />
          <path d="M17 28 C17 15 24 11 32 11 C40 11 47 15 47 28 C42 21 37 19 32 21 C27 19 22 21 17 28 Z" fill="#3D2430" />
          <path d="M19 20 Q32 13 45 20" fill="none" stroke="#F4729C" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="26" cy="31" r="2.2" fill="#2A1F2D" />
          <circle cx="38" cy="31" r="2.2" fill="#2A1F2D" />
          <circle cx="26.7" cy="30.2" r="0.8" fill="#FFFFFF" />
          <circle cx="38.7" cy="30.2" r="0.8" fill="#FFFFFF" />
          <ellipse cx="22" cy="35.5" rx="2.6" ry="1.5" fill="#F48AA0" opacity="0.55" />
          <ellipse cx="42" cy="35.5" rx="2.6" ry="1.5" fill="#F48AA0" opacity="0.55" />
          <path d="M29 38.5 Q32 41.2 35 38.5" fill="none" stroke="#8C4F3E" strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );

    case 'smart-owl':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="owlBody" cx="38%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#8E79D9" />
              <stop offset="100%" stopColor="#5843A8" />
            </radialGradient>
          </defs>
          <path d="M14 21 L22 14 L26 22 Z" fill="#5843A8" />
          <path d="M50 21 L42 14 L38 22 Z" fill="#5843A8" />
          <ellipse cx="32" cy="37" rx="20" ry="20" fill="url(#owlBody)" />
          <ellipse cx="32" cy="43" rx="12" ry="11" fill="#EDE9FE" />
          <circle cx="24" cy="30" r="7.2" fill="#FFFFFF" />
          <circle cx="40" cy="30" r="7.2" fill="#FFFFFF" />
          <circle cx="24.5" cy="30" r="3.4" fill="#1E1B4B" />
          <circle cx="39.5" cy="30" r="3.4" fill="#1E1B4B" />
          <circle cx="25.5" cy="28.8" r="1.2" fill="#FFFFFF" />
          <circle cx="40.5" cy="28.8" r="1.2" fill="#FFFFFF" />
          <path d="M29 35 L35 35 L32 40.5 Z" fill="#F59E0B" />
        </svg>
      );

    case 'glasses-fox':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="foxFur" cx="40%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFA463" />
              <stop offset="100%" stopColor="#D96226" />
            </radialGradient>
          </defs>
          <path d="M13 28 L16 10 L29 21 Z" fill="#D96226" />
          <path d="M51 28 L48 10 L35 21 Z" fill="#D96226" />
          <path d="M17 25 L19 15 L26 21 Z" fill="#FFE0C7" />
          <path d="M47 25 L45 15 L38 21 Z" fill="#FFE0C7" />
          <ellipse cx="32" cy="36" rx="18" ry="16" fill="url(#foxFur)" />
          <path d="M14 37 C18 48 25 52 32 52 C26 44 24 38 14 37 Z" fill="#FFF7F0" />
          <path d="M50 37 C46 48 39 52 32 52 C38 44 40 38 50 37 Z" fill="#FFF7F0" />
          <circle cx="24" cy="33" r="4.8" fill="#FFFFFF" fillOpacity="0.22" stroke="#2D2326" strokeWidth="1.8" />
          <circle cx="40" cy="33" r="4.8" fill="#FFFFFF" fillOpacity="0.22" stroke="#2D2326" strokeWidth="1.8" />
          <line x1="28.8" y1="33" x2="35.2" y2="33" stroke="#2D2326" strokeWidth="1.8" />
          <circle cx="24" cy="33" r="2" fill="#1F181A" />
          <circle cx="40" cy="33" r="2" fill="#1F181A" />
          <ellipse cx="32" cy="42.5" rx="3" ry="2.2" fill="#1F181A" />
        </svg>
      );

    case 'cozy-cat':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="catFur" cx="40%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFE19C" />
              <stop offset="100%" stopColor="#E6A945" />
            </radialGradient>
          </defs>
          <path d="M14 31 L17 12 L29 22 Z" fill="#E6A945" />
          <path d="M50 31 L47 12 L35 22 Z" fill="#E6A945" />
          <path d="M18 28 L19.5 17 L26 22 Z" fill="#F9B1B8" />
          <path d="M46 28 L44.5 17 L38 22 Z" fill="#F9B1B8" />
          <ellipse cx="32" cy="36" rx="17.5" ry="15.5" fill="url(#catFur)" />
          <circle cx="25" cy="34" r="2.3" fill="#2A2018" />
          <circle cx="39" cy="34" r="2.3" fill="#2A2018" />
          <circle cx="25.7" cy="33.2" r="0.8" fill="#FFFFFF" />
          <circle cx="39.7" cy="33.2" r="0.8" fill="#FFFFFF" />
          <ellipse cx="32" cy="39" rx="2.4" ry="1.7" fill="#F28496" />
          <path d="M28.5 41.5 Q32 44 35.5 41.5" fill="none" stroke="#6E4726" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'happy-panda':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="pandaHead" cx="40%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#E2E8F0" />
            </radialGradient>
          </defs>
          <circle cx="17" cy="20" r="7" fill="#1E293B" />
          <circle cx="47" cy="20" r="7" fill="#1E293B" />
          <ellipse cx="32" cy="36" rx="18.5" ry="16.5" fill="url(#pandaHead)" />
          <ellipse cx="23.5" cy="34" rx="5.2" ry="6.2" transform="rotate(-15 23.5 34)" fill="#1E293B" />
          <ellipse cx="40.5" cy="34" rx="5.2" ry="6.2" transform="rotate(15 40.5 34)" fill="#1E293B" />
          <circle cx="24" cy="33.5" r="2" fill="#FFFFFF" />
          <circle cx="40" cy="33.5" r="2" fill="#FFFFFF" />
          <circle cx="24" cy="33.5" r="1" fill="#0F172A" />
          <circle cx="40" cy="33.5" r="1" fill="#0F172A" />
          <ellipse cx="32" cy="40.5" rx="2.8" ry="2" fill="#1E293B" />
          <path d="M28.5 43.5 Q32 46 35.5 43.5" fill="none" stroke="#1E293B" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'cool-rabbit':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="rabHead" cx="40%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#FFFFFF" />
              <stop offset="100%" stopColor="#DCE6F5" />
            </radialGradient>
          </defs>
          <ellipse cx="23" cy="18" rx="4.8" ry="12" transform="rotate(-8 23 18)" fill="#E2E8F0" />
          <ellipse cx="41" cy="18" rx="4.8" ry="12" transform="rotate(8 41 18)" fill="#E2E8F0" />
          <ellipse cx="23" cy="19" rx="2.3" ry="8" transform="rotate(-8 23 19)" fill="#F9B4C4" />
          <ellipse cx="41" cy="19" rx="2.3" ry="8" transform="rotate(8 41 19)" fill="#F9B4C4" />
          <ellipse cx="32" cy="39" rx="17" ry="15" fill="url(#rabHead)" />
          <circle cx="25.5" cy="37" r="2.2" fill="#1E293B" />
          <circle cx="38.5" cy="37" r="2.2" fill="#1E293B" />
          <ellipse cx="32" cy="41.5" rx="2.3" ry="1.6" fill="#F48AA0" />
          <path d="M29 44 Q32 46.5 35 44" fill="none" stroke="#475569" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );

    case 'calm-bear':
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full" aria-hidden="true">
          <defs>
            <radialGradient id="bearHead" cx="40%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#C9966B" />
              <stop offset="100%" stopColor="#8F5D38" />
            </radialGradient>
          </defs>
          <circle cx="17" cy="21" r="6.5" fill="#8F5D38" />
          <circle cx="47" cy="21" r="6.5" fill="#8F5D38" />
          <circle cx="17" cy="21" r="3.2" fill="#E8C2A2" />
          <circle cx="47" cy="21" r="3.2" fill="#E8C2A2" />
          <ellipse cx="32" cy="36" rx="18" ry="16" fill="url(#bearHead)" />
          <ellipse cx="32" cy="41" rx="7.5" ry="5.5" fill="#F3D6BC" />
          <circle cx="24.5" cy="33" r="2.2" fill="#1F1612" />
          <circle cx="39.5" cy="33" r="2.2" fill="#1F1612" />
          <ellipse cx="32" cy="39" rx="2.8" ry="2" fill="#2E1F18" />
          <path d="M29 42.5 Q32 44.5 35 42.5" fill="none" stroke="#4A3228" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
  }
};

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
  const bgClass = AVATAR_BG_BY_ID[resolvedId] ?? AVATAR_BG_BY_ID['scholar-boy'];

  return (
    <div
      className={`${SIZE_CLASSES[size]} rounded-full overflow-hidden border border-white/85 dark:border-[var(--border-strong)] shadow-xs flex items-center justify-center shrink-0 select-none ${bgClass} ${className}`}
      aria-label={name}
    >
      <AvatarIllustration id={resolvedId} />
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
