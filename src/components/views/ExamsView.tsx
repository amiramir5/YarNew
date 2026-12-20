import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { examTicks } from '../../lib/examDisplay';
import {
  FileCheck2,
  Sparkles,
  Plus,
  FileText,
  Upload,
  BookOpen,
} from 'lucide-react';
import { Exam, QuizQuestion, MistakeCard } from '../../types';
import {ExamRecall} from '../common/ExamRecall';
import {weightedScore} from '../../lib/studyReport';
import {JalaliDatePickerModal} from '../common/JalaliDatePickerModal';
import { SUBJECT_CHAPTERS, getSubject, KONKOOR_SUBJECTS, FINAL_SUBJECTS } from '../../lib/constants';
import { calcKonkoorPercent, faNum, formatPersianDate, fmtPercent, studyDayKey, toInt } from '../../lib/jalali';
import { uid } from '../../lib/storage';
import { generateQuiz, extractDocumentText } from '../../lib/ai';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { Subject3DIcon } from '../common/Subject3DIcon';
import {ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid} from 'recharts';
import { ChartViewport } from '../motion/MotionPrimitives';

const monthFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: '2-digit' });

interface ExamsViewProps {
  exams: Exam[];
  cards:MistakeCard[];
  saveCards:(cards:MistakeCard[])=>boolean;
  onAddExam: (exam: Exam) => boolean;
  onDeleteExam: (id: string) => void;
  onLaunchQuizModal: (questions: QuizQuestion[], subject: string, topic: string) => void;
}

export const ExamsView: React.FC<ExamsViewProps> = ({
  exams,
  cards,saveCards,
  onAddExam,
  onDeleteExam,
  onLaunchQuizModal,
}) => {
  const [activeTab, setActiveTab] = useState<'list' | 'add' | 'ai'>('list');
  const [chartSubject,setChartSubject]=useState('all');

  const [subject, setSubject] = useState('bio');
  const [correct, setCorrect] = useState('20');
  const [wrong, setWrong] = useState('5');
  const [blank, setBlank] = useState('5');
  const [duration, setDuration] = useState('30');
  const [note, setNote] = useState('');
  const [editing,setEditing]=useState<Exam>();
  const [date,setDate]=useState('');
  const [picker,setPicker]=useState(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [weights,setWeights]=useState<Record<string,string>>({});
  const score=weightedScore(exams.filter(e=>!e.deleted_at && selected.includes(e.id)),weights);

  const [aiSourceMode, setAiSourceMode] = useState<'textbook' | 'custom_source'>('textbook');
  const [aiSubject, setAiSubject] = useState('bio');
  const [aiChapter, setAiChapter] = useState('');
  const [aiLevel, setAiLevel] = useState('متوسط');
  const [aiCount, setAiCount] = useState(5);
  const [aiTopic, setAiTopic] = useState('');
  const [sourceText, setSourceText] = useState('');
  const [sourceFileName, setSourceFileName] = useState('');
  const [isExtractingPdf, setIsExtractingPdf] = useState(false);
  const [isAiLoading, setIsAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');

  const previewCorrect = toInt(correct, 0);
  const previewWrong = toInt(wrong, 0);
  const previewBlank = toInt(blank, 0);
  const previewTotal = previewCorrect + previewWrong + previewBlank;
  const previewPercent = calcKonkoorPercent(previewCorrect, previewWrong, previewBlank);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (previewTotal === 0) return;

    if(!onAddExam({
      ...editing,
      id: editing?.id || uid(),
      created_at: editing?.created_at || Date.now(),
      updated_at: Date.now(),
      deleted_at: null,
      device_id: 'client',
      subject,
      // Record the actual submission day, not the day this view was mounted.
      day: date || studyDayKey(),
      correct: previewCorrect,
      wrong: previewWrong,
      blank: previewBlank,
      duration: toInt(duration, 0),
      percent: previewPercent,
      note: note.trim(),
    })) return;
    setEditing(undefined); setDate('');
    setNote('');
    setActiveTab('list');
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSourceFileName(file.name);
    setAiError('');

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      setIsExtractingPdf(true);
      const reader = new FileReader();
      reader.onload = async (event) => {
        try {
          const text = await extractDocumentText((event.target?.result as string) || '', 'application/pdf');
          setSourceText(text);
        } catch (err: any) {
          setAiError(err.message || 'خطا در استخراج متن از PDF.');
        } finally {
          setIsExtractingPdf(false);
        }
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = (event) => setSourceText((event.target?.result as string) || '');
      reader.readAsText(file);
    }
  };

  const handleAiBuildExam = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAiLoading(true);
    setAiError('');
    try {
      const topicToBuild = aiTopic.trim() || aiChapter || getSubject(aiSubject).name;
      const questions = await generateQuiz(
        getSubject(aiSubject).name,
        aiChapter,
        topicToBuild,
        aiLevel,
        aiCount,
        aiSourceMode === 'custom_source' ? sourceText : undefined
      );
      if (!questions || questions.length === 0) {
        throw new Error('سوالی توسط هوش مصنوعی تولید نشد.');
      }
      onLaunchQuizModal(questions, aiSubject, topicToBuild);
    } catch (err: any) {
      setAiError(err.message || 'خطا در ارتباط با هوش مصنوعی');
    } finally {
      setIsAiLoading(false);
    }
  };

  const sortedExams = React.useMemo(() => [...exams]
    .filter((e) => !e.deleted_at)
    .sort((a, b) => b.created_at - a.created_at), [exams]);
  const monthly = React.useMemo(() => {
  const monthMap=new Map<string, number[]>();
  for(const exam of sortedExams) {
    if(chartSubject!=='all' && exam.subject!==chartSubject || !Number.isFinite(exam.percent))continue;
    const examDate=new Date(`${exam.day}T12:00:00`);
    if (!Number.isFinite(examDate.getTime())) continue;
    const parts = monthFormatter.formatToParts(examDate);
    const key = `${parts.find(p=>p.type==='year')?.value}/${parts.find(p=>p.type==='month')?.value}`;
    if (!monthMap.has(key)) monthMap.set(key, []);
    monthMap.get(key)!.push(exam.percent);
  }
  return [...monthMap].sort(([a],[b])=>a.localeCompare(b)).map(([month,values])=>({month,average:values.reduce((s,v)=>s+v,0)/values.length,min:Math.min(...values),max:Math.max(...values),count:values.length}));
  }, [sortedExams, chartSubject]);
  const ticks = examTicks(monthly);
  const range = monthly.some(m => m.min !== m.max);

  return (
    <div className="space-y-3 sm:space-y-4 animate-in fade-in duration-150">
      <div className="analysis-header flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <h1 className="text-base sm:text-xl font-black text-[var(--ink-primary)]">
            آزمون‌ها و نتایج
          </h1>
          <p className="text-[11px] text-[var(--ink-muted)]">
            ثبت کارنامه با نمره منفی و آزمون‌ساز هوشمند
          </p>
        </div>

        {/* Compact Segmented Tabs */}
        <div className="p-1 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)] grid grid-cols-3 gap-1 text-[11px] font-bold">
          {[
            { id: 'list' as const, label: `سوابق (${faNum(sortedExams.length)})` },
            { id: 'add' as const, label: 'ثبت کارنامه' },
            { id: 'ai' as const, label: 'آزمون‌ساز AI' },
          ].map((t) => (
            <button
              key={t.id}
              aria-pressed={activeTab === t.id}
              type="button"
              onClick={() => {if(t.id==='add' && editing){setEditing(undefined);setDate('');setNote('')} setActiveTab(t.id)}}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer truncate ${
                activeTab === t.id
                  ? 'bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-xs'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB: Historical Exams */}
      {activeTab === 'list' && (
        <div className="space-y-3">
          <section aria-label="روند ماهانهٔ آزمون‌ها" className="editorial-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap justify-between gap-3 items-center"><h2 className="text-sm font-bold">روند درصد آزمون‌ها</h2><select aria-label="درس نمودار آزمون" value={chartSubject} onChange={e=>setChartSubject(e.target.value)} className="yar-surface p-2 rounded-lg text-xs"><option value="all">همهٔ دروس</option>{[...KONKOOR_SUBJECTS,...FINAL_SUBJECTS].map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
            {monthly.length ? <>
              <ChartViewport className={monthly.length === 1 ? 'h-44' : 'h-52'}>
                {visible => visible && <div dir="ltr" className="h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart key={chartSubject} data={monthly} margin={{ right: 12, top: 12 }} aria-label="درصد آزمون‌ها به تفکیک ماه">
                      <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false}/>
                      <XAxis dataKey="month" padding={monthly.length>1?{left:24,right:24}:undefined} tickLine={false} tickFormatter={faNum} minTickGap={12} tick={{fontSize:12,fill:'var(--ink-secondary)'}}/>
                      <YAxis width={42} axisLine={false} tickLine={false} domain={[ticks[0],ticks[ticks.length-1]]} ticks={ticks} tickFormatter={v=>`${faNum(v)}٪`} tick={{fontSize:12,fill:'var(--ink-secondary)'}}/>
                      <Tooltip position={{y:4}} cursor={{stroke:'var(--border-strong)'}} isAnimationActive={false} labelFormatter={v=>faNum(String(v))}
                        contentStyle={{background:'var(--bg-surface)',border:'1px solid var(--border-strong)',borderRadius:12,fontSize:12}}
                        formatter={value=>fmtPercent(Number(value))}/>
                      {range && <Line isAnimationActive={false} dot={{r:2}} activeDot={false} dataKey="min" stroke="var(--ink-muted)" strokeDasharray="3 4" name="کمترین"/>}
                      {range && <Line isAnimationActive={false} dot={{r:2}} activeDot={false} dataKey="max" stroke="var(--success)" strokeDasharray="7 3" name="بیشترین"/>}
                      <Line isAnimationActive={false} dataKey="average" dot={{r:monthly.length>12?2:4,fill:'var(--bg-surface)',strokeWidth:2}} activeDot={{r:5,stroke:'var(--bg-surface)',fill:'var(--accent)'}} stroke="var(--accent)" strokeWidth={2.5} name="میانگین"/>
                    </LineChart>
                  </ResponsiveContainer>
                </div>}
              </ChartViewport>
              <div className="flex flex-wrap justify-center gap-4 text-xs font-bold">
                <span className="text-[var(--accent-ink)]">━ میانگین ماهانه {monthly.length===1 && fmtPercent(monthly[0].average)}</span>
                {range && <><span className="text-[var(--ink-muted)]">┄ کمترین</span>
                <span className="text-[var(--success)]">╌ بیشترین</span></>}
              </div>
              <details className="yar-details border-t border-[var(--border-hairline)] text-xs">
                <summary className="pt-3 min-h-11 font-bold">
                  <span className="yar-summary-main"><span>جزئیات ماه‌ها ({faNum(monthly.length)})</span></span>
                  <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
                </summary>
                <p className="text-[var(--ink-secondary)]">فقط ماه‌های دارای آزمون</p>
                {monthly.map(m=><div key={m.month} className="flex justify-between py-2 tabular-nums">
                  <bdi dir="ltr">{faNum(m.month)}</bdi><span>{fmtPercent(m.average)}</span><span>{faNum(m.count)} آزمون</span>
                </div>)}
              </details>
            </> : <p className="text-sm text-[var(--ink-secondary)]">برای این فیلتر هنوز آزمونی ثبت نشده است.</p>}
          </section>
          <h2 className="pt-2 font-extrabold">کارنامه‌ها</h2>
          {sortedExams.length === 0 ? (
            <div className="text-center py-8 text-xs text-[#767C86] editorial-card-subtle space-y-2.5">
              <p>هنوز آزمونی ثبت نشده است.</p>
              <div className="flex items-center justify-center gap-2">
                <button type="button" onClick={() => setActiveTab('add')} className="h-9 px-3.5 rounded-xl neu-btn-primary text-xs font-bold cursor-pointer">
                  ثبت کارنامه
                </button>
                <button type="button" onClick={() => setActiveTab('ai')} className="h-9 px-3.5 rounded-xl neu-btn-secondary text-xs font-bold cursor-pointer">
                  آزمون‌ساز AI
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <p className="md:col-span-2 text-xs text-[var(--ink-secondary)] leading-6">کارنامهٔ چنددرسی · {score===null?'نتایج را انتخاب و ضریب هر درس را وارد کن.':`امتیاز وزنی ${fmtPercent(score)}`}</p>
              {sortedExams.map((exam) => {
                const subj = getSubject(exam.subject);
                const isPassing = exam.percent >= 50;
                return (
                  <div key={exam.id} className="p-3 rounded-xl yar-surface flex flex-col gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs"><label className="py-2"><input type="checkbox" checked={selected.includes(exam.id)} onChange={e=>setSelected(e.target.checked?[...selected,exam.id]:selected.filter(id=>id!==exam.id))}/> مقایسه · {faNum(exam.correct+exam.wrong+exam.blank)} سؤال</label>
                    {selected.includes(exam.id)&&<input type="number" min="0" step="any" placeholder="ضریب" aria-label="ضریب درس" className="w-16 yar-surface p-2" value={weights[exam.subject]||''} onChange={e=>setWeights({...weights,[exam.subject]:e.target.value})}/>}
                    <button className="p-2" onClick={()=>{setEditing(exam);setSubject(exam.subject);setCorrect(String(exam.correct));setWrong(String(exam.wrong));setBlank(String(exam.blank));setDate(exam.day);setDuration(String(exam.duration||0));setNote(exam.note||'');setActiveTab('add')}}>ویرایش</button></div>
                    <ExamRecall exam={exam} cards={cards} save={saveCards}/>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Subject3DIcon subject={subj} size="xs" />
                        <div className="min-w-0">
                          <span className="font-bold text-xs text-[var(--ink-primary)] block truncate">
                            {subj.name}
                          </span>
                          <span className="text-[10.5px] text-[#767C86] block">
                            {formatPersianDate(exam.day, 'short')}
                            {exam.duration ? ` · ${faNum(exam.duration)}د` : ''}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-sm font-black font-mono tabular-nums ${
                            isPassing ? 'text-[#0F9D68] dark:text-[#22C58B]' : 'text-amber-600 dark:text-amber-400'
                          }`}
                        >
                          {fmtPercent(exam.percent)}
                        </span>
                        <AnimatedDeleteButton onDelete={() => onDeleteExam(exam.id)} confirmRequired={true} title="حذف آزمون" />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[10.5px] font-bold pt-1.5 border-t border-[var(--border-hairline)] tabular-nums">
                      <span className="text-[var(--accent-ink)]">درست: {faNum(exam.correct)}</span>
                      <span className="text-rose-600 dark:text-rose-400">غلط: {faNum(exam.wrong)}</span>
                      <span className="text-[#767C86]">نزده: {faNum(exam.blank)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB: Manual Exam Form */}
      {activeTab === 'add' && (
        <div className="editorial-card p-4 sm:p-5 max-w-xl space-y-3.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
            <FileCheck2 className="w-4 h-4 text-[var(--accent-ink)]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
              ثبت کارنامه آزمون
            </h2>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-3 text-xs">
            <button type="button" className="p-3" onClick={()=>setPicker(true)}>{editing?'ویرایش آزمون':'تاریخ آزمون'} · {formatPersianDate(date||studyDayKey(),'short')}</button>
            {picker&&<JalaliDatePickerModal isOpen initialIso={date||studyDayKey()} title="تاریخ آزمون" onClose={()=>setPicker(false)} onSelect={iso=>{setDate(iso>studyDayKey()?studyDayKey():iso);setPicker(false)}}/>}
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] font-bold"
              >
                <optgroup label="دروس اختصاصی">
                  {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
                <optgroup label="دروس عمومی">
                  {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              </select>

              <input
                type="number"
                min="0"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="مدت (دقیقه)"
                className="w-full h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] font-mono text-center font-bold"
                dir="ltr"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="p-2 rounded-xl border border-[#2557D6]/25 bg-[var(--accent)]/6">
                <span className="block text-[10px] font-bold text-[var(--accent-ink)] mb-0.5">درست</span>
                <input type="number" min="0" value={correct} onChange={(e) => setCorrect(e.target.value)} className="w-full bg-transparent font-mono font-black text-base text-center focus:outline-none" dir="ltr" />
              </div>
              <div className="p-2 rounded-xl border border-rose-500/25 bg-rose-500/6">
                <span className="block text-[10px] font-bold text-rose-600 mb-0.5">غلط</span>
                <input type="number" min="0" value={wrong} onChange={(e) => setWrong(e.target.value)} className="w-full bg-transparent font-mono font-black text-base text-center focus:outline-none" dir="ltr" />
              </div>
              <div className="p-2 rounded-xl editorial-card-subtle">
                <span className="block text-[10px] font-bold text-[#767C86] mb-0.5">نزده</span>
                <input type="number" min="0" value={blank} onChange={(e) => setBlank(e.target.value)} className="w-full bg-transparent font-mono font-bold text-base text-center focus:outline-none" dir="ltr" />
              </div>
            </div>

            <div className="p-3 rounded-xl editorial-card-subtle flex items-center justify-between">
              <span className="text-[11px] font-bold">درصد ({faNum(previewTotal)} سوال):</span>
              <span className="text-lg font-black font-mono text-[var(--accent-ink)] tabular-nums">
                {previewTotal > 0 ? fmtPercent(previewPercent) : '—'}
              </span>
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="توضیحات آزمون (اختیاری)"
              className="w-full h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]"
            />

            <button
              type="submit"
              disabled={previewTotal === 0}
              className="w-full h-10 rounded-xl neu-btn-primary font-bold flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>ثبت آزمون</span>
            </button>
          </form>
        </div>
      )}

      {/* TAB: AI Exam Builder */}
      {activeTab === 'ai' && (
        <div className="editorial-card p-4 sm:p-5 max-w-xl space-y-3.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
            <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
              آزمون‌ساز هوشمند
            </h2>
          </div>

          <div className="flex rounded-xl bg-[var(--bg-subtle)] p-1 text-[11px] font-bold gap-1">
            <button
              type="button"
              onClick={() => setAiSourceMode('textbook')}
              className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                aiSourceMode === 'textbook' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[#767C86]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>کتب درسی</span>
            </button>
            <button
              type="button"
              onClick={() => setAiSourceMode('custom_source')}
              className={`flex-1 py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer ${
                aiSourceMode === 'custom_source' ? 'bg-[var(--bg-surface)] shadow-xs' : 'text-[#767C86]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>فایل PDF / جزوه</span>
            </button>
          </div>

          <form onSubmit={handleAiBuildExam} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={aiSubject}
                onChange={(e) => {
                  setAiSubject(e.target.value);
                  setAiChapter('');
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
                value={aiLevel}
                onChange={(e) => setAiLevel(e.target.value)}
                className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] font-bold"
              >
                <option value="آسان">آسان</option>
                <option value="متوسط">متوسط</option>
                <option value="دشوار">دشوار کنکور</option>
              </select>
            </div>

            {aiSourceMode === 'textbook' ? (
              <>
                <select
                  value={aiChapter}
                  onChange={(e) => setAiChapter(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]"
                >
                  <option value="">— انتخاب فصل —</option>
                  {(SUBJECT_CHAPTERS[aiSubject] || []).map((ch, idx) => (
                    <option key={idx} value={ch}>{ch}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  placeholder="مبحث ویژه (اختیاری)"
                  className="w-full h-9 px-3 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)]"
                />
              </>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#767C86]">متن یا فایل منبع</span>
                  <label className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--accent-ink)] cursor-pointer">
                    <Upload className="w-3 h-3" />
                    <span>آپلود PDF / متن</span>
                    <input type="file" accept=".pdf,.txt,.md" onChange={handleFileUpload} className="hidden" />
                  </label>
                </div>
                {isExtractingPdf && <p className="text-[11px] text-[var(--accent-ink)]">در حال استخراج متن PDF…</p>}
                {sourceFileName && !isExtractingPdf && (
                  <div className="text-[11px] text-[var(--accent-ink)] flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    <span className="truncate">{sourceFileName}</span>
                  </div>
                )}
                <textarea
                  rows={3}
                  value={sourceText}
                  onChange={(e) => setSourceText(e.target.value)}
                  placeholder="متن جزوه یا کتاب را اینجا قرار دهید…"
                  className="w-full p-2.5 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] text-xs"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-[#767C86]">تعداد سوال (۲ تا ۱۵):</span>
              <input
                type="number"
                min="2"
                max="15"
                value={aiCount}
                onChange={(e) => setAiCount(Number(e.target.value) || 5)}
                className="w-24 h-9 px-2 rounded-xl border border-[var(--border-hairline)] bg-[#F7F7F5] dark:bg-[var(--bg-subtle)] font-mono text-center font-bold"
                dir="ltr"
              />
            </div>

            {aiError && <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 text-xs">{aiError}</div>}

            <button
              type="submit"
              disabled={isAiLoading || (aiSourceMode === 'custom_source' && sourceText.trim().length < 20)}
              className="w-full h-10 rounded-xl neu-btn-primary font-bold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isAiLoading ? 'در حال طراحی…' : 'تولید آزمون و شروع'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
