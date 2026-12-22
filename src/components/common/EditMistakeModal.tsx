import React, { useState, useEffect } from 'react';
import { X, Save, Star, AlertCircle, Edit3 } from 'lucide-react';
import { MistakeCard } from '../../types';
import { MISTAKE_CAUSES, getSubject } from '../../lib/constants';
import { Subject3DIcon } from './Subject3DIcon';
import { faNum } from '../../lib/jalali';
import {NoteEditor} from './NoteEditor';
import {answerMarker, isArchivedBox} from '../../lib/recall';
import { similarNotes } from '../../lib/noteFormatting';
import { useModalA11y } from '../../hooks/useModalA11y';

interface EditMistakeModalProps {
  card: MistakeCard | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: MistakeCard) => boolean;
  cards?: MistakeCard[];
}

export const EditMistakeModal: React.FC<EditMistakeModalProps> = ({
  card,
  isOpen,
  onClose,
  onSave,
  cards = [],
}) => {
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [cause, setCause] = useState(MISTAKE_CAUSES[0]);
  const [source, setSource] = useState('');
  const [importance, setImportance] = useState(3);
  const [chapter, setChapter] = useState('');
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<ReturnType<typeof similarNotes>>([]);
  const [approvedSignature, setApprovedSignature] = useState('');

  useEffect(() => {
    if (card) {
      const [front, ...rest] = (card.question || '').split(answerMarker);
      setQuestion(front);
      setAnswer(rest.join(answerMarker));
      setCause(card.cause || MISTAKE_CAUSES[0]);
      setSource(card.source || '');
      setImportance(card.importance || 3);
      setChapter(card.chapter || '');
      setError('');
      setWarnings([]);
      setApprovedSignature('');
    }
  }, [card]);

  const panelRef = useModalA11y<HTMLDivElement>(isOpen && Boolean(card), onClose);

  if (!isOpen || !card) return null;

  const subj = getSubject(card.subject);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) {
      setError('متن تست یا نکته نمی‌تواند خالی باشد.');
      return;
    }
    const signature = `${card.subject}:${question.trim()}`;
    const possibleMatches = similarNotes(question, card.subject, cards, card.id);
    if (possibleMatches.length && approvedSignature !== signature) {
      setWarnings(possibleMatches);
      return;
    }

    const updated: MistakeCard = {
      ...card,
      question: question.trim() + (answer.trim() ? answerMarker + answer.trim() : ''),
      cause,
      source: source.trim() || undefined,
      importance,
      chapter: chapter.trim() || undefined,
      updated_at: Date.now(),
    };

    if (onSave(updated)) onClose();
    else setError('تغییرات ذخیره نشد. وضعیت کارت و فضای ذخیره‌سازی را بررسی کن.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-mistake-title"
      className="rn-modal-overlay fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="rn-modal-panel relative w-full max-w-lg bg-[var(--bg-surface)] rounded-[26px] border border-[var(--border-hairline)] shadow-2xl flex flex-col overflow-hidden text-right max-h-[92vh] outline-none"
      >
        {/* Header */}
        <div className="leitner-inspect-head p-4 sm:p-5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="leitner-inspect-icon">
              <Edit3 className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 id="edit-mistake-title" className="text-sm sm:text-base font-black text-[var(--ink-primary)]">
                ویرایش کارت لایتنر
              </h3>
              <p className="text-[11px] font-semibold text-[var(--ink-muted)] mt-0.5">
                تغییر متن و علت اشتباه بدون تغییر جایگاه در جعبه (
                {isArchivedBox(card.box) ? 'آرشیو' : `مرحله ${faNum(card.box)}`})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="leitner-inspect-close shrink-0 cursor-pointer"
            aria-label="بستن"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto">
          {/* Card Meta Badge */}
          <div className="leitner-inspect-meta flex items-center justify-between gap-2 p-3 rounded-2xl">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="leitner-subject-tile"
                style={{ ['--card-accent' as string]: subj.color } as React.CSSProperties}
              >
                <Subject3DIcon subject={subj} size="sm" />
              </span>
              <div className="min-w-0">
                <span className="font-extrabold text-[var(--ink-primary)] text-xs block">
                  {subj.name}
                </span>
                <span className="text-[10px] font-semibold text-[var(--ink-muted)]">
                  شناسه کارت: {card.id.slice(0, 8)}...
                </span>
              </div>
            </div>
            <span className="leitner-inspect-pill shrink-0">
              {isArchivedBox(card.box) ? 'آرشیو — پایان مرور' : `مرحله ${faNum(card.box)} از ۵`}
            </span>
          </div>

          {/* Chapter / Topic */}
          <div>
            <label className="leitner-label mb-1.5">
              فصل یا مبحث درسی
            </label>
            <input
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="مثلاً: فصل ۱ - گوارش و جذب مواد"
              className="w-full min-h-11 px-3 rounded-xl yar-input font-semibold"
            />
          </div>

          {/* Question / Note Text */}
          <div>
            <label className="leitner-label mb-1.5">
              یادداشت یا سؤال <span className="text-rose-500">*</span>
            </label>
            <NoteEditor value={question} onChange={value => {setQuestion(value);setError('');setWarnings([]);setApprovedSignature('');}} />
            <label className="block mt-3 font-extrabold text-[var(--ink-secondary)]">پاسخ جداگانه (اختیاری)
              <textarea placeholder="پاسخ اختیاری" value={answer} onChange={e=>setAnswer(e.target.value)} className="w-full mt-2 min-h-20 rounded-xl yar-surface p-3 text-sm leading-7 font-medium"/>
            </label>
            {warnings.length > 0 && <div role="alert" className="mt-2 rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-3.5 text-amber-950 dark:text-amber-100 space-y-1.5 leading-6">
              <p className="text-xs font-extrabold">نکته‌ای با عبارت مشابه پیدا شد؛ ممکن است تکراری یا متناقض باشد. این بررسی فقط متنی و تقریبی است.</p>
              {warnings.map(({card:match,score,possibleConflict}) => <p key={match.id} className="text-xs">{Math.round(score*100)}٪ شباهت{possibleConflict?' · احتمال تفاوت در عبارت نفی':''}: {match.question}</p>)}
              <button type="button" onClick={() => {setApprovedSignature(`${card.subject}:${question.trim()}`);setWarnings([]);}} className="mt-1 min-h-10 rounded-xl px-3 py-2 border border-amber-400 text-xs font-bold cursor-pointer">ویرایش همین مورد را نگه دار</button>
            </div>}
          </div>

          {/* Mistake Cause */}
          <div>
            <label className="leitner-label mb-1.5">
              دلیل بروز اشتباه
            </label>
            <select
              value={cause}
              onChange={(e) => setCause(e.target.value)}
              className="yar-select w-full min-h-11 rounded-xl yar-input font-bold"
            >
              {MISTAKE_CAUSES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {/* Source and Importance */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="leitner-label mb-1.5">
                منبع تست
              </label>
              <input
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="مثلاً: کنکور ۱۴۰۲ تیر"
                className="w-full min-h-11 px-3 rounded-xl yar-input font-semibold"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="leitner-label">
                  میزان اهمیت
                </label>
                <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                  {faNum(importance)} از ۵
                </span>
              </div>
              <div className="leitner-star-picker flex items-center justify-between gap-1 h-11 px-2 rounded-xl" role="group" aria-label="میزان اهمیت">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setImportance(star)}
                    aria-label={`اهمیت ${faNum(star)} از ۵`}
                    aria-pressed={star <= importance}
                    className={`leitner-star-btn cursor-pointer ${star <= importance ? 'is-on' : ''}`}
                  >
                    <Star className="w-[18px] h-[18px]" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div role="alert" className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center gap-2 font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="min-h-11 px-4 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--bg-hover)] transition-colors font-bold text-xs cursor-pointer"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="leitner-submit flex items-center gap-2 min-h-11 px-5 rounded-xl font-extrabold text-xs cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>ذخیره تغییرات</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
