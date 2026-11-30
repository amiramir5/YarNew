import React from 'react';
import { motion } from 'motion/react';
import { EASE_SMOOTH } from '../motion/MotionPrimitives';

interface ProgressBarProps {
  value: number; // 0 to 100
  height?: 'sm' | 'md';
  colorClass?: string;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  height = 'md',
  colorClass,
  className = '',
}) => {
  const clamped = Math.max(0, Math.min(100, value));

  return (
    <div
      className={`w-full rounded-full overflow-hidden bg-[var(--accent-soft)] dark:bg-[var(--bg-subtle)] ${
        height === 'sm' ? 'h-1.5' : 'h-2.5'
      } ${className}`}
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <motion.div
        className={`h-full w-full rounded-full ${colorClass ?? ''}`}
        style={{
          transformOrigin: '100% 50%',
          ...(colorClass
            ? {}
            : { backgroundImage: 'linear-gradient(to left, var(--accent), var(--accent-gradient-end))' }),
        }}
        initial={{ scaleX: 0 }}
        animate={{ scaleX: clamped / 100 }}
        transition={{ duration: 0.65, ease: EASE_SMOOTH }}
      />
    </div>
  );
};
