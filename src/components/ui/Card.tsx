import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  soft?: boolean;
}

export const Card: React.FC<CardProps> = ({
  padding = 'md',
  soft = false,
  className = '',
  children,
  ...rest
}) => {
  const paddings: Record<NonNullable<CardProps['padding']>, string> = {
    none: '',
    sm: 'p-3.5',
    md: 'p-4 sm:p-[18px]',
    lg: 'p-5',
  };

  return (
    <div
      className={`rounded-2xl ${soft ? 'yar-inset' : 'yar-surface'} ${paddings[padding]} ${className}`}
      {...rest}
    >
      {children}
    </div>
  );
};
