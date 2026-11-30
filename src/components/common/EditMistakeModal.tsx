import React, { useState, useEffect } from 'react';
import { X, Save, Star, AlertCircle, Edit3 } from 'lucide-react';
import { MistakeCard } from '../../types';
import { MISTAKE_CAUSES, getSubject } from '../../lib/constants';
import { Subject3DIcon } from './Subject3DIcon';
import { faNum } from '../../lib/jalali';

interface EditMistakeModalProps {
  card: MistakeCard | null;
  isOpen: boolean;
  onClose: () => void;
  onSave: (updated: MistakeCard) => void;
}

export const EditMistakeModal: React.FC<EditMistakeModalProps> = ({
  card,
  isOpen,
  onClose,
  onSave,
}) => {
  const [question, setQuestion] = useState('');
  const [cause, setCause] = useState(MISTAKE_CAUSES[0]);
  const [source, setSource] = useState('');
  const [importance, setImportance] = useState(3);
  const [chapter, setChapter] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (card) {
      setQuestion(card.question || '');
      setCause(card.cause || MISTAKE_CAUSES[0]);
      setSource(card.source || '');
      setImportance(card.importance || 3);
      setChapter(card.chapter || '');
      setError('');
    }
  }, [card]);

  if (!isOpen || !card) return null;

  const subj = getSubject(card.subject);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) {
      setError('متن تست یا نکته نمی‌تواند خالی باشد.');
      return;
    }

    const updated: MistakeCard = {
      ...card,
      question: question.trim(),
      cause,
      source: source.trim() || undefined,
      importance,
      chapter: chapter.trim() || undefined,
      updated_at: Date.now(),
    };

    onSave(updated);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#0b1728] rounded-3xl border border-slate-200 dark:border-blue-900/60 shadow-2xl flex flex-col overflow-hidden text-right">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-slate-900/40">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-100/70 dark:bg-blue-950/70 text-blue-700 dark:text-blue-300">
              <Edit3 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-[#141619] dark:text-[#F3F4F6]">
                ویرایش کارت لایتنر
              </h3>
              <p className="text-[11px] text-[#767C86] dark:text-[#8E95A2] mt-0.5">
                تغییر متن و علت اشتباه بدون تغییر جایگاه در جعبه (مرحله {faNum(card.box)})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-4 sm:p-5 space-y-4 text-xs overflow-y-auto max-h-[75vh]">
          {/* Card Meta Badge */}
          <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F7F7F5] dark:bg-[#202328] border border-slate-200/60 dark:border-slate-700/60">
            <div className="flex items-center gap-2.5">
              <Subject3DIcon subject={subj} size="sm" />
              <div>
                <span className="font-bold text-[#141619] dark:text-[#F3F4F6] text-xs block">
                  {subj.name}
                </span>
                <span className="text-[10px] text-slate-400">
                  شناسه کارت: {card.id.slice(0, 8)}...
                </span>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60">
              مرحله {faNum(card.box)} از ۵
            </span>
          </div>

          {/* Chapter / Topic */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              فصل یا مبحث درسی
            </label>
            <input
              type="text"
              value={chapter}
              onChange={(e) => setChapter(e.target.value)}
              placeholder="مثلاً: فصل ۱ - گوارش و جذب مواد"
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-white dark:bg-slate-800 text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-xs"
            />
          </div>

          {/* Question / Note Text */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              صورت تست یا نکته اشتباه <span className="text-rose-500">*</span>
            </label>
            <textarea
              rows={4}
              value={question}
              onChange={(e) => {
                setQuestion(e.target.value);
                if (error) setError('');
              }}
              placeholder="صورت سؤال یا نکته دام‌دار تستی را اینجا بنویسید..."
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-white dark:bg-slate-800 text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-xs leading-relaxed"
            />
          </div>

          {/* Mistake Cause */}
          <div>
            <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              دلیل بروز اشتباه
            </label>
            <select
              value={cause}
              onChange={(e) => setCause(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-white dark:bg-slate-800 text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-xs"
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
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                منبع تست
              </label>
              <input
                type="text"
                value={source}
                onChange={(e) => setSource(e.target.value)}
                placeholder="مثلاً: کنکور ۱۴۰۲ تیر"
                className="w-full px-3 py-2 rounded-xl border border-[var(--border-hairline)] bg-white dark:bg-slate-800 text-[#141619] dark:text-[#F3F4F6] focus:outline-none focus:ring-2 focus:ring-blue-500/30 text-xs"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                میزان اهمیت (۱ تا ۵)
              </label>
              <div className="flex items-center gap-1.5 py-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setImportance(star)}
                    className="p-1 hover:scale-110 transition-transform cursor-pointer"
                  >
                    <Star
                      className={`w-5 h-5 ${
                        star <= importance
                          ? 'fill-amber-400 text-amber-400'
                          : 'text-slate-200 dark:text-slate-700'
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-3 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-[var(--border-hairline)] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors font-bold text-xs"
            >
              انصراف
            </button>
            <button
              type="submit"
              className="flex items-center gap-2 px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-500/20 transition-all cursor-pointer"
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
