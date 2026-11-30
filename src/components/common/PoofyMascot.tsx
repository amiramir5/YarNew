import React from 'react';
import poofyIdleImg from '../../assets/characters/poofy-idle.jpg';
import poofyFocusImg from '../../assets/characters/poofy-focus.jpg';
import poofyThinkingImg from '../../assets/characters/poofy-thinking.jpg';

export type PoofyMood =
  | 'idle'
  | 'happy'
  | 'talking'
  | 'thinking'
  | 'worried'
  | 'sleepy'
  | 'focus'
  | 'curious';

export type PoofyEyeStyle = 'vertical' | 'round';

interface PoofyMascotProps {
  mood?: PoofyMood;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  eyeStyle?: PoofyEyeStyle;
  onClick?: () => void;
  className?: string;
  showSparkles?: boolean;
}

export const PoofyMascot: React.FC<PoofyMascotProps> = ({
  mood = 'idle',
  size = 'md',
  onClick,
  className = '',
}) => {
  const sizeMap = {
    xs: 'w-8 h-8 rounded-xl',
    sm: 'w-12 h-12 rounded-2xl',
    md: 'w-16 h-16 rounded-2xl',
    lg: 'w-24 h-24 rounded-3xl',
    xl: 'w-28 h-28 sm:w-32 sm:h-32 rounded-3xl',
  };

  const currentSize = sizeMap[size] || sizeMap.md;

  const src =
    mood === 'focus'
      ? poofyFocusImg
      : mood === 'thinking' || mood === 'curious' || mood === 'worried'
      ? poofyThinkingImg
      : poofyIdleImg;

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex items-center justify-center overflow-hidden border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[#1E2025] shadow-xs select-none transition-transform duration-200 hover:scale-[1.03] active:scale-95 ${
        onClick ? 'cursor-pointer' : ''
      } ${currentSize} ${className}`}
      title="پوفی — همراه هوشمند کنکوریار"
    >
      <img
        src={src}
        alt="پوفی — همراه هوشمند کنکوریار"
        className="w-full h-full object-cover animate-poofy-breathe dark:brightness-95"
      />
    </div>
  );
};
