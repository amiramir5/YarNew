import React, { useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { formatPersianDate } from '../../lib/jalali';
import { PersianCalendar } from './PersianCalendar';

export function PlannerDate({ label, value, min, onChange }: {
  label: string;
  value: string;
  min?: string;
  onChange: (day: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="w-full min-w-0">
      <button type="button" aria-expanded={open} className="planner-ghost-btn w-full" onClick={() => setOpen(!open)}>
        <CalendarDays size={16} /> {label} · {formatPersianDate(value, 'weekday')}
      </button>
      {open && <div className="plan-view pt-6">
        <PersianCalendar selectedDate={value} dayStatusMap={{}} min={min} soundEnabled={false}
          onSelectDate={day => { onChange(day); setOpen(false); }} />
      </div>}
    </div>
  );
}
