import React, { useMemo } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import type { Session } from '../../types';
import { getSubject } from '../../lib/constants';
import { faNum, fmtClock, formatSessionTimeRange } from '../../lib/jalali';
import {
  buildStudyTimeline,
  formatRestClock,
  formatRestDuration,
  type StudyTimelineItem,
  type StudyTimelineRestItem,
  type StudyTimelineStudyItem,
} from '../../lib/studyTimeline';

interface StudyTimelineProps {
  sessions: Session[];
  now?: number;
  ongoing?: boolean;
  onEditSession?: (session: Session) => void;
  onDeleteSession?: (sessionId: string) => void;
}

function rgba(hex: string, alpha: number): string {
  const normalized = hex.replace('#', '');
  const full = normalized.length === 3
    ? normalized.split('').map((c) => c + c).join('')
    : normalized.padEnd(6, '0').slice(0, 6);
  const value = Number.parseInt(full, 16);
  if (!Number.isFinite(value)) return `rgba(99, 102, 241, ${alpha})`;
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function restBackground(item: StudyTimelineRestItem): string {
  const before = item.beforeColor;
  const after = item.afterColor;
  if (item.restKind === 'short') {
    if (before && after && before !== after) {
      return `linear-gradient(to left, ${rgba(before, 0.06)}, ${rgba(after, 0.045)})`;
    }
    const tint = before || after;
    if (tint) {
      return `linear-gradient(to left, ${rgba(tint, 0.055)}, ${rgba(tint, 0.018)})`;
    }
    return 'var(--bg-subtle)';
  }
  if (item.restKind === 'long') {
    return 'color-mix(in srgb, var(--bg-surface) 78%, var(--bg-subtle))';
  }
  return 'color-mix(in srgb, var(--bg-subtle) 72%, transparent)';
}

function restLabel(item: StudyTimelineRestItem): string {
  if (item.ongoing) return 'در حال استراحت';
  if (item.restKind === 'short') return 'استراحت کوتاه';
  if (item.restKind === 'long') return 'استراحت کامل';
  return 'استراحت';
}

function StudyBlock({
  item,
  onEditSession,
  onDeleteSession,
}: {
  item: StudyTimelineStudyItem;
  onEditSession?: (session: Session) => void;
  onDeleteSession?: (sessionId: string) => void;
}) {
  const { session: s, subjectColor } = item;
  const sub = getSubject(s.subject);
  const totalTests = (s.correct || 0) + (s.wrong || 0) + (s.blank || 0);
  const timeRange = formatSessionTimeRange(s.created_at, s.seconds);
  const meta = [
    s.type || 'مطالعه',
    s.book && s.book !== 'all' ? s.book : '',
    s.chapter,
    s.goftar,
    totalTests > 0 ? `${faNum(totalTests)} تست` : '',
  ].filter(Boolean);

  return (
    <div
      className="relative overflow-hidden rounded-2xl py-3 pl-3 pr-4"
      style={{
        background: `linear-gradient(to left, ${rgba(subjectColor, 0.16)}, ${rgba(subjectColor, 0.06)} 58%, ${rgba(subjectColor, 0.02)})`,
      }}
    >
      <span
        aria-hidden="true"
        className="absolute bottom-2 right-0 top-2 w-1.5 rounded-full"
        style={{ background: subjectColor }}
      />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--ink-primary)]">
            <span className="size-2.5 shrink-0 rounded-full" style={{ background: subjectColor }} aria-hidden="true" />
            <span className="truncate">{sub.name}</span>
          </div>
          {timeRange && (
            <div className="mt-1 text-[11px] font-bold tabular-nums text-[var(--ink-secondary)]" dir="rtl">
              {timeRange}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <bdi dir="ltr" className="mr-1 text-base font-black tabular-nums text-[var(--ink-primary)]">
            {fmtClock(s.seconds)}
          </bdi>
          {onEditSession && (
            <button
              type="button"
              onClick={() => onEditSession(s)}
              className="grid size-9 place-items-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-[var(--accent-soft)] hover:text-[var(--accent-ink)]"
              title="ویرایش جلسه"
              aria-label={`ویرایش جلسه ${sub.name}`}
            >
              <Pencil className="size-3.5" />
            </button>
          )}
          {onDeleteSession && (
            <button
              type="button"
              onClick={() => {
                if (window.confirm('این جلسه حذف شود؟ امکان بازیابی از پشتیبان وجود دارد.')) {
                  onDeleteSession(s.id);
                }
              }}
              className="grid size-9 place-items-center rounded-lg text-[var(--ink-muted)] transition-colors hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
              title="حذف جلسه"
              aria-label={`حذف جلسه ${sub.name}`}
            >
              <Trash2 className="size-3.5" />
            </button>
          )}
        </div>
      </div>
      {(meta.length > 0 || s.note) && (
        <div className="mt-1.5 text-[11px] leading-6 text-[var(--ink-secondary)] [overflow-wrap:anywhere]">
          {meta.length > 0 && <span>{meta.join(' · ')}</span>}
          {s.note && <p className="mt-0.5 text-[var(--ink-secondary)]" dir="auto">{s.note}</p>}
        </div>
      )}
    </div>
  );
}

function RestBlock({ item }: { item: StudyTimelineRestItem }) {
  return (
    <div
      className="rounded-2xl px-3 py-2.5"
      style={{ background: restBackground(item) }}
      data-rest-kind={item.restKind}
      data-rest-ongoing={item.ongoing ? 'true' : 'false'}
    >
      <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
        <span className="font-bold">{restLabel(item)}</span>
        <bdi dir="ltr" className="font-bold tabular-nums">
          {item.durationMs < 60_000 ? formatRestDuration(item.durationMs) : formatRestClock(item.durationMs)}
        </bdi>
      </div>
    </div>
  );
}

export const StudyTimeline: React.FC<StudyTimelineProps> = ({
  sessions,
  now,
  ongoing = false,
  onEditSession,
  onDeleteSession,
}) => {
  const stableNow = now ?? Date.now();
  const items = useMemo(
    () => buildStudyTimeline(sessions, { now: stableNow, ongoing }),
    [sessions, stableNow, ongoing]
  );

  if (!items.length) return null;

  return (
    <div className="space-y-1.5" dir="rtl" aria-label="خط زمانی مطالعه امروز">
      {items.map((item: StudyTimelineItem) =>
        item.kind === 'study' ? (
          <StudyBlock
            key={item.id}
            item={item}
            onEditSession={onEditSession}
            onDeleteSession={onDeleteSession}
          />
        ) : (
          <RestBlock key={item.id} item={item} />
        )
      )}
    </div>
  );
};
