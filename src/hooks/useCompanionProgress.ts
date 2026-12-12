import { useEffect, useMemo, useState } from 'react';
import type { Session } from '../types';
import { studyDayKey } from '../lib/jalali';
import { companionProgress } from '../lib/studyCompanions';

export function useCompanionProgress(sessions: Session[]) {
  const [day, setDay] = useState(studyDayKey);
  useEffect(() => {
    const refresh = () => setDay(studyDayKey());
    // The app's study day changes at 05:00. Refresh on return from background too.
    const interval = window.setInterval(refresh, 30_000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return useMemo(() => companionProgress(sessions, day), [sessions, day]);
}
