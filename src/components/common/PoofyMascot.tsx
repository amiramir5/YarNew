import React from 'react';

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
    xs: 'w-9 h-9',
    sm: 'w-12 h-12',
    md: 'w-14 h-14',
    lg: 'w-20 h-20',
    xl: 'w-24 h-24 sm:w-28 sm:h-28',
  };

  const currentSize = sizeMap[size] || sizeMap.md;
  const isThinking = mood === 'thinking' || mood === 'curious' || mood === 'worried';

  return (
    <div
      onClick={onClick}
      className={`relative inline-flex items-center justify-center bg-transparent select-none transition-transform duration-200 hover:scale-105 active:scale-95 ${
        onClick ? 'cursor-pointer' : ''
      } ${currentSize} ${className}`}
      title="پوفی — همراه هوشمند یارنو"
    >
      <style>{`
        @keyframes yarPoofyBlink {
          0%, 46%, 50%, 96%, 100% { transform: scaleY(1); }
          48%, 98% { transform: scaleY(0.1); }
        }
        .yar-poofy-eye {
          transform-box: fill-box;
          transform-origin: center;
          animation: yarPoofyBlink 4.6s ease-in-out infinite;
        }
      `}</style>
      <svg
        viewBox="0 0 72 64"
        className="w-full h-full drop-shadow-[0_6px_12px_rgba(20,25,35,0.16)] animate-poofy-float"
        aria-label="پوفی"
      >
        <defs>
          <linearGradient id="poofyCloudGrad" x1="20%" y1="0%" x2="80%" y2="100%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="62%" stopColor="#F0F6FF" />
            <stop offset="100%" stopColor="var(--accent-soft)" />
          </linearGradient>
        </defs>

        {/* Soft fluffy cloud silhouette */}
        <path
          d="M21 50 C12.5 50 7 44.5 7 37.5 C7 31.3 11.4 26.2 17.4 25.1 C19.2 16.4 26.8 10.5 36 10.5 C44.8 10.5 52.1 16 54.3 24.1 C60.5 24.9 65 30 65 36.5 C65 44 59 50 51 50 Z"
          fill="url(#poofyCloudGrad)"
          stroke="var(--accent)"
          strokeOpacity="0.28"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />

        {/* Soft Rosy Cheeks */}
        <ellipse cx="22.5" cy="39" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.7" />
        <ellipse cx="49.5" cy="39" rx="3.4" ry="2" fill="#FDA4AF" opacity="0.7" />

        {/* Cute Blinking Eyes */}
        <g className="yar-poofy-eye">
          <circle cx="28" cy="33.5" r="2.9" fill="#1E293B" />
          <circle cx="44" cy="33.5" r="2.9" fill="#1E293B" />
          <circle cx="28.9" cy="32.4" r="1.05" fill="#FFFFFF" />
          <circle cx="44.9" cy="32.4" r="1.05" fill="#FFFFFF" />
        </g>

        {/* Gentle Friendly Smile */}
        {isThinking ? (
          <ellipse cx="36" cy="40" rx="2.1" ry="1.6" fill="#334155" opacity="0.75" />
        ) : (
          <path
            d="M32.2 38.8 Q36 42.2 39.8 38.8"
            fill="none"
            stroke="#334155"
            strokeWidth="2"
            strokeLinecap="round"
          />
        )}
      </svg>
    </div>
  );
};
