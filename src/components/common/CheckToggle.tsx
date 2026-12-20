import React from 'react';
import { Check } from 'lucide-react';

interface CheckToggleProps {
  checked: boolean;
  onToggle: () => void;
  label: string;
  className?: string;
  disabled?: boolean;
}

/**
 * Custom animated checkbox used for study lists instead of bare circle/check icons.
 * Works as a standalone control (role="checkbox").
 */
export const CheckToggle: React.FC<CheckToggleProps> = ({
  checked,
  onToggle,
  label,
  className = '',
  disabled = false,
}) => (
  <button
    type="button"
    role="checkbox"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={(e) => {
      e.stopPropagation();
      onToggle();
    }}
    className={`yar-check cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
  >
    <Check aria-hidden="true" />
  </button>
);
