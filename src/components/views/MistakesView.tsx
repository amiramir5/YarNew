import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Edit3,
  Eye,
  Flame,
  HelpCircle,
  History,
  Image as ImageIcon,
  Layers,
  Lightbulb,
  Loader2,
  NotebookPen,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  SquarePen,
  Star,
  Trash2,
  Trophy,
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
import { addDays, faNum, formatPersianDate, studyDayKey, normalizeStudyDay } from '../../lib/jalali';
import { uid, stageCardImage } from '../../lib/storage';
import { extractOcrText } from '../../lib/ai';
import { resolveMistakeImageUrl } from '../../lib/cloudSync';
import { compressImage, shrinkImageDataUrl } from '../../lib/imageUtils';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { VoiceMicButton } from '../common/VoiceMicButton';
import { NoteEditor } from '../common/NoteEditor';
import { FormattedNote } from '../common/FormattedNote';
import {normalizeText} from '../../lib/rhythm';

function Practice({active,archive,open}:{active:MistakeCard[];archive:MistakeCard[];open:(src:string)=>void}){
  const [mode,setMode]=useState('active');
  const [query,setQuery]=useState('');
  const [index,setIndex]=useState(0);
  const [revealed,reveal]=useState(false);
  const today=studyDayKey();
  const deck=(mode==='archive'?archive:active).filter(c=>(mode!=='hard'||(c.history||[]).filter(h=>!h.right||h.hard).length>=2)&&normalizeText([getSubject(c.subject).name,c.chapter,c.source,c.question].join(' ')).includes(normalizeText(query)));
  const card=deck[index], history=card?.history||[];
  const go=(i:number)=>{setIndex(i);reveal(false)};
  return <>
    <p>تعداد مرورها در ۷ روز آینده، بدون احتساب مرورهای تازه</p>
    <div className="practice-week">{Array.from({length:7},(_,i)=>{
      const day=addDays(today,i+1);
      const count=active.filter(c=>normalizeStudyDay(c.next_review)===day).length;
      return <div key={day} className={count?'has-cards':''}><bdi dir="ltr">{formatPersianDate(day,'short').split('/').slice(-2).join('/')}</bdi><strong>{faNum(count)}</strong></div>;
    })}</div>
    <p><strong>تمرین آزاد</strong> · زمان مرور و مرحله تغییر نمی‌کند.</p>
    <div className="grid sm:grid-cols-2 gap-2"><select aria-label="گروه تمرین" value={mode} onChange={e=>{setMode(e.target.value);go(0)}}><option value="active">فعال</option><option value="hard">حداقل دو بار سخت یا غلط</option><option value="archive">آرشیو</option></select>
    <input type="search" placeholder="درس، فصل یا متن" aria-label="جست‌وجوی تمرین" value={query} onChange={e=>{setQuery(e.target.value);go(0)}}/></div>
    {!card?<p>کارتی در این گروه پیدا نشد.</p>:<article className="practice-page"><header><strong>{getSubject(card.subject).name}{card.chapter&&` · ${card.chapter}`}</strong><span>{faNum(index+1)} از {faNum(deck.length)}</span></header>
    <FormattedNote text={recallSides(card.question,card.source||'نکته را به خاطر بیاور').front}/>
    {card.image_data&&<MistakeImageThumbnail imageData={card.image_data} onOpenLightbox={open}/>}
    {revealed&&<><div className="practice-answer"><FormattedNote text={recallSides(card.question,'').back}/></div>
      {!!history.length&&<p>موفقیت بدون کمک: {faNum(history.filter(h=>h.right&&!h.hard).length)} از {faNum(history.length)} · آخرین مرورها: {history.slice(-5).map(h=>`${formatPersianDate(studyDayKey(new Date(h.ts)),'short')} ${h.hard?'سخت':h.right?'درست':'غلط'}`).join('، ')}</p>}</>}
    <div className="practice-actions"><button className="neu-btn-primary rounded-xl" aria-expanded={revealed} onClick={()=>reveal(!revealed)}>{revealed?'پنهان کردن':'دیدن پاسخ'}</button>
    {deck.length>1&&<><button onClick={()=>go((index+1)%deck.length)}>بعدی</button><button onClick={()=>go((index+1+Math.floor(Math.random()*(deck.length-1)))%deck.length)}>تصادفی</button></>}</div></article>}
  </>;
}
import { similarNotes } from '../../lib/noteFormatting';
import {
  answerMarker,
  gradeCard,
  isArchivedBox,
  archiveTimestamp,
  isArchivedCard,
  needsAnswer,
  recallSides,
  reviewCard,
  type Grade,
} from '../../lib/recall';

type MistakesTab = 'review' | 'add' | 'checklist' | 'archive' | 'trash';

interface MistakesViewProps {
  mistakes: MistakeCard[];
  checklist: Record<string, boolean>;
  onAddMistake: (card: MistakeCard) => boolean;
  onReviewResult: (cardId: string, remembered: Grade) => boolean|number;
  onUndoReview?: (prev:MistakeCard,ts:number)=>boolean;
  onDeleteMistake: (cardId: string) => void;
  onToggleChecklistItem: (key: string) => void;
  onOpenLightbox: (src: string) => void;
  onUpdateMistake: (card: MistakeCard) => boolean;
  onRestoreMistake?: (cardId: string) => void;
  onRestoreArchivedMistake?: (cardId: string) => void;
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
      <div className="leitner-image-placeholder w-24 h-24 rounded-2xl border border-[var(--border-hairline)] bg-[var(--bg-subtle)] flex items-center justify-center text-[var(--ink-muted)] text-[10px] font-bold">
        …
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenLightbox(resolvedSrc)}
      className="leitner-image-thumb rounded-2xl overflow-hidden border border-[var(--border-hairline)] w-24 h-24 shrink-0 cursor-pointer"
      title="بزرگ‌نمایی تصویر"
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

const INTERVAL_SHORT: Record<number, string> = {
  1: 'فردا',
  3: '۳ روز',
  7: 'هفتهٔ بعد',
  14: '۲ هفته',
  30: 'ماه بعد',
};

const intervalLabel = (days: number) => INTERVAL_SHORT[days] || `${faNum(days)} روز`;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export const MistakesView: React.FC<MistakesViewProps> = ({
  mistakes,
  checklist,
  onAddMistake,
  onReviewResult,
  onUndoReview,
  onDeleteMistake,
  onToggleChecklistItem,
  onOpenLightbox,
  onUpdateMistake,
  onRestoreMistake,
  onRestoreArchivedMistake,
  onPermanentDeleteMistake,
}) => {
  const today = studyDayKey();

  const [activeTab, setActiveTab] = useState<MistakesTab>('review');
  const [editingCard, setEditingCard] = useState<MistakeCard | null>(null);
  const [revealedCardIds, setRevealedCardIds] = useState<Set<string>>(() => new Set());
  const handleRevealCard = (cardId: string) => {
    setRevealedCardIds((prev) => new Set(prev).add(cardId));
  };
  const [answer, setAnswer] = useState('');
  const [reviewed, setReviewed] = useState(0);
  const [filters, setFilters] = useState({ subject: '', chapter: '', box: '', query: '' });
  const [archiveFilters, setArchiveFilters] = useState({ subject: '', query: '' });
  const [exiting, setExiting] = useState<{ id: string; grade: Grade } | null>(null);
  const [feedback, setFeedback] = useState<{ grade: 'good' | 'hard' | 'forgot'; text: string } | null>(null);
  const exitTimer = useRef<number | null>(null);
  const feedbackTimer = useRef<number | null>(null);
  const [permanentDeleteCardId, setPermanentDeleteCardId] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (exitTimer.current) window.clearTimeout(exitTimer.current);
      if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    },
    []
  );

  const [practiceOpen,setPracticeOpen]=useState(false);
  const [lastReview,setLastReview]=useState<{card:MistakeCard;ts:number}|null>(null);
  const commitReview = (card: MistakeCard, remembered: Grade) => {
    const ts=onReviewResult(card.id, remembered);
    if(!ts)return;
    setLastReview(typeof ts==='number'?{card,ts}:null);
    const result = reviewCard(card.box, remembered, today);
    setReviewed((n) => n + 1);
    setRevealedCardIds((prev) => {
      const next = new Set(prev);
      next.delete(card.id);
      return next;
    });
    const kind: 'good' | 'hard' | 'forgot' = remembered === 'hard' ? 'hard' : remembered ? 'good' : 'forgot';
    const text =
      kind === 'good'
        ? result.archived
          ? 'آفرین! مرور این کارت کامل شد و به آرشیو رفت.'
          : `آفرین! کارت به مرحلهٔ ${faNum(result.box)} رفت · مرور بعدی ${intervalLabel(result.interval)}`
        : kind === 'hard'
          ? `ثبت شد؛ فردا دوباره در مرحلهٔ ${faNum(result.box)} مرور می‌شود`
          : 'اشکالی ندارد؛ فردا از مرحلهٔ ۱ دوباره می‌بینیش';
    setFeedback({ grade: kind, text });
    if (feedbackTimer.current) window.clearTimeout(feedbackTimer.current);
    feedbackTimer.current = window.setTimeout(() => setFeedback(null), 2200);
  };

  const requestReview = (card: MistakeCard, remembered: Grade) => {
    if (exiting) return;
    if (prefersReducedMotion()) {
      commitReview(card, remembered);
      return;
    }
    setExiting({ id: card.id, grade: remembered });
    if (exitTimer.current) window.clearTimeout(exitTimer.current);
    exitTimer.current = window.setTimeout(() => {
      commitReview(card, remembered);
      setExiting(null);
    }, 190);
  };

  const switchTab = (tab: MistakesTab) => {
    if (exitTimer.current) {
      window.clearTimeout(exitTimer.current);
      exitTimer.current = null;
    }
    setExiting(null);
    setActiveTab(tab);
  };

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
    if (warnings.length && approvedNote !== signature) {
      setNoteWarnings(warnings);
      return;
    }
    const now = Date.now();
    if (
      !onAddMistake({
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
      })
    )
      return;
    setQuestion('');
    setAnswer('');
    setReviewed(0);
    setNoteWarnings([]);
    setApprovedNote('');
    setSource('');
    setImageBase64(null);
    setActiveTab('review');
  };

  const archivedMistakes = mistakes.filter((m) => !m.deleted_at && isArchivedCard(m));
  const activeMistakes = mistakes.filter((m) => !m.deleted_at && !isArchivedCard(m));
  const dueTodayCards = activeMistakes.filter((m) => normalizeStudyDay(m.next_review) <= today);
  const matches = activeMistakes.filter(
    (c) =>
      (!filters.subject || filters.subject === c.subject) &&
      (!filters.chapter || filters.chapter === c.chapter) &&
      (!filters.box || filters.box === String(c.box)) &&
      [c.question, c.source, c.chapter, getSubject(c.subject).name].some((field) =>
        normalizeText(field||'').includes(normalizeText(filters.query))
      )
  );
  const archiveMatches = archivedMistakes
    .filter(
      (c) =>
        (!archiveFilters.subject || archiveFilters.subject === c.subject) &&
        [c.question, c.source, c.chapter, getSubject(c.subject).name].some((field) =>
          normalizeText(field||'').includes(normalizeText(archiveFilters.query))
        )
    )
    .sort((a, b) => archiveTimestamp(b) - archiveTimestamp(a));
  const deletedMistakes = mistakes.filter((m) => m.deleted_at);
  const boxCounts = [1, 2, 3, 4, 5].map((b) => activeMistakes.filter((m) => m.box === b).length);

  const currentChecklistChapters = getChaptersForGrade(checklistSubject, checklistGrade).map((ch) =>
    ch.replace(`${checklistGrade}:`, '').trim()
  );
  const checklistTotalCells = currentChecklistChapters.length * REVIEW_STAGES.length;
  const checklistDoneCells = currentChecklistChapters.reduce(
    (sum, _, idx) =>
      sum +
      REVIEW_STAGES.filter((st) => checklist[`${checklistSubject}|${checklistGrade}|${idx}|${st.id}`]).length,
    0
  );
  const checklistDoneChapters = currentChecklistChapters.filter((_, idx) =>
    REVIEW_STAGES.every((st) => checklist[`${checklistSubject}|${checklistGrade}|${idx}|${st.id}`])
  ).length;
  const checklistPercent = checklistTotalCells
    ? Math.round((checklistDoneCells / checklistTotalCells) * 100)
    : 0;

  const reviewTotal = reviewed + dueTodayCards.length;
  const reviewProgress = reviewTotal > 0 ? (reviewed / reviewTotal) * 100 : 0;
  const heroProgress = reviewTotal > 0 ? (reviewed / reviewTotal) * 100 : 100;
  const nextDueTomorrow = activeMistakes.filter(
    (m) => normalizeStudyDay(m.next_review) === addDays(today, 1)
  ).length;
  const checklistSubj = getSubject(checklistSubject);

  const tabs = [
    { id: 'review' as const, label: 'مرور', icon: BookOpenCheck, count: dueTodayCards.length, showCount: true },
    { id: 'add' as const, label: 'ثبت جدید', icon: SquarePen, count: 0, showCount: false },
    { id: 'checklist' as const, label: 'فصول', icon: BookOpen, count: 0, showCount: false },
    {
      id: 'archive' as const,
      label: 'آرشیو',
      icon: Archive,
      count: archivedMistakes.length,
      showCount: archivedMistakes.length > 0,
    },
    { id: 'trash' as const, label: 'بازیافت', icon: Trash2, count: deletedMistakes.length, showCount: deletedMistakes.length > 0 },
  ];

  return (
    <div className="mistakes-view leitner-view mx-auto w-full max-w-3xl space-y-3.5 sm:space-y-4 animate-in fade-in duration-150">
      {/* Hero deck header */}
      <div className="leitner-hero relative overflow-hidden rounded-[26px] border p-4 sm:p-5">
        <div className="relative z-[1] flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <span className="leitner-eyebrow inline-flex items-center gap-1.5 text-[11px] font-extrabold">
              <Sparkles className="w-3.5 h-3.5" />
              لایتنر هوشمند
            </span>
            <h1 className="text-lg sm:text-2xl font-black text-[var(--ink-primary)] leading-tight">
              دفترچه غلط و لایتنر
            </h1>
            <p className="text-[11px] text-[var(--ink-secondary)] font-semibold">
              مرور فاصله‌دار ۵ مرحله‌ای · آرشیو کارت‌های کامل‌شده · چک‌لیست فصول
            </p>
          </div>
          <div
            className="leitner-hero-ring shrink-0"
            style={{
              background: `conic-gradient(var(--accent) ${heroProgress}%, color-mix(in srgb, var(--accent) 14%, var(--bg-subtle)) 0)`,
            }}
            aria-label={
              dueTodayCards.length === 0
                ? 'مرور امروز تمام شده'
                : `${faNum(dueTodayCards.length)} کارت برای مرور امروز`
            }
          >
            <div className="leitner-hero-ring-inner">
              {dueTodayCards.length === 0 ? (
                <CheckCircle2 className="w-5 h-5" />
              ) : (
                <>
                  <span className="text-lg font-black tabular-nums leading-none">{faNum(dueTodayCards.length)}</span>
                  <span className="text-[9.5px] font-bold opacity-80">کارت امروز</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* 5-Stage Leitner Strip */}
        <div className="relative z-[1] grid grid-cols-5 gap-1.5 sm:gap-2 mt-4">
          {[1, 2, 3, 4, 5].map((b, idx) => (
            <button
              key={b}
              type="button"
              onClick={() => setInspectBox(b)}
              className="leitner-stage cursor-pointer"
              title={`مرحله ${faNum(b)} (${faNum(LEITNER_DAYS[idx])} روز)`}
            >
              <span className="leitner-stage-head">
                <span>م{faNum(b)}</span>
                <span className="leitner-stage-days">{faNum(LEITNER_DAYS[idx])} روز</span>
              </span>
              <span className="leitner-stage-count">{faNum(boxCounts[idx])}</span>
              <span className="leitner-stage-label">کارت</span>
            </button>
          ))}
        </div>
        {archivedMistakes.length > 0 && (
          <button
            type="button"
            onClick={() => switchTab('archive')}
            className="leitner-archive-link relative z-[1] mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-extrabold cursor-pointer"
          >
            <Archive className="w-3.5 h-3.5" />
            <span>آرشیو مرورشده‌ها</span>
            <span className="leitner-archive-link-count">{faNum(archivedMistakes.length)}</span>
          </button>
        )}
      </div>

      {/* Segmented Sub-Tabs */}
      <div className="leitner-tabs grid grid-cols-5 gap-1 sm:gap-1.5" role="tablist" aria-label="بخش‌های لایتنر">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => switchTab(t.id)}
              className={`leitner-tab cursor-pointer ${active ? 'is-active' : ''}`}
            >
              <span className="leitner-tab-icon">
                <Icon className="w-[18px] h-[18px]" />
              </span>
              <span className="leitner-tab-label">
                <span>{t.label}</span>
                {t.showCount && <span className="leitner-tab-count">{faNum(t.count)}</span>}
              </span>
            </button>
          );
        })}
      </div>

      {/* TAB: Review Due Cards */}
      {activeTab === 'review' && (
        <div className="space-y-3.5">
          {lastReview&&onUndoReview&&mistakes.some(c=>c.id===lastReview.card.id&&!c.deleted_at&&c.updated_at===lastReview.ts)&&<button type="button" className="min-h-11 text-xs font-bold" disabled={!!exiting} onClick={()=>{
            if(onUndoReview(lastReview.card,lastReview.ts)){setLastReview(null);setReviewed(n=>Math.max(0,n-1));setFeedback(null)}
          }}>لغو آخرین پاسخ · {getSubject(lastReview.card.subject).name}</button>}
          {!!(activeMistakes.length+archivedMistakes.length)&&<details className="study-tools" onToggle={e=>setPracticeOpen(e.currentTarget.open)}><summary><BookOpenCheck aria-hidden/>هفتهٔ پیش رو و تمرین آزاد</summary>
            {practiceOpen&&<Practice active={activeMistakes} archive={archivedMistakes} open={onOpenLightbox}/>}
          </details>}
          {dueTodayCards.length === 0 ? (
            <div className="leitner-done relative overflow-hidden rounded-[26px] border p-5 sm:p-6">
              <div className="leitner-done-glow" aria-hidden="true" />
              <div className="relative z-[1] text-center space-y-4">
                <div className="leitner-trophy-ring mx-auto">
                  {activeMistakes.length === 0 && archivedMistakes.length === 0 ? (
                    <BookOpenCheck className="w-8 h-8" />
                  ) : activeMistakes.length === 0 ? (
                    <Archive className="w-8 h-8" />
                  ) : (
                    <Trophy className="w-8 h-8" />
                  )}
                </div>
                {activeMistakes.length === 0 && archivedMistakes.length === 0 ? (
                  <>
                    <h2 className="text-base sm:text-lg font-black text-[var(--ink-primary)]">
                      دفترچه‌ات هنوز خالی است
                    </h2>
                    <p className="text-xs font-semibold text-[var(--ink-secondary)] leading-6 max-w-sm mx-auto">
                      اولین سؤال یا نکته را ثبت کن؛ لایتنر در روزهای ۱، ۳، ۷، ۱۴ و ۳۰ سر وقت برمی‌گرداندش و بعد از مرور
                      پنجم به آرشیو می‌رود.
                    </p>
                  </>
                ) : activeMistakes.length === 0 ? (
                  <>
                    <h2 className="text-base sm:text-lg font-black text-[var(--ink-primary)]">
                      همهٔ کارت‌هایت به آرشیو رفتند
                    </h2>
                    <p className="text-xs font-semibold text-[var(--ink-secondary)] leading-6">
                      مرور همهٔ کارت‌ها کامل شده؛ می‌توانی هر وقت خواستی در آرشیو ببینی‌شان یا دوباره به مرور برگردانی.
                    </p>
                    <div className="leitner-done-stats flex flex-wrap justify-center gap-2">
                      <span className="leitner-done-stat">
                        <Archive className="w-3.5 h-3.5" />
                        آرشیو: {faNum(archivedMistakes.length)} کارت
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <h2 className="text-base sm:text-lg font-black text-[var(--ink-primary)]">
                      آفرین! مرور امروز تمام شد
                    </h2>
                    <p className="text-xs font-semibold text-[var(--ink-secondary)] leading-6">
                      همه کارت‌های امروز مرور شده‌اند!
                      {reviewed > 0 ? ` امروز ${faNum(reviewed)} کارت مرور کردی.` : ''}
                    </p>
                    <div className="leitner-done-stats flex flex-wrap justify-center gap-2">
                      <span className="leitner-done-stat">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        مرور امروز: {faNum(reviewed)} کارت
                      </span>
                      <span className="leitner-done-stat">
                        <CalendarDays className="w-3.5 h-3.5" />
                        فردا: {faNum(nextDueTomorrow)} کارت
                      </span>
                      {archivedMistakes.length > 0 && (
                        <span className="leitner-done-stat">
                          <Archive className="w-3.5 h-3.5" />
                          آرشیو: {faNum(archivedMistakes.length)} کارت
                        </span>
                      )}
                    </div>
                  </>
                )}
                <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => switchTab('add')}
                    className="leitner-done-cta inline-flex items-center justify-center gap-1.5 min-h-11 px-5 rounded-2xl text-xs font-extrabold cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>ثبت یادداشت یا سؤال</span>
                  </button>
                  {archivedMistakes.length > 0 && (
                    <button
                      type="button"
                      onClick={() => switchTab('archive')}
                      className="leitner-done-secondary inline-flex items-center justify-center gap-1.5 min-h-11 px-5 rounded-2xl text-xs font-extrabold cursor-pointer"
                    >
                      <Archive className="w-4 h-4" />
                      <span>دیدن آرشیو</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="leitner-progress-row space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[11.5px] font-extrabold">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                    کارت {faNum(reviewed + 1)} از {faNum(reviewTotal)}
                  </span>
                  <span className="leitner-remaining-pill">{faNum(dueTodayCards.length)} کارت مونده</span>
                </div>
                <div
                  className="leitner-progress h-2 rounded-full overflow-hidden"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={reviewTotal}
                  aria-valuenow={reviewed}
                  aria-label="پیشرفت مرور امروز"
                >
                  <div
                    className="leitner-progress-fill h-full rounded-full"
                    style={{ width: `${reviewProgress}%` }}
                  />
                </div>
              </div>

              {dueTodayCards.slice(0, 1).map((card) => {
                const subj = getSubject(card.subject);
                const sides = recallSides(card.question, `نکتهٔ ${card.chapter || subj.name} را به یاد بیاور.`);
                const note = !needsAnswer(card.question);
                const isRevealed = note || revealedCardIds.has(card.id);
                const gForgot = gradeCard(card.box, false, today);
                const gHard = gradeCard(card.box, 'hard', today);
                const gGood = reviewCard(card.box, true, today);
                const isExiting = exiting?.id === card.id;
                const exitKind = isExiting
                  ? exiting!.grade === 'hard'
                    ? 'hard'
                    : exiting!.grade
                      ? 'good'
                      : 'forgot'
                  : '';
                return (
                  <div
                    key={card.id}
                    className="leitner-deck"
                    style={{ ['--card-accent' as string]: subj.color } as React.CSSProperties}
                  >
                    <div
                      className={`leitner-flashcard overflow-hidden rounded-[24px] ${
                        isExiting ? `is-exiting grade-${exitKind}` : ''
                      }`}
                    >
                      <div className="leitner-card-top p-3.5 sm:p-4 flex items-center justify-between gap-2.5">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="leitner-subject-tile">
                            <Subject3DIcon subject={subj} size="sm" />
                          </span>
                          <div className="min-w-0">
                            <span className="text-[13.5px] font-black text-[var(--ink-primary)] block truncate">
                              {subj.name} {card.chapter ? `— ${card.chapter}` : ''}
                            </span>
                            <span className="leitner-meta text-[10.5px] font-bold text-[var(--ink-muted)] block truncate">
                              مرحله {faNum(card.box)} از ۵{isRevealed ? ` · ${card.cause}` : ''}
                            </span>
                          </div>
                        </div>
                        <div className="leitner-card-tools flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingCard(card)}
                            className="leitner-icon-btn w-9 h-9 rounded-xl flex items-center justify-center cursor-pointer"
                            title="ویرایش"
                            aria-label="ویرایش کارت"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <AnimatedDeleteButton
                            onDelete={() => onDeleteMistake(card.id)}
                            confirmRequired={true}
                            title="انتقال به بازیافت"
                          />
                        </div>
                      </div>

                      <div className="px-3.5 sm:px-4 pb-3.5 sm:pb-4 space-y-3">
                        <div className="leitner-meta-row flex items-center justify-between gap-2">
                          <span className="leitner-chip leitner-chip-stage">
                            <Layers className="w-3 h-3" />
                            مرحله {faNum(card.box)} از ۵
                          </span>
                          <div
                            className="leitner-stars flex items-center gap-0.5"
                            title={`اهمیت ${faNum(card.importance)} از ۵`}
                            aria-label={`اهمیت ${faNum(card.importance)} از ۵`}
                          >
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

                        <div className="leitner-question-card">
                          <span className="leitner-qlabel">
                            {note ? (
                              <>
                                <NotebookPen className="w-3.5 h-3.5" /> یادداشت
                              </>
                            ) : (
                              <>
                                <HelpCircle className="w-3.5 h-3.5" /> سؤال
                              </>
                            )}
                          </span>
                          <div className="leitner-question whitespace-pre-line [overflow-wrap:anywhere]">
                            <FormattedNote text={note ? card.question : sides.front} />
                          </div>
                        </div>

                        {isRevealed && card.image_data && (
                          <MistakeImageThumbnail imageData={card.image_data} onOpenLightbox={onOpenLightbox} />
                        )}

                        {isRevealed && (
                          <div className="leitner-answer leitner-answer-panel">
                            <div className="leitner-answer-head">
                              <span className="inline-flex items-center gap-1.5">
                                <Lightbulb className="w-3.5 h-3.5" />
                                {note ? 'یادداشت' : 'پاسخ و تحلیل خطا'}
                              </span>
                              <span className="leitner-due-chip">
                                <CalendarDays className="w-3 h-3" />
                                موعد مرور {formatPersianDate(card.next_review, 'short')}
                              </span>
                            </div>
                            <div className="leitner-answer-body">
                              {!note && (
                                <div className="leitner-answer-text">
                                  <FormattedNote text={sides.back} />
                                </div>
                              )}
                              <div className="leitner-detail-list">
                                <div className="leitner-detail-row">
                                  <span className="leitner-detail-icon is-cause">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                  </span>
                                  <p>
                                    <strong>علت اشتباه: </strong>
                                    {card.cause}
                                  </p>
                                </div>
                                {card.source && (
                                  <div className="leitner-detail-row">
                                    <span className="leitner-detail-icon is-source">
                                      <BookOpen className="w-3.5 h-3.5" />
                                    </span>
                                    <p>
                                      <strong>منبع: </strong>
                                      {card.source}
                                    </p>
                                  </div>
                                )}
                                {card.history && card.history.length > 0 && (
                                  <div className="leitner-detail-row">
                                    <span className="leitner-detail-icon is-history">
                                      <History className="w-3.5 h-3.5" />
                                    </span>
                                    <p>
                                      تعداد مرورهای قبلی: {faNum(card.history.length)} · آخرین نتیجه:{' '}
                                      {card.history.at(-1)?.hard
                                        ? 'سخت بود'
                                        : card.history.at(-1)?.right
                                          ? 'بلد بودم'
                                          : 'فراموش کردم'}
                                    </p>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="leitner-card-actions px-3.5 sm:px-4 pb-4">
                        {isRevealed ? (
                          <div className="leitner-rating-grid grid grid-cols-3 gap-2">
                            <button
                              type="button"
                              disabled={!!exiting}
                              onClick={() => requestReview(card, true)}
                              className="leitner-rate-btn is-good cursor-pointer disabled:cursor-wait"
                            >
                              <span className="rate-top">
                                <Check className="w-4 h-4" />
                                <span>بلد بودم</span>
                              </span>
                              <span className="rate-sub">
                                {gGood.archived
                                  ? 'پایان مرور · می‌رود به آرشیو'
                                  : `${intervalLabel(gGood.interval)} · م${faNum(gGood.box)}`}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={!!exiting}
                              onClick={() => requestReview(card, 'hard')}
                              className="leitner-rate-btn is-hard cursor-pointer disabled:cursor-wait"
                            >
                              <span className="rate-top">
                                <Flame className="w-4 h-4" />
                                <span>سخت بود</span>
                              </span>
                              <span className="rate-sub">
                                {intervalLabel(gHard.interval)} · م{faNum(gHard.box)}
                              </span>
                            </button>
                            <button
                              type="button"
                              disabled={!!exiting}
                              onClick={() => requestReview(card, false)}
                              className="leitner-rate-btn is-forgot cursor-pointer disabled:cursor-wait"
                            >
                              <span className="rate-top">
                                <RotateCcw className="w-4 h-4" />
                                <span>فراموش کردم</span>
                              </span>
                              <span className="rate-sub">
                                {intervalLabel(gForgot.interval)} · م{faNum(gForgot.box)}
                              </span>
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2">
                            <p className="leitner-reveal-hint text-center text-[11px] font-semibold text-[var(--ink-muted)]">
                              جواب را در ذهن بگو، بعد پاسخ را ببین.
                            </p>
                            <button
                              type="button"
                              onClick={() => handleRevealCard(card.id)}
                              className="leitner-reveal-btn w-full flex items-center justify-center gap-2 cursor-pointer"
                            >
                              <Eye className="w-4 h-4" />
                              <span>نمایش پاسخ</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Search & manage all cards */}
          <details className="yar-details leitner-library rounded-[22px] border p-3.5 space-y-3">
            <summary className="text-xs font-extrabold py-0.5">
              <span className="yar-summary-main">
                <span className="leitner-library-badge">
                  <Search className="w-3.5 h-3.5" />
                </span>
                <span className="truncate">جست‌وجو و مدیریت همهٔ کارت‌ها</span>
              </span>
              <span className="leitner-library-count">{faNum(activeMistakes.length)} کارت</span>
              <span className="yar-summary-icon" aria-hidden="true">
                <ChevronDown />
              </span>
            </summary>
            <div className="space-y-2.5 pt-1">
              <p className="text-[11px] leading-6 text-[var(--ink-muted)] font-medium">
                ستاره‌ها اهمیت کارت را نشان می‌دهند. مرحلهٔ بالاتر یعنی فاصلهٔ بیشتر تا مرور بعدی. کارت سخت فردا در
                همین مرحله مرور می‌شود.
              </p>
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none" />
                <input
                  type="search"
                  aria-label="جست‌وجوی متن کارت"
                  placeholder="جست‌وجوی متن کارت"
                  className="leitner-search w-full min-h-11 rounded-xl pr-9 pl-3 text-sm font-semibold"
                  value={filters.query}
                  onChange={(e) => setFilters({ ...filters, query: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(['subject', 'chapter', 'box'] as const).map((key, i) => (
                  <select
                    key={key}
                    aria-label={['درس', 'فصل', 'مرحله'][i]}
                    className="yar-select yar-select-compact leitner-select min-w-0 h-11 rounded-xl font-bold"
                    value={filters[key]}
                    onChange={(e) => setFilters({ ...filters, [key]: e.target.value })}
                  >
                    <option value="">{['درس', 'فصل', 'مرحله'][i]}</option>
                    {[...new Set(activeMistakes.map((c) => String(c[key] || '')))]
                      .filter(Boolean)
                      .sort()
                      .map((v) => (
                        <option key={v} value={v}>
                          {key === 'subject' ? getSubject(v).name : faNum(v)}
                        </option>
                      ))}
                  </select>
                ))}
              </div>
              {!matches.length && (
                <p role="status" className="leitner-empty-search text-center text-[11px] font-bold py-4 rounded-xl">
                  کارتی پیدا نشد.
                </p>
              )}
              <div className="leitner-library-list space-y-2">
                {matches
                  .sort((a, b) => `${a.subject}${a.chapter}`.localeCompare(`${b.subject}${b.chapter}`, 'fa'))
                  .map((c, i, list) => {
                    const subj = getSubject(c.subject);
                    const showHeader =
                      !i || list[i - 1].chapter !== c.chapter || list[i - 1].subject !== c.subject;
                    return (
                      <div key={c.id} className="space-y-1">
                        {showHeader && (
                          <div className="leitner-group-head">
                            <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: subj.color }} />
                            <strong>
                              {subj.name} · {c.chapter || 'بدون فصل'}
                            </strong>
                          </div>
                        )}
                        <button
                          type="button"
                          className="leitner-library-row w-full flex items-center justify-between gap-2 min-h-11 px-3 py-2 rounded-xl text-right cursor-pointer"
                          onClick={() => setEditingCard(c)}
                        >
                          <span className="truncate text-[12px] font-semibold text-[var(--ink-primary)]">
                            {recallSides(c.question, c.question).front}
                          </span>
                          <span className="leitner-edit-chip shrink-0 inline-flex items-center gap-1">
                            <Edit3 className="w-3 h-3" />
                            ویرایش
                          </span>
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </details>
        </div>
      )}

      {/* TAB: Add New Mistake */}
      {activeTab === 'add' && (
        <div className="leitner-form-card max-w-2xl mx-auto overflow-hidden rounded-[26px] border bg-[var(--bg-surface)]">
          <div className="leitner-form-head p-4 sm:p-5 flex items-center gap-3">
            <span className="leitner-form-icon">
              <SquarePen className="w-5 h-5" />
            </span>
            <div>
              <h2 className="text-base font-black text-[var(--ink-primary)]">ثبت کارت جدید</h2>
              <p className="text-[11px] font-semibold text-[var(--ink-secondary)] leading-5 mt-0.5">
                سؤال یا نکتهٔ درسی‌ات را ثبت کن؛ لایتنر سر وقت برمی‌گرداندش.
              </p>
            </div>
          </div>
          <form onSubmit={handleSubmit} className="leitner-form-body p-4 sm:p-5 pt-1 space-y-3.5 text-xs">
            <div className="leitner-field-group space-y-3">
              <div className="leitner-seg p-1 rounded-2xl grid grid-cols-3 gap-1">
                {(['دهم', 'یازدهم', 'دوازدهم'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => {
                      setGrade(g);
                      setChapter('');
                    }}
                    className={`leitner-seg-btn cursor-pointer ${grade === g ? 'is-active' : ''}`}
                  >
                    پایه {g}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1.5">
                  <span className="leitner-label">درس</span>
                  <select
                    value={subject}
                    onChange={(e) => {
                      setSubject(e.target.value);
                      setChapter('');
                    }}
                    className="yar-select leitner-select w-full h-11 rounded-xl font-bold"
                  >
                    <optgroup label="دروس اختصاصی">
                      {KONKOOR_SUBJECTS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="دروس عمومی">
                      {FINAL_SUBJECTS.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="leitner-label">فصل</span>
                  <select
                    value={chapter}
                    onChange={(e) => setChapter(e.target.value)}
                    className="yar-select leitner-select w-full h-11 rounded-xl font-bold"
                  >
                    <option value="">— فصل ({grade}) —</option>
                    {filteredChapters.map((ch, idx) => {
                      const label = ch.replace(`${grade}:`, '').trim();
                      return (
                        <option key={idx} value={label}>
                          {label}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </div>
            </div>

            <div className="leitner-field-group grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1.5">
                <span className="leitner-label">علت اشتباه</span>
                <select
                  value={cause}
                  onChange={(e) => setCause(e.target.value)}
                  className="yar-select leitner-select w-full h-11 rounded-xl font-bold"
                >
                  {MISTAKE_CAUSES.map((c, idx) => (
                    <option key={idx} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="leitner-label">اهمیت</span>
                  <span className="text-[11px] font-extrabold text-amber-600 dark:text-amber-400">
                    {faNum(importance)} از ۵
                  </span>
                </div>
                <div
                  className="leitner-star-picker flex items-center justify-between gap-1 h-11 px-2 rounded-xl"
                  role="group"
                  aria-label="اهمیت کارت"
                >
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

            <div className="leitner-field-group space-y-2.5">
              <p className="text-[12px] leading-7 font-medium text-[var(--ink-secondary)]">
                یادداشت را مستقیم می‌خوانی. برای مرور پرسشی، پاسخ را جدا بنویس یا از {'{{جای خالی}}'} استفاده کن.
              </p>
              <div className="relative">
                <NoteEditor
                  value={question}
                  onChange={(value) => {
                    setQuestion(value);
                    setNoteWarnings([]);
                    setApprovedNote('');
                  }}
                />
                <div className="absolute bottom-2 left-2">
                  <VoiceMicButton
                    onTranscript={(text) =>
                      setQuestion((prev) => `${prev}${prev && !prev.endsWith(' ') ? ' ' : ''}${text}`)
                    }
                    title="گفتن صورت سوال با صدا"
                  />
                </div>
              </div>
              <label className="block font-extrabold pt-1">
                پاسخ جداگانه (اختیاری)
                <textarea
                  placeholder="پاسخ اختیاری"
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  className="w-full mt-2 min-h-20 rounded-xl yar-surface p-3 text-sm leading-7 font-medium"
                />
              </label>
            </div>

            {noteWarnings.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3.5 space-y-3 text-xs leading-6"
              >
                <p className="font-extrabold">پیش از ثبت، این نکته‌ها را مقایسه کن</p>
                {noteWarnings.map(({ card, possibleConflict }) => (
                  <div key={card.id}>
                    <strong>
                      {possibleConflict ? 'احتمال اختلاف در نفی یا تأیید جمله' : 'نکتهٔ مشابه یا تکراری'}
                    </strong>
                    <p>
                      <FormattedNote text={card.question} />
                    </p>
                  </div>
                ))}
                <p>این بررسی محلی است و صحت علمی یا تناقض معنایی را قطعی تشخیص نمی‌دهد.</p>
                <button
                  type="button"
                  onClick={() => {
                    setApprovedNote(`${subject}:${question.trim()}`);
                    setNoteWarnings([]);
                  }}
                  className="yar-surface rounded-xl px-3 py-3 font-bold cursor-pointer"
                >
                  مقایسه کردم؛ اجازهٔ ثبت جداگانه
                </button>
              </div>
            )}

            <div className="leitner-field-group space-y-2.5">
              <div className="flex flex-wrap items-center gap-2.5">
                <label
                  className={`leitner-upload inline-flex items-center gap-2 text-[11px] font-extrabold text-[var(--accent-ink)] ${
                    isImageProcessing ? 'opacity-60 cursor-wait' : 'cursor-pointer'
                  }`}
                >
                  <span className="leitner-upload-icon">
                    {isImageProcessing ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ImageIcon className="w-4 h-4" />
                    )}
                  </span>
                  <span>{isImageProcessing ? 'در حال فشرده‌سازی…' : 'پیوست عکس سوال'}</span>
                  <span className="leitner-upload-hint">JPG یا PNG · فشرده‌سازی خودکار</span>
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
                    <img
                      src={imageBase64}
                      alt="پیش‌نمایش پیوست"
                      className="w-14 h-14 rounded-xl object-cover border border-[var(--border-hairline)] shadow-xs"
                    />
                    <button
                      type="button"
                      onClick={handleOcrExtract}
                      disabled={isOcrLoading}
                      className="h-9 px-3 rounded-xl neu-btn-primary text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{isOcrLoading ? 'استخراج…' : 'OCR با AI'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageBase64(null)}
                      className="h-9 px-2 text-rose-600 dark:text-rose-400 text-[11px] font-extrabold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      حذف
                    </button>
                  </div>
                )}
              </div>
              {ocrError && <p className="text-rose-600 dark:text-rose-400 text-xs font-bold">{ocrError}</p>}
              <label className="block space-y-1.5">
                <span className="leitner-label">منبع</span>
                <input
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="منبع (اختیاری)"
                  className="w-full h-11 px-3 rounded-xl yar-input font-semibold"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={isImageProcessing}
              className="leitner-submit w-full min-h-12 rounded-2xl font-extrabold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isImageProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{isImageProcessing ? 'در حال آماده‌سازی تصویر…' : 'ثبت در خانه اول لایتنر'}</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB: Chapter Checklist */}
      {activeTab === 'checklist' && (
        <div className="leitner-checklist-card rounded-[26px] border bg-[var(--bg-surface)] overflow-hidden">
          <div className="p-4 sm:p-5 space-y-3.5">
            <div className="leitner-field-group space-y-3.5 p-3.5 rounded-2xl">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="block space-y-1.5">
                  <span className="leitner-label">درس</span>
                  <div className="flex items-center gap-2">
                    <span
                      className="leitner-subject-mini"
                      style={{
                        backgroundColor: `color-mix(in srgb, ${checklistSubj.color} 14%, var(--bg-surface))`,
                        color: checklistSubj.color,
                      }}
                    >
                      <Subject3DIcon subject={checklistSubj} size="xs" />
                    </span>
                    <select
                      value={checklistSubject}
                      onChange={(e) => setChecklistSubject(e.target.value)}
                      className="yar-select leitner-select flex-1 min-w-0 h-11 rounded-xl font-bold"
                    >
                      <optgroup label="دروس اختصاصی">
                        {KONKOOR_SUBJECTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="دروس عمومی">
                        {FINAL_SUBJECTS.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </optgroup>
                    </select>
                  </div>
                </label>
                <div className="space-y-1.5">
                  <span className="leitner-label">پایه</span>
                  <div className="leitner-seg p-1 rounded-2xl grid grid-cols-3 gap-1">
                    {(['دهم', 'یازدهم', 'دوازدهم'] as const).map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => setChecklistGrade(g)}
                        className={`leitner-seg-btn cursor-pointer ${checklistGrade === g ? 'is-active' : ''}`}
                      >
                        {g}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="leitner-coverage space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold">
                  <span className="inline-flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[var(--accent-ink)]" />
                    پیشرفت فصول
                  </span>
                  <span>
                    {faNum(checklistDoneChapters)} از {faNum(currentChecklistChapters.length)} فصل کامل ·{' '}
                    {faNum(checklistPercent)}٪
                  </span>
                </div>
                <div className="leitner-progress h-2 rounded-full overflow-hidden">
                  <div
                    className="leitner-progress-fill h-full rounded-full"
                    style={{ width: `${checklistPercent}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {currentChecklistChapters.map((chName, idx) => {
                const keys = REVIEW_STAGES.map(
                  (st) => `${checklistSubject}|${checklistGrade}|${idx}|${st.id}`
                );
                const chapterDone = keys.every((k) => checklist[k]);
                return (
                  <div
                    key={idx}
                    className={`leitner-chapter-row p-3 rounded-2xl border ${chapterDone ? 'is-done' : ''}`}
                  >
                    <div className="flex items-center gap-2 mb-2.5">
                      <span className="leitner-chapter-num">
                        {chapterDone ? <Check className="w-3.5 h-3.5" /> : faNum(idx + 1)}
                      </span>
                      <span className="font-extrabold text-[12.5px] text-[var(--ink-primary)] flex-1 min-w-0 leading-6">
                        {faNum(idx + 1)}. {chName}
                      </span>
                      {chapterDone && (
                        <span className="leitner-done-chip">
                          <CheckCircle2 className="w-3 h-3" />
                          کامل
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {REVIEW_STAGES.map((st, stIdx) => {
                        const key = keys[stIdx];
                        const isChecked = !!checklist[key];
                        return (
                          <button
                            key={st.id}
                            type="button"
                            aria-pressed={isChecked}
                            onClick={() => onToggleChecklistItem(key)}
                            className={`leitner-stage-check cursor-pointer ${isChecked ? 'is-checked' : ''}`}
                          >
                            <span className="leitner-stage-check-dot">
                              {isChecked ? <Check className="w-3 h-3" /> : null}
                            </span>
                            <span>{st.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* TAB: Archived (completed 5th review) */}
      {activeTab === 'archive' && (
        <div className="leitner-archive-card rounded-[26px] border bg-[var(--bg-surface)] p-4 sm:p-5">
          {archivedMistakes.length === 0 ? (
            <div className="leitner-archive-empty text-center py-8 px-4 space-y-2.5">
              <span className="leitner-archive-icon mx-auto">
                <Archive className="w-6 h-6" />
              </span>
              <p className="text-sm font-extrabold text-[var(--ink-primary)]">آرشیو خالی است.</p>
              <p className="text-[11px] font-medium text-[var(--ink-muted)] leading-6 max-w-xs mx-auto">
                هر کارتی که مرور پنجمش را با «بلد بودم» تمام کند، اینجا می‌ماند تا هر وقت خواستی دوباره ببینیش یا به
                مرور برگردانی.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="leitner-archive-badge shrink-0">
                    <Archive className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-sm font-black text-[var(--ink-primary)]">آرشیو لایتنر</h2>
                    <p className="text-[10.5px] font-semibold text-[var(--ink-muted)]">
                      کارت‌هایی که مرور ۵ مرحله‌ای‌شان کامل شده
                    </p>
                  </div>
                </div>
                <span className="leitner-archive-total">{faNum(archivedMistakes.length)} کارت آرشیوی</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)] pointer-events-none" />
                  <input
                    type="search"
                    aria-label="جست‌وجو در آرشیو"
                    placeholder="جست‌وجو در آرشیو"
                    className="leitner-search w-full min-h-11 rounded-xl pr-9 pl-3 text-sm font-semibold"
                    value={archiveFilters.query}
                    onChange={(e) => setArchiveFilters({ ...archiveFilters, query: e.target.value })}
                  />
                </div>
                <select
                  aria-label="درس در آرشیو"
                  className="yar-select yar-select-compact leitner-select min-w-0 sm:min-w-36 h-11 rounded-xl font-bold"
                  value={archiveFilters.subject}
                  onChange={(e) => setArchiveFilters({ ...archiveFilters, subject: e.target.value })}
                >
                  <option value="">همهٔ دروس</option>
                  {[...new Set(archivedMistakes.map((c) => c.subject))]
                    .sort()
                    .map((v) => (
                      <option key={v} value={v}>
                        {getSubject(v).name}
                      </option>
                    ))}
                </select>
              </div>

              {!archiveMatches.length && (
                <p role="status" className="leitner-empty-search text-center text-[11px] font-bold py-4 rounded-xl">
                  کارتی در آرشیو پیدا نشد.
                </p>
              )}

              <div className="space-y-2.5">
                {archiveMatches.map((card) => {
                  const subj = getSubject(card.subject);
                  const sides = recallSides(card.question, card.question);
                  const note = !needsAnswer(card.question);
                  const archivedAt = archiveTimestamp(card);
                  return (
                    <article key={card.id} className="leitner-archive-row rounded-2xl border p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="leitner-subject-mini"
                            style={{
                              backgroundColor: `color-mix(in srgb, ${subj.color} 14%, var(--bg-surface))`,
                              color: subj.color,
                            }}
                          >
                            <Subject3DIcon subject={subj} size="xs" />
                          </span>
                          <div className="min-w-0">
                            <span className="text-xs font-extrabold block truncate">
                              {subj.name}
                              {card.chapter ? ` · ${card.chapter}` : ''}
                            </span>
                            <span className="text-[10px] font-semibold text-[var(--ink-muted)] block">
                              پایان مرور ۵ مرحله‌ای
                              {archivedAt
                                ? ` · ${formatPersianDate(studyDayKey(new Date(archivedAt)), 'short')}`
                                : ''}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {onRestoreArchivedMistake && (
                            <button
                              type="button"
                              onClick={() => onRestoreArchivedMistake(card.id)}
                              className="leitner-restore-btn inline-flex items-center gap-1 h-9 px-3 rounded-xl text-[11px] font-extrabold cursor-pointer"
                              title="برگرداندن کارت به مرحله ۱ و مرور امروز"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              بازگرداندن به مرور
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setEditingCard(card)}
                            className="leitner-archive-edit inline-flex items-center gap-1 h-9 px-3 rounded-xl text-[11px] font-extrabold cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            ویرایش
                          </button>
                          <AnimatedDeleteButton
                            onDelete={() => onDeleteMistake(card.id)}
                            confirmRequired={true}
                            title="انتقال به بازیافت"
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        {note ? (
                          <div className="leitner-archive-text">
                            <FormattedNote text={card.question} />
                          </div>
                        ) : (
                          <>
                            <div className="leitner-archive-text">
                              <FormattedNote text={sides.front} />
                            </div>
                            {sides.back && (
                              <div className="leitner-archive-answer">
                                <span className="leitner-archive-answer-label">
                                  <Lightbulb className="w-3.5 h-3.5" />
                                  پاسخ
                                </span>
                                <div className="leitner-archive-text">
                                  <FormattedNote text={sides.back} />
                                </div>
                              </div>
                            )}
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="leitner-chip leitner-chip-stage">
                          <AlertTriangle className="w-3 h-3" />
                          {card.cause}
                        </span>
                        {card.source && (
                          <span className="leitner-chip">
                            <BookOpen className="w-3 h-3" />
                            {card.source}
                          </span>
                        )}
                        {card.importance >= 4 && (
                          <span className="leitner-chip">
                            <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                            مهم
                          </span>
                        )}
                      </div>

                      {card.image_data && (
                        <MistakeImageThumbnail imageData={card.image_data} onOpenLightbox={onOpenLightbox} />
                      )}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: Recycle Bin */}
      {activeTab === 'trash' && (
        <div className="leitner-trash-card rounded-[26px] border bg-[var(--bg-surface)] p-4 sm:p-5">
          {deletedMistakes.length === 0 ? (
            <div className="leitner-trash-empty text-center py-8 px-4 space-y-2.5">
              <span className="leitner-trash-icon mx-auto">
                <Trash2 className="w-6 h-6" />
              </span>
              <p className="text-sm font-extrabold text-[var(--ink-primary)]">سطل بازیافت خالی است.</p>
              <p className="text-[11px] font-medium text-[var(--ink-muted)] leading-6 max-w-xs mx-auto">
                کارت‌هایی که حذف می‌کنی موقتاً اینجا می‌مانند و هر وقت خواستی می‌توانی برگردانی.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {deletedMistakes.map((card) => {
                const subj = getSubject(card.subject);
                return (
                  <div key={card.id} className="leitner-trash-row rounded-2xl border p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="leitner-subject-mini"
                          style={{
                            backgroundColor: `color-mix(in srgb, ${subj.color} 14%, var(--bg-surface))`,
                            color: subj.color,
                          }}
                        >
                          <Subject3DIcon subject={subj} size="xs" />
                        </span>
                        <span className="text-xs font-extrabold">
                          {subj.name}{' '}
                          <span className="text-[var(--ink-muted)] font-bold">
                            · {isArchivedBox(card.box) ? 'آرشیو' : `مرحله ${faNum(card.box)}`}
                          </span>
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onRestoreMistake?.(card.id)}
                          className="leitner-restore-btn inline-flex items-center gap-1 h-9 px-3 rounded-xl text-[11px] font-extrabold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          بازیابی
                        </button>
                        <button
                          type="button"
                          onClick={() => setPermanentDeleteCardId(card.id)}
                          className="leitner-delete-forever-btn inline-flex items-center gap-1 h-9 px-3 rounded-xl text-[11px] font-extrabold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          حذف دائم
                        </button>
                      </div>
                    </div>
                    <p className="text-xs font-medium text-[var(--ink-secondary)] line-clamp-2 leading-6">
                      <FormattedNote text={card.question} />
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {feedback && (
        <div role="status" className={`leitner-feedback is-${feedback.grade}`}>
          {feedback.grade === 'good' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : feedback.grade === 'hard' ? (
            <Flame className="w-4 h-4 shrink-0" />
          ) : (
            <RotateCcw className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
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
          onSave={onUpdateMistake}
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
