import React from 'react';
import {noteSegments} from '../../lib/noteFormatting';
export function FormattedNote({text}: {text:string}) {
  return <>{noteSegments(text).map((segment,i) => <span key={i} className={segment.mark === 'u' ? 'underline decoration-2 underline-offset-4' : segment.mark === 'accent' ? 'text-[var(--accent-ink)] font-bold' : segment.mark === 'warm' ? 'text-amber-800 dark:text-amber-200 font-bold' : segment.mark === 'success' ? 'text-emerald-800 dark:text-emerald-200 font-bold' : undefined}>{segment.text}</span>)}</>;
}
