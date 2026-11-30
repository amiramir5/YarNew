import React from 'react';
import { LucideIcon } from 'lucide-react';
import { Button } from './Button';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  actionLabel,
  onAction,
}) => {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-5 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)]">
      <div className="w-10 h-10 rounded-lg bg-[var(--bg-subtle)] text-[var(--ink-secondary)] flex items-center justify-center mb-3">
        <Icon className="w-4 h-4" />
      </div>
      <h3 className="text-sm font-bold text-[var(--ink-primary)]">{title}</h3>
      <p className="text-xs text-[var(--ink-secondary)] mt-1 max-w-xs leading-relaxed">
        {description}
      </p>
      {actionLabel && onAction && (
        <Button variant="secondary" size="sm" onClick={onAction} className="mt-4">
          {actionLabel}
        </Button>
      )}
    </div>
  );
};
