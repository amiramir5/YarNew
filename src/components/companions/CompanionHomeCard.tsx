import React, { useState } from 'react';
import type { AppSettings, Session } from '../../types';
import { companionCollection, companionStageAt } from '../../lib/studyCompanions';
import { loadSavedTimerMode, loadSavedTargetMinutes, timerDisplaySeconds } from '../../lib/timerDisplay';
import { useCompanionProgress } from '../../hooks/useCompanionProgress';
import { DentalSprite } from './DentalSprite';
import { PixelClock } from './PixelClock';

export function CompanionHomeCard({ sessions, settings, liveTimerSeconds, isTimerRunning, onOpen }: {
  sessions: Session[];
  settings: AppSettings;
  liveTimerSeconds: number;
  isTimerRunning: boolean;
  onOpen: () => void;
}) {
  const progress = useCompanionProgress(sessions);
  const [mode] = useState(loadSavedTimerMode);
  const [minutes] = useState(loadSavedTargetMinutes);
  const elapsed = Number.isFinite(liveTimerSeconds) ? Math.max(0, liveTimerSeconds) : 0;
  const stage = isTimerRunning ? companionStageAt(progress.seconds + elapsed).id : 'start';
  return (
    <button type="button" onClick={onOpen} className="companion-home-widget"
      data-studying={isTimerRunning} data-stage={stage}
      aria-label={`همراه مطالعه، ${isTimerRunning ? 'در حال مطالعه' : 'در حال استراحت'}؛ باز کردن اتاق دستاوردها`}
      title="همراه من · اتاق دستاوردها">
      <span className="companion-home-sprite" aria-hidden="true">
        <DentalSprite collection={companionCollection(settings.studyCompanionCollection)} stage={stage} />
      </span>
      <PixelClock seconds={timerDisplaySeconds(elapsed, mode, minutes)} />
      <span className="companion-home-state">{isTimerRunning ? 'هم‌پای تو' : 'در حال استراحت'}</span>
    </button>
  );
}
