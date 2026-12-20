import React, { useMemo } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Flame,
  Gift,
  Info,
  Lock,
  Medal,
  Trophy,
} from 'lucide-react';
import type { AppSettings, Session, StudyCompanionCollection } from '../../types';
import {
  companionAchievement, companionCollection, STEADY_WEEK_DAYS, STEADY_WEEK_SECONDS, studyMilestones,
} from '../../lib/studyCompanions';
import { useCompanionProgress } from '../../hooks/useCompanionProgress';
import { fmtClock, formatPersianDate } from '../../lib/jalali';
import { toPersianDigits } from '../../utils/persian';
import { DentalSprite } from '../companions/DentalSprite';

interface CompanionsViewProps {
  sessions: Session[];
  settings: AppSettings;
  onUpdateSettings: (settings: AppSettings) => void;
  onHome: () => void;
}

export function CompanionsView({ sessions, settings, onUpdateSettings, onHome }: CompanionsViewProps) {
  const progress = useCompanionProgress(sessions);
  const collection = companionCollection(settings.studyCompanionCollection);
  const earnedOn = settings.studyCompanionAchievements?.steadyWeekEarnedOn;
  const achievement = useMemo(
    () => companionAchievement(sessions, progress.day, earnedOn),
    [sessions, progress.day, earnedOn]
  );
  const earned = !!achievement.earnedOn;
  const todayPercent = Math.min(100, achievement.todaySeconds / STEADY_WEEK_SECONDS * 100);
  const milestones = studyMilestones(sessions, progress.day, settings.studyCompanionAchievements?.milestones);
  const earnedMilestones = milestones.filter((m) => m.earnedOn);
  const nextIndex = milestones.findIndex((m) => !m.earnedOn);
  const totalTrophies = earnedMilestones.length + (earned ? 1 : 0);

  return (
    <div className="companion-room" dir="rtl">
      <header className="companion-hero">
        <div className="companion-hero-copy">
          <span className="companion-eyebrow"><Trophy size={15} /> همراه مطالعه</span>
          <h1>اتاق دستاوردها</h1>
          <p>یادگار قدم‌های کوچکی که هر روز برداشته‌ای.</p>
        </div>
        <div className="companion-hero-side">
          <span className="companion-hero-count" title="تعداد یادگارهای کسب‌شده">
            <Trophy size={15} />
            <b>{toPersianDigits(totalTrophies)}</b>
            <span>یادگار</span>
          </span>
          <button type="button" className="companion-back" onClick={onHome}>
            <ArrowRight size={16} /> خانه
          </button>
        </div>
      </header>

      <section className="companion-collection" aria-labelledby="companion-collection-title">
        <div className="companion-collection-intro">
          <h2 id="companion-collection-title">همراه من</h2>
          <p>یکی را انتخاب کن؛ کنارت در خانه می‌ماند.</p>
        </div>
        <div className="companion-collection-options">
          {(['boy', 'girl'] as StudyCompanionCollection[]).map((id) => (
            <button
              key={id}
              type="button"
              className="companion-collection-option"
              aria-pressed={collection === id}
              onClick={() => onUpdateSettings({ ...settings, studyCompanionCollection: id })}
            >
              <span className="companion-collection-art" aria-hidden="true">
                <DentalSprite collection={id} stage="light" />
              </span>
              <span className="companion-collection-name">{id === 'boy' ? 'دانشجوی پسر' : 'دانشجوی دختر'}</span>
              <span className="companion-selection-mark" aria-hidden="true">
                {collection === id && <Check size={15} />}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="editorial-card companion-journey p-4 space-y-3" aria-label="مسیر مطالعه و تالار افتخار">
        <div className="companion-journey-head">
          <span className="companion-journey-icon" aria-hidden="true"><Trophy size={18} /></span>
          <div>
            <h2 className="font-bold">مسیر یادگارهای مطالعه</h2>
            <p className="text-xs text-[var(--ink-muted)]">
              هر مرحله از ساعت‌های واقعیِ ثبت‌شده ساخته می‌شود؛ پاداش‌ها یادگار تصویری‌اند و ظاهر روزانهٔ همراهت را قفل نمی‌کنند.
            </p>
          </div>
        </div>

        <ol className="companion-road">
          {milestones.map((step, i) => {
            const done = !!step.earnedOn;
            const next = i === nextIndex;
            return (
              <li
                key={step.id}
                className={`companion-road-step ${done ? 'is-earned' : next ? 'is-next' : 'is-locked'}`}
              >
                <span className="companion-road-marker" aria-hidden="true">
                  {done ? <Medal size={17} /> : next ? <Gift size={16} /> : <Lock size={14} />}
                </span>
                <div className="companion-road-info">
                  <div className="companion-road-title-row">
                    <h3 className="companion-road-title">{step.title}</h3>
                    <span className="companion-road-hours">
                      <Clock3 size={12} />
                      {toPersianDigits(step.hours)} ساعت
                    </span>
                  </div>
                  {done ? (
                    <p className="companion-road-reward is-earned">
                      <CheckCircle2 size={13} />
                      <span>
                        {step.reward}
                        {step.earnedOn ? ` · ${formatPersianDate(step.earnedOn, 'short')}` : ''}
                      </span>
                    </p>
                  ) : (
                    <p className="companion-road-reward">
                      <Gift size={13} />
                      <span>{next ? `هدف بعدی · ${step.reward}` : `پاداش: ${step.reward}`}</span>
                    </p>
                  )}
                  {!done && (
                    <div className="companion-road-progress-row">
                      <div
                        className="companion-road-progress"
                        role="progressbar"
                        aria-label={`پیشرفت تا ${step.title}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.floor(step.percent)}
                      >
                        <span style={{ width: `${step.percent}%` }} />
                      </div>
                      {next && (
                        <b className="companion-road-percent">{toPersianDigits(Math.floor(step.percent))}٪</b>
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>

        <details className="yar-details companion-hall">
          <summary className="text-sm font-bold py-2">
            <span className="yar-summary-main">
              <Trophy size={16} className="text-amber-500 shrink-0" />
              <span>تالار افتخار من · {toPersianDigits(totalTrophies)} یادگار</span>
            </span>
            <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
          </summary>
          <div className="companion-hall-grid">
            {earnedMilestones.map((m) => (
              <span key={m.id} className="companion-hall-item">
                <span className="companion-hall-medal" aria-hidden="true"><Medal size={15} /></span>
                <span className="companion-hall-text">
                  <b>{m.reward}</b>
                  <em>{formatPersianDate(m.earnedOn!, 'short')}</em>
                </span>
              </span>
            ))}
            {earned && (
              <span className="companion-hall-item is-steady">
                <span className="companion-hall-medal" aria-hidden="true"><CheckCircle2 size={15} /></span>
                <span className="companion-hall-text">
                  <b>نشان هفتهٔ پیوسته</b>
                  <em>هفت روز پیوسته</em>
                </span>
              </span>
            )}
            {!earned && earnedMilestones.length === 0 && (
              <p className="companion-hall-empty">اولین یادگارت با یک ساعت مطالعهٔ ثبت‌شده می‌رسد.</p>
            )}
          </div>
        </details>
      </section>

      <section className="companion-achievement" aria-labelledby="steady-week-title" data-earned={earned}>
        <div className="companion-reward-shelf">
          <span className="companion-reward-label"><Trophy size={14} /> نشانِ هفتهٔ پیوسته</span>
          <DentalSprite collection={collection} stage="surgery" className="companion-reward-sprite" />
          <span className="companion-reward-status">
            {earned ? <CheckCircle2 size={16} /> : <Trophy size={16} />}
            {earned ? 'این نشان مال توست' : 'یک هفته تا یک یادگاری'}
          </span>
        </div>

        <div className="companion-achievement-copy">
          <span className="companion-eyebrow">چالش استمرار</span>
          <h2 id="steady-week-title">هفت روز، روی ریتم</h2>
          <p>۷ روز پیاپی، هر روز حداقل ۴ ساعت مطالعه ثبت کن و نشان همراهت را بگیر.</p>

          {earned ? (
            <div className="companion-earned-note" role="status">
              <CheckCircle2 size={20} />
              <div>
                <strong>یک هفته پای هدفت ماندی.</strong>
                <span>کسب‌شده در {formatPersianDate(achievement.earnedOn!, 'long')}؛ این نشان ماندگار است.</span>
              </div>
            </div>
          ) : (
            <div className="companion-streak-summary">
              <strong>{toPersianDigits(achievement.streak)} <span>از ۷ روز پیوسته</span></strong>
              <span>هر روز، دست‌کم ۴ ساعت</span>
            </div>
          )}

          <p className="companion-rule-note">
            <Flame size={13} />
            <span>عدد هر روز، ساعت کامل مطالعه است. تیک یعنی رسیدن به هدف.</span>
          </p>
          <div className="companion-week" aria-label="مطالعهٔ ثبت‌شده در هفت روز اخیر">
            {achievement.days.map((entry, index) => (
              <div
                key={entry.day}
                className="companion-week-day"
                data-completed={entry.completed}
                aria-label={`${formatPersianDate(entry.day, 'short')}، ${fmtClock(entry.seconds)} مطالعه${entry.completed ? '، هدف تکمیل شد' : ''}`}
              >
                <span>{index === STEADY_WEEK_DAYS - 1 ? 'امروز' : formatPersianDate(entry.day, 'weekday').split(/[،, ]/)[0]}</span>
                <span className="companion-week-dot" aria-hidden="true">
                  {entry.completed ? <Check size={16} /> : toPersianDigits(Math.floor(entry.seconds / 3600))}
                </span>
              </div>
            ))}
          </div>

          <div className="companion-today-target">
            <span>ثبت‌شدهٔ امروز</span>
            <span><b dir="ltr">{toPersianDigits(fmtClock(achievement.todaySeconds))}</b> / ۴ ساعت</span>
          </div>
          <div
            className="companion-target-track"
            role="progressbar"
            aria-label="هدف چهار ساعت امروز"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.floor(todayPercent)}
          >
            <span style={{ width: `${todayPercent}%` }} />
          </div>
        </div>
      </section>

      <p className="companion-room-note">
        <Info size={15} className="shrink-0 mt-1" />
        <span>
          نشان‌ها یادگار استمرارند؛ ظاهر همراهت آزاد است و با مجموع مطالعهٔ امروز و تایمر زنده تغییر می‌کند.
          حتی بدون این نشان، با ۱۰ ساعت مطالعه به ظاهر آخر می‌رسی. موقع استراحت، همراهت هم خاکستری و خواب‌آلود می‌شود.
        </span>
      </p>
      <p className="companion-room-footnote">برای چالش، فقط مطالعهٔ ثبت‌شده شمرده می‌شود. هر روز مطالعه از ساعت ۵ صبح شروع می‌شود.</p>
    </div>
  );
}
