import React, { useMemo } from 'react';
import { ArrowRight, Check, CheckCircle2, ChevronDown, Trophy } from 'lucide-react';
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
  const milestones=studyMilestones(sessions,progress.day,settings.studyCompanionAchievements?.milestones);

  return (
    <div className="companion-room" dir="rtl">
      <header className="companion-room-heading">
        <div>
          <span className="companion-eyebrow"><Trophy size={15} /> همراه مطالعه</span>
          <h1>اتاق دستاوردها</h1>
          <p>یادگار قدم‌های کوچکی که هر روز برداشته‌ای.</p>
        </div>
        <button type="button" className="companion-back" onClick={onHome}>
          <ArrowRight size={16} /> خانه
        </button>
      </header>

      <section className="companion-collection" aria-labelledby="companion-collection-title">
        <div>
          <h2 id="companion-collection-title">همراه من</h2>
          <p>یکی را انتخاب کن؛ کنارت در خانه می‌ماند.</p>
        </div>
        <div className="companion-collection-options">
          {(['boy', 'girl'] as StudyCompanionCollection[]).map((id) => (
            <button key={id} type="button" className="companion-collection-option"
              aria-pressed={collection === id}
              onClick={() => onUpdateSettings({ ...settings, studyCompanionCollection: id })}>
              <span className="companion-collection-art" aria-hidden="true">
                <DentalSprite collection={id} stage="light" />
              </span>
              <span>{id === 'boy' ? 'دانشجوی پسر' : 'دانشجوی دختر'}</span>
              <span className="companion-selection-mark" aria-hidden="true">
                {collection === id && <Check size={15} />}
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="editorial-card p-4 space-y-3" aria-label="مسیر مطالعه و تالار افتخار">
        <h2 className="font-bold flex items-center gap-2"><Trophy size={18}/> مسیر یادگارهای مطالعه</h2>
        <p className="text-xs text-[var(--ink-muted)]">هر مرحله از ساعت‌های واقعیِ ثبت‌شده ساخته می‌شود؛ پاداش‌ها یادگار تصویری‌اند و ظاهر روزانهٔ همراهت را قفل نمی‌کنند.</p>
        <ol className="grid gap-2">{milestones.map((step,i)=>{
          const next=i===milestones.findIndex(m=>!m.earnedOn);
          return <li key={step.id} className="yar-surface rounded-xl p-3 text-xs">
            <div className="flex items-center gap-2"><Trophy size={16} className={step.earnedOn?'text-amber-500':'text-[var(--ink-muted)]'}/>
              <h3 className="font-bold flex-1">{step.title}</h3><span>{toPersianDigits(step.hours)} ساعت</span></div>
            {next&&<><p className="my-2 text-[var(--accent-ink)]">هدف بعدی · {step.reward}</p>
              <div className="h-1 rounded bg-[var(--border-hairline)]"><div className="h-full rounded bg-[var(--accent)]" style={{width:`${step.percent}%`}}/></div></>}
          </li>;
        })}</ol>
        <details className="yar-details">
          <summary className="text-sm font-bold py-2">
            <span className="yar-summary-main"><Trophy size={16} className="text-amber-500 shrink-0" /><span>تالار افتخار من · {toPersianDigits(milestones.filter(m=>m.earnedOn).length+(earned?1:0))} یادگار</span></span>
            <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
          </summary>
          <div className="flex flex-wrap gap-2 mt-3">{milestones.filter(m=>m.earnedOn).map(m=><span key={m.id} className="yar-surface rounded-xl p-3 text-xs">{m.reward} · {formatPersianDate(m.earnedOn!,'short')}</span>)}{earned&&<span className="yar-surface rounded-xl p-3 text-xs">نشان هفتهٔ پیوسته</span>}{!earned&&!milestones.some(m=>m.earnedOn)&&<p className="text-xs text-[var(--ink-muted)]">اولین یادگارت با یک ساعت مطالعهٔ ثبت‌شده می‌رسد.</p>}</div>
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
              <div><strong>یک هفته پای هدفت ماندی.</strong>
                <span>کسب‌شده در {formatPersianDate(achievement.earnedOn!, 'long')}؛ این نشان ماندگار است.</span>
              </div>
            </div>
          ) : (
            <div className="companion-streak-summary">
              <strong>{toPersianDigits(achievement.streak)} <span>از ۷ روز پیوسته</span></strong>
              <span>هر روز، دست‌کم ۴ ساعت</span>
            </div>
          )}

          <p className="text-xs">عدد هر روز، ساعت کامل مطالعه است. تیک یعنی رسیدن به هدف.</p>
          <div className="companion-week" aria-label="مطالعهٔ ثبت‌شده در هفت روز اخیر">
            {achievement.days.map((entry, index) => (
              <div key={entry.day} className="companion-week-day" data-completed={entry.completed}
                aria-label={`${formatPersianDate(entry.day, 'short')}، ${fmtClock(entry.seconds)} مطالعه${entry.completed ? '، هدف تکمیل شد' : ''}`}>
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
          <div className="companion-target-track" role="progressbar" aria-label="هدف چهار ساعت امروز"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(todayPercent)}>
            <span style={{ width: `${todayPercent}%` }} />
          </div>
        </div>
      </section>

      <p className="companion-room-note">
        نشان‌ها یادگار استمرارند؛ ظاهر همراهت آزاد است و با مجموع مطالعهٔ امروز و تایمر زنده تغییر می‌کند.
        حتی بدون این نشان، با ۱۰ ساعت مطالعه به ظاهر آخر می‌رسی. موقع استراحت، همراهت هم خاکستری و خواب‌آلود می‌شود.
      </p>
      <p className="companion-room-footnote">برای چالش، فقط مطالعهٔ ثبت‌شده شمرده می‌شود. هر روز مطالعه از ساعت ۵ صبح شروع می‌شود.</p>
    </div>
  );
}
