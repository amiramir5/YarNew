import React, { useState, useMemo } from 'react';
import {FormattedNote} from './FormattedNote';
import {plainNote} from '../../lib/noteFormatting';
import {
  X,
  Search,
  Layers,
  CalendarDays,
  Star,
  BookOpen,
  Eye,
  FileQuestion,
} from 'lucide-react';
import { MistakeCard } from '../../types';
import { faNum, formatPersianDate } from '../../lib/jalali';
import { getSubject } from '../../lib/constants';
import { Subject3DIcon } from './Subject3DIcon';
import { useModalA11y } from '../../hooks/useModalA11y';

interface LeitnerBoxInspectModalProps {
  isOpen: boolean;
  onClose: () => void;
  boxNumber: number; // 1 to 5
  intervalDays: number;
  cards: MistakeCard[];
  onOpenLightbox?: (src: string) => void;
}

export const LeitnerBoxInspectModal: React.FC<LeitnerBoxInspectModalProps> = ({
  isOpen,
  onClose,
  boxNumber,
  intervalDays,
  cards,
  onOpenLightbox,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState<string>('all');
  const [expandedCardId, setExpandedCardId] = useState<string | null>(null);
  const panelRef = useModalA11y<HTMLDivElement>(isOpen, onClose);

  const filteredCards = useMemo(() => {
    return cards.filter((card) => {
      if (card.box !== boxNumber || card.deleted_at) return false;

      if (selectedSubject !== 'all' && card.subject !== selectedSubject) {
        return false;
      }

      if (!searchQuery.trim()) return true;

      const q = searchQuery.toLowerCase();
      const subj = getSubject(card.subject);
      const subjName = subj.name.toLowerCase();
      const question = plainNote(card.question || '').toLowerCase();
      const chapter = (card.chapter || '').toLowerCase();
      const source = (card.source || '').toLowerCase();
      const cause = (card.cause || '').toLowerCase();

      return (
        subjName.includes(q) ||
        question.includes(q) ||
        chapter.includes(q) ||
        source.includes(q) ||
        cause.includes(q)
      );
    });
  }, [cards, boxNumber, selectedSubject, searchQuery]);

  // Extract unique subjects in this box
  const boxSubjects = useMemo(() => {
    const set = new Set<string>();
    cards.forEach((c) => {
      if (c.box === boxNumber && !c.deleted_at) {
        set.add(c.subject);
      }
    });
    return Array.from(set);
  }, [cards, boxNumber]);

  if (!isOpen) return null;

  const boxTotal = cards.filter((c) => c.box === boxNumber && !c.deleted_at).length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="leitner-inspect-title"
      className="rn-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="rn-modal-panel relative w-full max-w-2xl max-h-[90vh] bg-[var(--bg-surface)] rounded-[26px] border border-[var(--border-hairline)] shadow-2xl flex flex-col overflow-hidden text-right outline-none"
      >
        {/* Header */}
        <div className="leitner-inspect-head p-4 sm:p-5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="leitner-inspect-icon">
              <Layers className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="leitner-inspect-title" className="text-sm sm:text-base font-black text-[var(--ink-primary)] flex items-center flex-wrap gap-2">
                <span>بازرسی کارت‌های مرحله {faNum(boxNumber)} لایتنر</span>
                <span className="leitner-inspect-pill">
                  دوره {faNum(intervalDays)} روزه
                </span>
              </h3>
              <p className="text-[11px] font-semibold text-[var(--ink-muted)] mt-0.5">
                مشاهده موقت و مرور سریع تست‌های ثبت‌شده بدون ایجاد تغییر در چرخه فاصله‌دار لایتنر
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="leitner-inspect-close shrink-0 cursor-pointer"
            title="بستن"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="p-3.5 sm:p-4 border-b border-[var(--border-hairline)] space-y-3 bg-[var(--bg-surface)]">
          <div className="flex flex-col sm:flex-row items-center gap-2.5">
            <div className="relative flex-1 w-full">
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="جستجوی شماره تست، منبع کتاب، مبحث یا بخشی از متن سوال…"
                className="leitner-search w-full min-h-11 rounded-xl pr-10 pl-3 text-xs font-semibold"
              />
              <Search className="w-4 h-4 text-[var(--ink-muted)] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {boxSubjects.length > 1 && (
              <select
                value={selectedSubject}
                onChange={(e) => setSelectedSubject(e.target.value)}
                className="yar-select leitner-select w-full sm:w-44 min-h-11 rounded-xl font-bold"
              >
                <option value="all">همه دروس این مرحله</option>
                {boxSubjects.map((sId) => {
                  const s = getSubject(sId);
                  return (
                    <option key={sId} value={sId}>
                      {s.name}
                    </option>
                  );
                })}
              </select>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-semibold text-[var(--ink-muted)] px-1">
            <span>
              نمایش <b className="text-[var(--ink-primary)]">{faNum(filteredCards.length)}</b> کارت از مجموع{' '}
              <b className="text-[var(--ink-primary)]">{faNum(boxTotal)}</b> کارت
            </span>
            <span className="leitner-inspect-note inline-flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" />
              حالت مشاهده موقت (وضعیت کارت دست‌نخورده می‌ماند)
            </span>
          </div>
        </div>

        {/* Cards Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3 bg-[var(--bg-subtle)]">
          {filteredCards.length === 0 ? (
            <div className="leitner-inspect-empty py-12 text-center text-xs font-bold text-[var(--ink-muted)] space-y-2.5 rounded-2xl">
              <FileQuestion className="w-8 h-8 mx-auto text-[var(--ink-muted)] opacity-60" />
              <p>هیچ کارتی با این مشخصات در مرحله {faNum(boxNumber)} یافت نشد.</p>
            </div>
          ) : (
            filteredCards.map((card) => {
              const subj = getSubject(card.subject);
              const isExpanded = expandedCardId === card.id;

              return (
                <div
                  key={card.id}
                  className="leitner-inspect-card p-3.5 sm:p-4 rounded-2xl space-y-2.5"
                  style={{ ['--card-accent' as string]: subj.color } as React.CSSProperties}
                >
                  <div className="flex items-start justify-between gap-2.5 flex-wrap">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="leitner-subject-tile">
                        <Subject3DIcon subject={subj} size="sm" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-[var(--ink-primary)]">
                            {subj.name}
                          </span>
                          {card.chapter && (
                            <span className="text-[11px] font-bold text-[var(--ink-secondary)]">
                              — {card.chapter}
                            </span>
                          )}
                          <span className="leitner-chip leitner-chip-stage">
                            {card.cause}
                          </span>
                        </div>

                        {card.source && (
                          <div className="text-[11px] font-bold text-[#047857] dark:text-emerald-400 mt-1 flex items-center gap-1">
                            <BookOpen className="w-3 h-3" />
                            <span>منبع / شماره تست: <b>{card.source}</b></span>
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-0.5 text-amber-500">
                      {Array.from({ length: 5 }, (_, i) => (
                        <Star
                          key={i}
                          className={`w-[13px] h-[13px] ${
                            i < card.importance
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-black/10 dark:text-white/15'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  {/* Question snippet / text */}
                  <div className="p-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[13px] font-semibold text-[var(--ink-primary)] leading-7 whitespace-pre-line [overflow-wrap:anywhere]">
                    <FormattedNote text={isExpanded ? card.question : plainNote(card.question).slice(0, 180)} />
                    {card.question.length > 180 && !isExpanded && '...'}
                  </div>

                  <div className="flex items-center justify-between flex-wrap gap-2 text-[11px] font-semibold pt-0.5">
                    <span className="leitner-due-chip">
                      <CalendarDays className="w-3 h-3" />
                      نوبت مرور: {card.next_review ? formatPersianDate(card.next_review, 'short') : '—'}
                    </span>

                    <div className="flex items-center gap-2">
                      {card.question.length > 180 && (
                        <button
                          type="button"
                          onClick={() => setExpandedCardId(isExpanded ? null : card.id)}
                          className="leitner-edit-chip cursor-pointer min-h-8 px-2.5 inline-flex items-center"
                        >
                          {isExpanded ? 'بستن متن' : 'مشاهده کامل متن'}
                        </button>
                      )}

                      {card.image_data && onOpenLightbox && (
                        <button
                          type="button"
                          onClick={() => onOpenLightbox(card.image_data!)}
                          className="leitner-edit-chip cursor-pointer min-h-8 px-2.5 inline-flex items-center gap-1"
                        >
                          <Eye className="w-3 h-3" />
                          <span>عکس تست</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 sm:p-4 border-t border-[var(--border-hairline)] flex items-center justify-end bg-[var(--bg-surface)]">
          <button
            type="button"
            onClick={onClose}
            className="leitner-done-cta min-h-11 px-5 rounded-2xl text-xs font-extrabold cursor-pointer"
          >
            بستن پنجره بازرسی
          </button>
        </div>
      </div>
    </div>
  );
};
