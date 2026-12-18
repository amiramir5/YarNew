import React, { useEffect, useState } from 'react';
import type { AppSettings, Session } from '../../types';
import { companionCollection, companionStageAt } from '../../lib/studyCompanions';
import { formatRestClock } from '../../lib/studyTimeline';
import { useCompanionProgress } from '../../hooks/useCompanionProgress';
import { DentalSprite } from './DentalSprite';
import { PixelClock } from './PixelClock';

export function CompanionHomeCard({ sessions, settings, liveTimerSeconds, isTimerRunning, restStartedAt, onOpen }: {
  sessions: Session[];
  settings: AppSettings;
  liveTimerSeconds: number;
  isTimerRunning: boolean;
  restStartedAt?: number | null;
  onOpen: () => void;
}) {
  const progress = useCompanionProgress(sessions);
  const elapsed = Number.isFinite(liveTimerSeconds) ? Math.max(0, liveTimerSeconds) : 0;
  const stage = isTimerRunning ? companionStageAt(progress.seconds + elapsed).id : 'start';
  const resting = !isTimerRunning && Boolean(restStartedAt && restStartedAt > 0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!resting) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [resting, restStartedAt]);

  const restMs = resting && restStartedAt ? Math.max(0, now - restStartedAt) : 0;
  const stateLabel = isTimerRunning ? 'هم‌پای تو' : resting ? 'در حال استراحت' : 'هنوز شروع نکردی';
  const ariaState = isTimerRunning
    ? 'در حال مطالعه'
    : resting
      ? `در حال استراحت، ${formatRestClock(restMs)}`
      : 'هنوز شروع نکردی';

  return (
    <button type="button" onClick={onOpen} className="companion-home-widget"
      data-studying={isTimerRunning} data-resting={resting} data-stage={stage}
      aria-label={`همراه مطالعه، ${ariaState}؛ باز کردن اتاق دستاوردها`}
      title="همراه من · اتاق دستاوردها">
      <span className="companion-home-sprite" aria-hidden="true">
        <DentalSprite collection={companionCollection(settings.studyCompanionCollection)} stage={stage} />
      </span>
      <PixelClock seconds={progress.seconds + elapsed} />
      <span className="companion-home-state">
        {stateLabel}
        {resting && (
          <bdi dir="ltr" className="companion-home-rest-time">{formatRestClock(restMs)}</bdi>
        )}
      </span>
    </button>
  );
}
