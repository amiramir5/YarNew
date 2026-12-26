import React from 'react';
import type { PlanTaskStatus } from '../../types';
import { PLAN_TASK_STATUS_LABELS, PLAN_TASK_STATUS_MARKS } from '../../lib/planMerge';

export const PlanStatusButton: React.FC<{
  status: PlanTaskStatus;
  onCycle: () => void;
  ariaLabel: string;
  showLabel?: boolean;
  className?: string;
}> = ({ status, onCycle, ariaLabel, showLabel = true, className = '' }) => (
  <button
    type="button"
    className={`plan-status-chip is-${status} ${className}`.trim()}
    onClick={(event) => {
      event.stopPropagation();
      onCycle();
    }}
    aria-label={ariaLabel}
    title="برای تغییر وضعیت بزن: نخونده ← ناقص ← کامل"
  >
    <span className="plan-status-mark" aria-hidden="true">{PLAN_TASK_STATUS_MARKS[status]}</span>
    {showLabel && <span>{PLAN_TASK_STATUS_LABELS[status]}</span>}
  </button>
);
