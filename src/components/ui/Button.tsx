import React from 'react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  fullWidth?: boolean;
}

export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  ...rest
}) => {
  const base =
    'inline-flex items-center justify-center gap-2 font-semibold rounded-xl transition-[transform,background-color,color,border-color,box-shadow] duration-150 ease-out cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/45 disabled:opacity-50 disabled:cursor-not-allowed hover:-translate-y-[0.5px] active:translate-y-0 active:scale-[0.97]';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-[var(--accent-on-solid)] shadow-[0_6px_16px_var(--accent-shadow)]',
    secondary:
      'bg-[var(--bg-surface)] text-[#171B36] dark:text-[#F3F4FC] border border-[var(--border-hairline)] hover:bg-[var(--bg-hover)]',
    soft:
      'bg-[var(--accent-soft)] hover:bg-[var(--accent-soft-hover)] text-[var(--accent-ink)]',
    ghost:
      'bg-transparent hover:bg-[var(--bg-hover)] text-[#5B627D] dark:text-[#A4ABC4]',
    danger:
      'bg-[#FDECEF] hover:bg-[#FADBE0] text-[#D1485A] dark:bg-[#3A202B] dark:hover:bg-[#492735] dark:text-[#F38C98]',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'h-9 px-3.5 text-xs',
    md: 'h-11 px-4 text-sm',
    lg: 'h-12 px-5 text-[15px]',
  };

  return (
    <button
      className={`${base} ${variants[variant]} ${sizes[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};
