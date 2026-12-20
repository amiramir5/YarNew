import React, { useState } from 'react';
import {
  BookOpenCheck,
  Star,
  Plus,
  Check,
  RotateCcw,
  Sparkles,
  Eye,
  Image as ImageIcon,
  CheckCircle2,
  Trash2,
  Edit3,
  Loader2,
} from 'lucide-react';
import { MistakeCard } from '../../types';
import { LeitnerBoxInspectModal } from '../common/LeitnerBoxInspectModal';
import { EditMistakeModal } from '../common/EditMistakeModal';
import { ConfirmModal } from '../common/ConfirmModal';
import {
  getChaptersForGrade,
  MISTAKE_CAUSES,
  LEITNER_DAYS,
  getSubject,
  KONKOOR_SUBJECTS,
  FINAL_SUBJECTS,
} from '../../lib/constants';
import { Subject3DIcon } from '../common/Subject3DIcon';
import { addDays, faNum, studyDayKey, normalizeStudyDay } from '../../lib/jalali';
import { uid,stageCardImage } from '../../lib/storage';
import { extractOcrText } from '../../lib/ai';
import { resolveMistakeImageUrl } from '../../lib/cloudSync';
import { compressImage, shrinkImageDataUrl } from '../../lib/imageUtils';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { VoiceMicButton } from '../common/VoiceMicButton';
import { NoteEditor } from '../common/NoteEditor';
import { FormattedNote } from '../common/FormattedNote';
import { similarNotes } from '../../lib/noteFormatting';

interface MistakesViewProps {
  mistakes: MistakeCard[];
  checklist: Record<string, boolean>;
  onAddMistake: (card: MistakeCard) => boolean;
  onReviewResult: (cardId: string, remembered: Grade) => boolean;
  onDeleteMistake: (cardId: string) => void;
  onToggleChecklistItem: (key: string) => void;
  onOpenLightbox: (src: string) => void;
  onUpdateMistake?: (card: MistakeCard) => void;
  onRestoreMistake?: (cardId: string) => void;
  onPermanentDeleteMistake?: (cardId: string) => void;
}

const MistakeImageThumbnail: React.FC<{
  imageData: string;
  onOpenLightbox: (src: string) => void;
}> = ({ imageData, onOpenLightbox }) => {
  const [resolvedSrc, setResolvedSrc] = useState<string>(() =>
    imageData.startsWith('data:') || imageData.startsWith('http') ? imageData : ''
  );

  React.useEffect(() => {
    let isMounted = true;
    resolveMistakeImageUrl(imageData).then((url) => {
      if (isMounted && url) setResolvedSrc(url);
    });
    return () => {
      isMounted = false;
    };
  }, [imageData]);

  if (!resolvedSrc) {
    return (
      <div className="w-16 h-16 rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex items-center justify-center text-[#767C86] text-[10px]">
        …
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenLightbox(resolvedSrc)}
      className="rounded-xl overflow-hidden border border-[var(--border-hairline)] w-16 h-16 shrink-0 cursor-pointer"
    >
      <img src={resolvedSrc} alt="پیوست" className="w-full h-full object-cover" />
    </button>
  );
};

const REVIEW_STAGES = [
  { id: 'study', label: 'مطالعه' },
  { id: 'r1', label: 'م۱' },
  { id: 'r2', label: 'م۲' },
  { id: 'r3', label: 'م۳' },
  { id: 'final', label: 'جمع' },
];

export const MistakesView: React.FC<MistakesViewProps> = ({
  mistakes,
  checklist,
  onAddMistake,
  onReviewResult,
  onDeleteMistake,
  onToggleChecklistItem,
  onOpenLightbox,
  onUpdateMistake,
  onRestoreMistake,
  onPermanentDeleteMistake,
}) => {
  const today = studyDayKey();

  const [activeTab, setActiveTab] = useState<'review' | 'add' | 'checklist' | 'trash'>('review');
  const [editingCard, setEditingCard] = useState<MistakeCard | null>(null);
  const [revealedCardIds, setRevealedCardIds] = useState<Set<string>>(() => new Set());
  const handleRevealCard = (cardId: string) => {
    setRevealedCardIds((prev) => new Set(prev).add(cardId));
  };
  const [answer, setAnswer] = useState('');
  const [reviewed, setReviewed] = useState(0);
  const [filters, setFilters] = useState({subject:'',chapter:'',box:'',query:''});
  const handleReviewResult = (cardId: string, remembered: Grade) => {
    if (!onReviewResult(cardId, remembered)) return;
    setReviewed(n => n + 1);
    setRevealedCardIds((prev) => {
      const next = new Set(prev);
      next.delete(cardId);
      return next;
    });
  };
  const [permanentDeleteCardId, setPermanentDeleteCardId] = useState<string | null>(null);

  const [subject, setSubject] = useState('bio');
  const [grade, setGrade] = useState<'دهم' | 'یازدهم' | 'دوازدهم'>('دهم');
  const [chapter, setChapter] = useState('');
  const [cause, setCause] = useState(MISTAKE_CAUSES[0]);
  const [importance, setImportance] = useState(3);
  const [question, setQuestion] = useState('');
  const [noteWarnings, setNoteWarnings] = useState<ReturnType<typeof similarNotes>>([]);
  const [approvedNote, setApprovedNote] = useState('');
  const [source, setSource] = useState('');
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [isImageProcessing, setIsImageProcessing] = useState(false);
  const [isOcrLoading, setIsOcrLoading] = useState(false);
  const [ocrError, setOcrError] = useState('');

  const [checklistGrade, setChecklistGrade] = useState<'دهم' | 'یازدهم' | 'دوازدهم'>('دهم');
  const [checklistSubject, setChecklistSubject] = useState('bio');
  const [inspectBox, setInspectBox] = useState<number | null>(null);

  const filteredChapters = getChaptersForGrade(subject, grade);

  const handleImagePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset immediately so picking the same file again still fires onChange.
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setOcrError('فایل انتخاب‌شده تصویر نیست.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setOcrError('حجم تصویر نباید بیشتر از ۲۰ مگابایت باشد.');
      return;
    }

    setIsImageProcessing(true);
    setOcrError('');
    try {
      // Raw phone photos can be 8-20MB (~10M+ base64 chars) and would alone
      // exhaust localStorage. Compress before the image ever reaches storage.
      const compressed = await compressImage(file, 1280, 0.72);
      const shrunk = await shrinkImageDataUrl(compressed, 220_000);
      await stageCardImage(shrunk);
      setImageBase64(shrunk);
    } catch {
      setOcrError('خطا در فشرده‌سازی تصویر. یک تصویر دیگر امتحان کنید.');
    } finally {
      setIsImageProcessing(false);
    }
  };

  const handleOcrExtract = async () => {
    if (!imageBase64) return;
    setIsOcrLoading(true);
    setOcrError('');
    try {
      const text = await extractOcrText(imageBase64);
      if (text) setQuestion((prev) => (prev ? `${prev}\n\n${text}` : text));
    } catch (err: any) {
      setOcrError(err.message || 'خطا در استخراج متن');
    } finally {
      setIsOcrLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || isImageProcessing) return;
    const signature = `${subject}:${question.trim()}`;
    const warnings = similarNotes(question, subject, mistakes);
    if (warnings.length && approvedNote !== signature) { setNoteWarnings(warnings); return; }
    const now = Date.now();
    if (!onAddMistake({
      id: uid(),
      created_at: now,
      updated_at: now,
      deleted_at: null,
      device_id: 'client',
      subject,
      chapter: chapter || undefined,
      cause,
      question: question.trim() + (answer.trim() ? answerMarker + answer.trim() : ''),
      source: source.trim() || undefined,
      importance,
      image_data: imageBase64,
      box: 1,
      next_review: addDays(today, LEITNER_DAYS[0]),
      history: [],
    })) return;
    setQuestion('');
    setAnswer('');
    setReviewed(0);
    setNoteWarnings([]); setApprovedNote('');
    setSource('');
    setImageBase64(null);
    setActiveTab('review');
  };

  const dueTodayCards = mistakes.filter((m) => !m.deleted_at && normalizeStudyDay(m.next_review) <= today);
  const activeMistakes = mistakes.filter((m) => !m.deleted_at);
  const matches = activeMistakes.filter(c => (!filters.subject || filters.subject === c.subject)
    && (!filters.chapter || filters.chapter === c.chapter)
    && (!filters.box || filters.box === String(c.box))
    && [c.question,c.source,c.chapter,getSubject(c.subject).name].some(field=>field?.includes(filters.query.trim())));
  const deletedMistakes = mistakes.filter((m) => m.deleted_at);
  const boxCounts = [1, 2, 3, 4, 5].map((b) => activeMistakes.filter((m) => m.box === b).length);

  const currentChecklistChapters = getChaptersForGrade(checklistSubject, checklistGrade)
    .map((ch) => ch.replace(`${checklistGrade}:`, '').trim());
  const reviewTotal = reviewed + dueTodayCards.length;
  const reviewProgress = reviewTotal > 0 ? (reviewed / reviewTotal) * 100 : 0;

  return (
    <div className="mistakes-view space-y-3 sm:space-y-4 animate-in fade-in duration-150">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h1 className="text-base sm:text-xl font-black text-[var(--ink-primary)]">
            دفترچه غلط و لایتنر
          </h1>
          <p className="text-[11px] text-[var(--ink-muted)]">
            مرور فاصله‌دار ۵ مرحله‌ای و چک‌لیست فصول
          </p>
        </div>

        {/* Compact 5-Stage Leitner Strip */}
        <div className="grid grid-cols-5 gap-1.5">
          {[1, 2, 3, 4, 5].map((b, idx) => (
            <button
              key={b}
              type="button"
              onClick={() => setInspectBox(b)}
              className="px-2 py-1.5 rounded-xl editorial-card text-center cursor-pointer hover:border-[var(--accent)]/40"
              title={`مرحله ${faNum(b)} (${faNum(LEITNER_DAYS[idx])} روز)`}
            >
              <span className="block text-[9.5px] text-[#767C86]">م{faNum(b)}</span>
              <span className="font-mono text-xs font-black text-[var(--accent-ink)] tabular-nums">
                {faNum(boxCounts[idx])}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Compact Segmented Sub-Tabs */}
      <div className="p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] grid grid-cols-4 gap-1 text-[11px] font-bold">
        {[
          { id: 'review' as const, label: `مرور (${faNum(dueTodayCards.length)})` },
          { id: 'add' as const, label: 'ثبت جدید' },
          { id: 'checklist' as const, label: 'فصول' },
          { id: 'trash' as const, label: `بازیافت (${faNum(deletedMistakes.length)})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setActiveTab(t.id)}
            className={`py-2 rounded-lg transition-all cursor-pointer truncate px-1 ${
              activeTab === t.id
                ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                : 'text-[var(--ink-muted)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: Review Due Cards */}
      {activeTab === 'review' && <details className="editorial-card p-3 text-xs space-y-2">
        <summary className="cursor-pointer font-bold text-sm leading-10">جست‌وجو و مدیریت همهٔ کارت‌ها</summary>
        <p>ستاره‌ها اهمیت کارت را نشان می‌دهند. مرحلهٔ بالاتر یعنی فاصلهٔ بیشتر تا مرور بعدی. کارت سخت فردا در همین مرحله مرور می‌شود.</p>
        <input type="search" aria-label="جست‌وجوی متن کارت" placeholder="جست‌وجوی متن کارت" className="w-full p-2 yar-surface min-h-11 rounded-lg text-sm" value={filters.query} onChange={e=>setFilters({...filters,query:e.target.value})}/>
        <div className="grid grid-cols-3 gap-1">{(['subject','chapter','box'] as const).map((key,i)=><select key={key} aria-label={['درس','فصل','مرحله'][i]} className="min-w-0 yar-surface h-11 rounded-lg" value={filters[key]} onChange={e=>setFilters({...filters,[key]:e.target.value})}>
          <option value="">{['درس','فصل','مرحله'][i]}</option>
          {[...new Set(activeMistakes.map(c=>String(c[key]||'')))].filter(Boolean).sort().map(v=><option key={v} value={v}>{key==='subject'?getSubject(v).name:faNum(v)}</option>)}
        </select>)}</div>
        {!matches.length && <p role="status">کارتی پیدا نشد.</p>}
        {matches
          .sort((a,b)=>`${a.subject}${a.chapter}`.localeCompare(`${b.subject}${b.chapter}`,'fa')).map((c,i,list)=><div key={c.id}>
          {(!i||list[i-1].chapter!==c.chapter||list[i-1].subject!==c.subject)&&<strong>{getSubject(c.subject).name} · {c.chapter||'بدون فصل'}</strong>}
          <button className="block text-right w-full truncate min-h-11 text-sm" onClick={()=>setEditingCard(c)}>ویرایش · {recallSides(c.question,c.question).front}</button>
        </div>)}
      </details>}
      {activeTab === 'review' && (
        <div className="space-y-3">
          {dueTodayCards.length === 0 ? (
            <div className="editorial-card p-3.5 sm:p-4 leitner-done">
              <div className="text-center py-8 space-y-2.5">
                <div className="inline-flex items-center gap-2 text-xs text-[#0F9D68] dark:text-[#22C58B] font-bold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>همه کارت‌های امروز مرور شده‌اند!</span>
                </div>
                <div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('add')}
                    className="h-10 px-4 rounded-xl neu-btn-primary text-xs font-bold cursor-pointer"
                  >
                    + ثبت یادداشت یا سؤال
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="leitner-progress-row space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold">
                  <span>کارت {faNum(reviewed + 1)} از {faNum(reviewTotal)}</span>
                  <span className="text-[var(--ink-muted)] font-bold">{faNum(dueTodayCards.length)} کارت مونده</span>
                </div>
                <div
                  className="leitner-progress h-1.5 rounded-full overflow-hidden"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={reviewTotal}
                  aria-valuenow={reviewed}
                  aria-label="پیشرفت مرور امروز"
                >
                  <div className="leitner-progress-fill h-full rounded-full" style={{ width: `${reviewProgress}%` }} />
                </div>
              </div>
              {dueTodayCards.slice(0, 1).map((card) => {
                const subj = getSubject(card.subject);
                const sides = recallSides(card.question, `نکتهٔ ${card.chapter || subj.name} را به یاد بیاور.`);
                const note = !needsAnswer(card.question);
                const isRevealed = note || revealedCardIds.has(card.id);
                return (
                  <div key={card.id} className="leitner-deck">
                    <div className="leitner-flashcard p-3.5 sm:p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <Subject3DIcon subject={subj} size="xs" />
                          <div className="min-w-0">
                            <span className="text-[13px] font-extrabold text-[var(--ink-primary)] block truncate">
                              {subj.name} {card.chapter ? `— ${card.chapter}` : ''}
                            </span>
                            <span className="leitner-meta text-[10.5px] text-[#767C86] block font-bold">
                              مرحله {faNum(card.box)} از ۵{isRevealed ? ` · ${card.cause}` : ''}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          {Array.from({ length: 5 }, (_, i) => (
                            <Star
                              key={i}
                              className={`w-3 h-3 ${
                                i < card.importance ? 'fill-amber-400 text-amber-400' : 'text-black/10 dark:text-white/15'
                              }`}
                            />
                          ))}
                        </div>
                      </div>

                      <div className="leitner-question p-4 rounded-xl text-base leading-8 whitespace-pre-line [overflow-wrap:anywhere]">
                        <FormattedNote text={note ? card.question : sides.front} />
                      </div>

                      {isRevealed && card.image_data && (
                        <MistakeImageThumbnail imageData={card.image_data} onOpenLightbox={onOpenLightbox} />
                      )}

                      {isRevealed && (
                        <div className="leitner-answer leitner-answer-panel p-3.5 rounded-xl text-[11px] leading-relaxed space-y-2">
                          <div className="flex items-center justify-between gap-2 font-extrabold text-[var(--accent-ink)]">
                            <span>{note ? 'یادداشت' : 'پاسخ و تحلیل خطا'}</span>
                            <span>موعد مرور {faNum(card.next_review)}</span>
                          </div>
                          {!note && <div className="text-[15px] font-bold leading-8"><FormattedNote text={sides.back}/></div>}
                          <p className="text-[var(--ink-primary)] font-semibold">
                            <span className="font-extrabold">علت اشتباه: </span>
                            {card.cause}
                          </p>
                          {card.source && (
                            <p className="text-[var(--ink-secondary)] font-semibold">
                              <span className="font-extrabold">منبع: </span>
                              {card.source}
                            </p>
                          )}
                          {card.history && card.history.length > 0 && (
                            <p className="text-[var(--ink-muted)] font-semibold">
                              تعداد مرورهای قبلی: {faNum(card.history.length)} · آخرین نتیجه:{' '}
                              {card.history.at(-1)?.hard ? 'سخت بود' : card.history.at(-1)?.right ? 'بلد بودم' : 'فراموش کردم'}
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        {isRevealed ? (
                          <div className="flex flex-wrap items-center gap-1.5 [&>button]:min-h-10">
                            <button
                              type="button"
                              className="leitner-action-btn is-hard text-xs px-3.5 rounded-xl yar-surface cursor-pointer"
                              onClick={() => handleReviewResult(card.id, 'hard')}
                            >
                              سخت بود
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewResult(card.id, true)}
                              className="leitner-action-btn is-good px-4 rounded-xl neu-btn-primary text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Check className="w-4 h-4" />
                              <span>بلد بودم</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReviewResult(card.id, false)}
                              className="leitner-action-btn is-forgot px-4 rounded-xl bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-extrabold border border-rose-500/20 flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>فراموش کردم</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRevealCard(card.id)}
                            className="leitner-action-btn is-reveal min-h-10 px-4 rounded-xl neu-btn-secondary text-xs font-extrabold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                            <span>نمایش پاسخ</span>
                          </button>
                        )}

                        <div className="flex items-center gap-1 mr-auto">
                          <button
                            type="button"
                            onClick={() => setEditingCard(card)}
                            className="w-9 h-9 rounded-lg text-[#767C86] hover:text-[var(--accent-ink)] flex items-center justify-center cursor-pointer"
                            title="ویرایش"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <AnimatedDeleteButton onDelete={() => onDeleteMistake(card.id)} confirmRequired={true} title="انتقال به بازیافت" />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: Add New Mistake */}
      {activeTab === 'add' && (
        <div className="editorial-card p-4 sm:p-5 max-w-xl space-y-3">
          <form onSubmit={handleSubmit} className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-1.5">
              {(['دهم', 'یازدهم', 'دوازدهم'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setGrade(g);
                    setChapter('');
                  }}
                  className={`h-8 rounded-xl font-bold cursor-pointer ${
                    grade === g ? 'bg-[var(--accent)] text-white' : 'bg-[var(--bg-subtle)] text-[#4B515A]'
                  }`}
                >
                  پایه {g}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={subject}
                onChange={(e) => {
                  setSubject(e.target.value);
                  setChapter('');
                }}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] font-bold"
              >
                <optgroup label="دروس اختصاصی">
                  {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
                <optgroup label="دروس عمومی">
                  {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              </select>

              <select
                value={chapter}
                onChange={(e) => setChapter(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]"
              >
                <option value="">— فصل ({grade}) —</option>
                {filteredChapters.map((ch, idx) => {
                  const label = ch.replace(`${grade}:`, '').trim();
                  return <option key={idx} value={label}>{label}</option>;
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={cause}
                onChange={(e) => setCause(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]"
              >
                {MISTAKE_CAUSES.map((c, idx) => <option key={idx} value={c}>{c}</option>)}
              </select>

              <div className="flex items-center justify-between h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]">
                <span className="text-[11px] font-bold text-[#767C86]">اهمیت:</span>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button key={star} type="button" onClick={() => setImportance(star)} className="cursor-pointer">
                      <Star className={`w-3.5 h-3.5 ${star <= importance ? 'fill-amber-400 text-amber-400' : 'text-black/15 dark:text-white/15'}`} />
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="relative">
              <p className="mb-2 text-sm leading-7">یادداشت را مستقیم می‌خوانی. برای مرور پرسشی، پاسخ را جدا بنویس یا از {'{{جای خالی}}'} استفاده کن.</p>
              <NoteEditor value={question} onChange={value => {setQuestion(value);setNoteWarnings([]);setApprovedNote('');}} />
              <label className="block mt-3 font-bold">پاسخ جداگانه (اختیاری)
                <textarea placeholder="پاسخ اختیاری" value={answer} onChange={e=>setAnswer(e.target.value)} className="w-full mt-2 rounded-xl yar-surface p-3 text-sm leading-7 font-normal"/>
              </label>
              <div className="absolute bottom-2 left-2">
                <VoiceMicButton
                  onTranscript={(text) =>
                    setQuestion((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${text}`)
                  }
                  title="گفتن صورت سوال با صدا"
                />
              </div>
            </div>

            {noteWarnings.length > 0 && <div role="alert" className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 space-y-3 text-xs leading-6">
              <p className="font-bold">پیش از ثبت، این نکته‌ها را مقایسه کن</p>
              {noteWarnings.map(({card,possibleConflict}) => <div key={card.id}><strong>{possibleConflict ? 'احتمال اختلاف در نفی یا تأیید جمله' : 'نکتهٔ مشابه یا تکراری'}</strong><p><FormattedNote text={card.question} /></p></div>)}
              <p>این بررسی محلی است و صحت علمی یا تناقض معنایی را قطعی تشخیص نمی‌دهد.</p>
              <button type="button" onClick={() => {setApprovedNote(`${subject}:${question.trim()}`);setNoteWarnings([]);}} className="yar-surface rounded-xl px-3 py-3 font-bold cursor-pointer">مقایسه کردم؛ اجازهٔ ثبت جداگانه</button>
            </div>}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl editorial-card-subtle">
              <label className={`inline-flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-ink)] ${isImageProcessing ? 'opacity-60 cursor-wait' : 'cursor-pointer'}`}>
                {isImageProcessing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <ImageIcon className="w-3.5 h-3.5" />
                )}
                <span>{isImageProcessing ? 'در حال فشرده‌سازی…' : 'پیوست عکس سوال'}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImagePick}
                  disabled={isImageProcessing}
                  className="hidden"
                />
              </label>
              {imageBase64 && (
                <div className="flex items-center gap-2">
                  <button type="button" onClick={handleOcrExtract} disabled={isOcrLoading} className="h-7 px-2.5 rounded-lg neu-btn-primary text-[10.5px] font-bold flex items-center gap-1 cursor-pointer">
                    <Sparkles className="w-3 h-3" />
                    <span>{isOcrLoading ? 'استخراج…' : 'OCR با AI'}</span>
                  </button>
                  <button type="button" onClick={() => setImageBase64(null)} className="text-rose-600 text-[11px] font-bold cursor-pointer">حذف</button>
                </div>
              )}
            </div>
            {ocrError && <p className="text-rose-600 text-xs">{ocrError}</p>}

            <input
              type="text"
              value={source}
              onChange={(e) => setSource(e.target.value)}
              placeholder="منبع (اختیاری)"
              className="w-full h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]"
            />

            <button
              type="submit"
              disabled={isImageProcessing}
              className="w-full h-10 rounded-xl neu-btn-primary font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isImageProcessing ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>{isImageProcessing ? 'در حال آماده‌سازی تصویر…' : 'ثبت در خانه اول لایتنر'}</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB: Chapter Checklist */}
      {activeTab === 'checklist' && (
        <div className="editorial-card p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <select
              value={checklistSubject}
              onChange={(e) => setChecklistSubject(e.target.value)}
              className="h-8 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-xs font-bold"
            >
              <optgroup label="دروس اختصاصی">
                {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
              <optgroup label="دروس عمومی">
                {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </optgroup>
            </select>

            <div className="inline-flex items-center p-0.5 bg-[var(--bg-subtle)] rounded-xl text-[11px] font-bold">
              {(['دهم', 'یازدهم', 'دوازدهم'] as const).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setChecklistGrade(g)}
                  className={`px-2.5 py-1 rounded-lg cursor-pointer ${
                    checklistGrade === g ? 'bg-[var(--bg-surface)] text-[var(--accent-ink)] shadow-xs' : 'text-[#767C86]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            {currentChecklistChapters.map((chName, idx) => (
              <div key={idx} className="p-2.5 rounded-xl editorial-card-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <span className="font-bold text-xs text-[var(--ink-primary)]">
                  {faNum(idx + 1)}. {chName}
                </span>
                <div className="grid grid-cols-5 gap-1 shrink-0">
                  {REVIEW_STAGES.map((st) => {
                    const key = `${checklistSubject}|${checklistGrade}|${idx}|${st.id}`;
                    const isChecked = !!checklist[key];
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => onToggleChecklistItem(key)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border text-center cursor-pointer ${
                          isChecked
                            ? 'bg-[var(--accent)] text-white border-transparent'
                            : 'border-[var(--border-hairline)] bg-[var(--bg-surface)] text-[#767C86]'
                        }`}
                      >
                        {st.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB: Recycle Bin */}
      {activeTab === 'trash' && (
        <div className="editorial-card p-3.5 sm:p-4 space-y-3">
          {deletedMistakes.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#767C86] editorial-card-subtle">
              سطل بازیافت خالی است.
            </div>
          ) : (
            <div className="space-y-2.5">
              {deletedMistakes.map((card) => {
                const subj = getSubject(card.subject);
                return (
                  <div key={card.id} className="p-3 rounded-xl border border-rose-500/20 bg-rose-500/5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{subj.name} · مرحله {faNum(card.box)}</span>
                      <div className="flex items-center gap-1.5">
                        <button type="button" onClick={() => onRestoreMistake?.(card.id)} className="h-7 px-2.5 rounded-lg bg-[#0F9D68] text-white text-[10.5px] font-bold cursor-pointer">
                          بازیابی
                        </button>
                        <button type="button" onClick={() => setPermanentDeleteCardId(card.id)} className="h-7 px-2.5 rounded-lg bg-rose-600 text-white text-[10.5px] font-bold cursor-pointer">
                          حذف دائم
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] line-clamp-2"><FormattedNote text={card.question} /></p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {inspectBox !== null && (
        <LeitnerBoxInspectModal
          isOpen={true}
          onClose={() => setInspectBox(null)}
          boxNumber={inspectBox}
          intervalDays={LEITNER_DAYS[inspectBox - 1] || 1}
          cards={mistakes}
          onOpenLightbox={onOpenLightbox}
        />
      )}

      {editingCard && (
        <EditMistakeModal
          isOpen={Boolean(editingCard)}
          card={editingCard}
          cards={mistakes}
          onClose={() => setEditingCard(null)}
          onSave={(updated) => {
            onUpdateMistake?.(updated);
            setEditingCard(null);
          }}
        />
      )}

      {permanentDeleteCardId && (
        <ConfirmModal
          isOpen={Boolean(permanentDeleteCardId)}
          title="حذف دائمی کارت"
          message="این کارت به صورت دائم حذف خواهد شد. آیا مطمئنید؟"
          confirmLabel="حذف دائم"
          cancelLabel="انصراف"
          isDestructive={true}
          onConfirm={() => {
            if (permanentDeleteCardId) {
              onPermanentDeleteMistake?.(permanentDeleteCardId);
              setPermanentDeleteCardId(null);
            }
          }}
          onCancel={() => setPermanentDeleteCardId(null)}
        />
      )}
    </div>
  );
};
import { answerMarker, needsAnswer, recallSides, type Grade } from '../../lib/recall';
