import React, { useState } from 'react';
import {sheetBreakdown} from '../../lib/simulator';
import {type Assessment, written,scoreNumber,validPercent,pasokhResults,sectionsOf} from '../../lib/assessment';
import { ChevronDown } from 'lucide-react';
import { examTicks } from '../../lib/examDisplay';
import {
  FileCheck2,
  Sparkles,
  Plus,
  FileText,
  Upload,
  BookOpen,
  Edit3,
  TrendingUp,
  CalendarDays,
  Timer as TimerIcon,
} from 'lucide-react';
import { Exam, QuizQuestion, MistakeCard } from '../../types';
import {ExamRecall} from '../common/ExamRecall';
import {weightedScore} from '../../lib/studyReport';
import {JalaliDatePickerModal} from '../common/JalaliDatePickerModal';
import {
  SUBJECT_CHAPTERS,
  getSubject,
  KONKOOR_SUBJECTS,
  FINAL_SUBJECTS,
  COMPREHENSIVE_EXAM_SUBJECT_ID,
  COMPREHENSIVE_EXAM_SUBJECT,
  isComprehensiveExamSubject,
} from '../../lib/constants';
import { calcKonkoorPercent, faNum, formatPersianDate, fmtPercent, studyDayKey, toEnNum, toInt } from '../../lib/jalali';
import { uid } from '../../lib/storage';
import { generateQuiz, extractDocumentText } from '../../lib/ai';
import { AnimatedDeleteButton } from '../AnimatedDeleteButton';
import { Subject3DIcon } from '../common/Subject3DIcon';
import {ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid} from 'recharts';
import { ChartViewport } from '../motion/MotionPrimitives';

const monthFormatter = new Intl.DateTimeFormat('en-US-u-ca-persian', { year: 'numeric', month: '2-digit' });

const PERSIAN_MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];

const ExamChartTooltip = ({ active, payload, range }: { active?: boolean; payload?: any[]; range: boolean }) => {
  if (!active || !payload || !payload.length) return null;
  const point = payload[0]?.payload;
  if (!point) return null;
  return (
    <div dir="rtl" className="exam-tooltip">
      <div className="exam-tooltip-head">
        <span>{point.fullLabel}</span>
        <span className="exam-tooltip-count">{faNum(point.count)} آزمون</span>
      </div>
      <div className="exam-tooltip-main">
        <span>میانگین ماه</span>
        <bdi className="exam-tooltip-value">{fmtPercent(point.average)}</bdi>
      </div>
      {range && (
        <div className="exam-tooltip-range">
          <span>کمترین {fmtPercent(point.min)}</span>
          <span>بیشترین {fmtPercent(point.max)}</span>
        </div>
      )}
      <p className="exam-tooltip-hint">برای دیدن کارنامه‌های این ماه کلیک کن</p>
    </div>
  );
};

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
  const [chartMonth,setChartMonth]=useState('');

  const [subject, setSubject] = useState('bio');
  const [correct, setCorrect] = useState('');
  const [wrong, setWrong] = useState('');
  const [blank, setBlank] = useState('');
  const [duration, setDuration] = useState('');
  const [kind,setKind]=useState<Assessment['kind']|'counts'>('counts');
  const [mark,setMark]=useState('');
  const [parts,setParts]=useState<Record<string,string>>({});
  const [papers,setPapers]=useState<ReturnType<typeof pasokhResults>>([]);
  const [formError,setFormError]=useState('');
  const [examFilter,setExamFilter]=useState('all');
  const changeKind=(k:typeof kind)=>{
    setKind(k);setMark('');setFormError('');
    if(k==='sections')setSubject(COMPREHENSIVE_EXAM_SUBJECT_ID);
    if(k==='written'&&isComprehensiveExamSubject(subject))setSubject('bio');
  };
  const [note, setNote] = useState('');
  const [editing,setEditing]=useState<Exam>();
  const [date,setDate]=useState('');
  const [picker,setPicker]=useState(false);
  const [selected,setSelected]=useState<string[]>([]);
  const [weights,setWeights]=useState<Record<string,string>>({});
  const score=weightedScore(exams.filter(e=>!e.deleted_at && !written(e) && selected.includes(e.id)),weights);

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

  const counted=kind==='counts'||kind==='raw';
  const previewCorrect = counted?toInt(correct, 0):0;
  const previewWrong = counted?toInt(wrong, 0):0;
  const previewBlank = counted?toInt(blank, 0):0;
  const previewTotal = previewCorrect + previewWrong + previewBlank;
  const scores=Object.fromEntries(Object.entries(parts).filter(([,v])=>v.trim()).map(([s,v])=>[s,scoreNumber(v)]));
  const values=Object.values(scores);
  const previewPercent = kind==='sections'?values.reduce((a,b)=>a+b,0)/values.length:
    kind==='written'?scoreNumber(mark)*5:kind==='percent'?scoreNumber(mark):kind==='raw'?100*previewCorrect/previewTotal:
    calcKonkoorPercent(previewCorrect, previewWrong, previewBlank);
  const ready=counted?previewTotal>0&&Math.min(previewBlank,previewCorrect,previewWrong)>=0:kind==='sections'?values.length>=2&&values.every(validPercent):
    kind==='written'?previewPercent>=0&&previewPercent<=100:validPercent(previewPercent);
  const resetExam=()=>{
    setEditing(undefined);setDate('');setNote('');setDuration('');setKind('counts');setMark('');setParts({});
    setCorrect('');setWrong('');setBlank('');setFormError('');setPapers([]);setSubject('bio');
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready) return;

    if(!onAddExam({
      ...editing,
      assessment:kind==='counts'?undefined:kind==='sections'?{kind,scores}:{kind},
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
    })) {setFormError('ذخیره نشد؛ فضای دستگاه را بررسی کن.');return;}
    resetExam();setExamFilter('all');setSelected([]);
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
    const monthMap = new Map<string, { year: number; month: number; values: number[]; exams: Exam[] }>();
    const series=chartSubject==='all'||isComprehensiveExamSubject(chartSubject)?sortedExams.filter(e=>!written(e)):sortedExams.flatMap(sectionsOf);
    for (const exam of series) {
      if ((chartSubject !== 'all' && exam.subject !== chartSubject) || !Number.isFinite(Number(exam.percent))) continue;
      const examDate = new Date(`${exam.day}T12:00:00`);
      if (!Number.isFinite(examDate.getTime())) continue;
      const parts = monthFormatter.formatToParts(examDate);
      const year = Number(toEnNum(parts.find(p => p.type === 'year')?.value || ''));
      const month = Number(toEnNum(parts.find(p => p.type === 'month')?.value || ''));
      if (!year || !month) continue;
      const key = `${year}/${String(month).padStart(2, '0')}`;
      let bucket = monthMap.get(key);
      if (!bucket) {
        bucket = { year, month, values: [], exams: [] };
        monthMap.set(key, bucket);
      }
      bucket.values.push(Number(exam.percent));
      bucket.exams.push(exam);
    }
    const points = [...monthMap.entries()]
      .sort((a, b) => (a[1].year * 12 + a[1].month) - (b[1].year * 12 + b[1].month))
      .map(([key, bucket]) => ({
        key,
        year: bucket.year,
        month: bucket.month,
        monthName: PERSIAN_MONTHS[bucket.month - 1] || '',
        shortLabel: `${PERSIAN_MONTHS[bucket.month - 1] || ''} ${faNum(String(bucket.year).slice(-2))}`,
        fullLabel: `${PERSIAN_MONTHS[bucket.month - 1] || ''} ${faNum(bucket.year)}`,
        average: bucket.values.reduce((sum, value) => sum + value, 0) / bucket.values.length,
        min: Math.min(...bucket.values),
        max: Math.max(...bucket.values),
        count: bucket.values.length,
        exams: [...bucket.exams].sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : b.created_at - a.created_at)),
      }));
    return points.map((point, index) => ({
      ...point,
      delta: index > 0 ? point.average - points[index - 1].average : null,
    }));
  }, [sortedExams, chartSubject]);
  const ticks = examTicks(monthly);
  const range = monthly.some(m => m.min !== m.max);
  const activeMonth = monthly.find(m => m.key === chartMonth) || monthly[monthly.length - 1] || null;
  const sameYear = monthly.length > 0 && monthly.every(m => m.year === monthly[0].year);
  const axisLabel = (key: string) => {
    const point = monthly.find(m => m.key === key);
    if (!point) return faNum(key);
    return sameYear ? point.monthName : point.shortLabel;
  };
  const overallCount = monthly.reduce((sum, m) => sum + m.count, 0);
  const overallAverage = overallCount > 0 ? monthly.reduce((sum, m) => sum + m.average * m.count, 0) / overallCount : 0;
  const bestMonth = monthly.reduce<typeof monthly[number] | null>((best, m) => (!best || m.average > best.average ? m : best), null);
  const latestMonth = monthly[monthly.length - 1] || null;
  const deltaClass = (delta: number) => (delta > 0.05 ? 'is-up' : delta < -0.05 ? 'is-down' : 'is-flat');
  const deltaArrow = (delta: number) => (delta > 0.05 ? '▲' : delta < -0.05 ? '▼' : '◆');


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
        <div className="exam-tabs p-1 grid grid-cols-3 gap-1 text-[11px] font-extrabold" role="tablist" aria-label="بخش‌های آزمون‌ها">
          {[
            { id: 'list' as const, label: `سوابق (${faNum(sortedExams.length)})` },
            { id: 'add' as const, label: 'ثبت کارنامه' },
            { id: 'ai' as const, label: 'آزمون‌ساز AI' },
          ].map((t) => (
            <button
              key={t.id}
              aria-pressed={activeTab === t.id}
              type="button"
              role="tab"
              onClick={() => {if(t.id==='add' && editing && activeTab!=='add')resetExam(); setActiveTab(t.id)}}
              className={`exam-tab px-3 py-2 rounded-xl transition-all cursor-pointer truncate ${
                activeTab === t.id ? 'is-active' : ''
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
          <section aria-label="روند ماهانهٔ آزمون‌ها" className="editorial-card exam-trend p-3.5 sm:p-4 space-y-3.5">
            <div className="flex flex-wrap justify-between gap-2.5 items-center">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="exam-head-icon"><TrendingUp className="w-4 h-4" /></span>
                <div className="min-w-0">
                  <h2 className="text-sm font-extrabold text-[var(--ink-primary)] leading-tight">روند درصد آزمون‌ها</h2>
                  <p className="text-[10.5px] font-semibold text-[var(--ink-muted)] leading-tight mt-0.5">میانگین درصد آزمون‌ها به تفکیک ماه</p>
                </div>
              </div>
              <select aria-label="درس نمودار آزمون" value={chartSubject} onChange={e=>{setChartSubject(e.target.value);setChartMonth('');}} className="yar-select yar-select-compact yar-input h-10 rounded-xl text-xs font-bold max-w-[9.5rem]"><option value="all">همهٔ دروس</option><option value={COMPREHENSIVE_EXAM_SUBJECT_ID}>{COMPREHENSIVE_EXAM_SUBJECT.name}</option>{[...KONKOOR_SUBJECTS,...FINAL_SUBJECTS].map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select>
            </div>
                        {monthly.length ? (
              <>
                {monthly.length > 1 && latestMonth && (
                  <div className="exam-trend-kpis" role="group" aria-label="خلاصهٔ روند آزمون‌ها">
                    <div className="exam-kpi">
                      <span className="exam-kpi-label">میانگین کل</span>
                      <strong className="exam-kpi-value">{fmtPercent(overallAverage)}</strong>
                      <span className="exam-kpi-hint">{faNum(overallCount)} آزمون در {faNum(monthly.length)} ماه</span>
                    </div>
                    <div className="exam-kpi">
                      <span className="exam-kpi-label">آخرین ماه</span>
                      <strong className="exam-kpi-value">{fmtPercent(latestMonth.average)}</strong>
                      {latestMonth.delta !== null ? (
                        <span className={`exam-kpi-delta ${deltaClass(latestMonth.delta)}`}>
                          {deltaArrow(latestMonth.delta)} {fmtPercent(Math.abs(latestMonth.delta))} نسبت به ماه قبل
                        </span>
                      ) : (
                        <span className="exam-kpi-hint">اولین ماه ثبت‌شده</span>
                      )}
                    </div>
                    <div className="exam-kpi">
                      <span className="exam-kpi-label">بهترین ماه</span>
                      <strong className="exam-kpi-value">{bestMonth ? fmtPercent(bestMonth.average) : '—'}</strong>
                      <span className="exam-kpi-hint">{bestMonth ? bestMonth.fullLabel : ''}</span>
                    </div>
                  </div>
                )}

                {monthly.length === 1 ? (
                  <div className="exam-single">
                    <div
                      className="exam-single-ring"
                      style={{ background: `conic-gradient(var(--accent) ${Math.max(0, Math.min(100, monthly[0].average))}%, color-mix(in srgb, var(--accent) 14%, var(--bg-subtle)) 0)` }}
                    >
                      <div className="exam-single-ring-inner">
                        <span className="tabular-nums">{fmtPercent(monthly[0].average)}</span>
                        <small>میانگین ماه</small>
                      </div>
                    </div>
                    <div className="exam-single-info">
                      <span className="exam-month-pill"><CalendarDays className="w-3.5 h-3.5" />{monthly[0].fullLabel}</span>
                      <div className="flex flex-wrap gap-1.5">
                        <span className="exam-chip">{faNum(monthly[0].count)} آزمون ثبت‌شده</span>
                        {range && <span className="exam-chip is-high">بیشترین {fmtPercent(monthly[0].max)}</span>}
                        {range && <span className="exam-chip is-low">کمترین {fmtPercent(monthly[0].min)}</span>}
                      </div>
                      <p className="exam-single-hint">با ثبت آزمون‌های ماه‌های بعد، روند پیشرفت اینجا رسم می‌شود.</p>
                    </div>
                  </div>
                ) : (
                  <>
                    <ChartViewport className="h-56">
                      {visible => visible && <div dir="ltr" className="h-full">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart
                            key={chartSubject}
                            data={monthly}
                            margin={{ right: 14, top: 14, left: 2 }}
                            aria-label="درصد آزمون‌ها به تفکیک ماه"
                            style={{ cursor: 'pointer' }}
                            onClick={(state: any) => {
                              const label = state?.activeLabel ?? state?.activePayload?.[0]?.payload?.key;
                              if (label && monthly.some(m => m.key === String(label))) setChartMonth(String(label));
                            }}
                          >
                            <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false}/>
                            <XAxis
                              dataKey="key"
                              padding={{ left: 18, right: 18 }}
                              tickLine={false}
                              axisLine={{ stroke: 'var(--border-hairline)' }}
                              tickFormatter={axisLabel}
                              minTickGap={12}
                              interval="preserveStartEnd"
                              tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}
                            />
                            <YAxis width={44} axisLine={false} tickLine={false} domain={[ticks[0], ticks[ticks.length - 1]]} ticks={ticks} tickFormatter={v => `${faNum(v)}٪`} tick={{ fontSize: 11, fill: 'var(--ink-secondary)' }}/>
                            <Tooltip position={{ y: 4 }} cursor={{ stroke: 'var(--border-strong)', strokeDasharray: '4 4' }} isAnimationActive={false} content={<ExamChartTooltip range={range} />} />
                            {range && <Line isAnimationActive={false} dot={{ r: 2 }} activeDot={false} dataKey="min" stroke="var(--ink-muted)" strokeDasharray="3 4" name="کمترین"/>}
                            {range && <Line isAnimationActive={false} dot={{ r: 2 }} activeDot={false} dataKey="max" stroke="var(--success)" strokeDasharray="7 3" name="بیشترین"/>}
                            <Line
                              isAnimationActive={false}
                              dataKey="average"
                              stroke="var(--accent)"
                              strokeWidth={2.6}
                              name="میانگین"
                              dot={(props: any) => {
                                const isActiveDot = Boolean(activeMonth && props?.payload?.key === activeMonth.key);
                                return <circle key={props?.payload?.key} cx={props?.cx} cy={props?.cy} r={isActiveDot ? 5.5 : 3.6} fill={isActiveDot ? 'var(--accent)' : 'var(--bg-surface)'} stroke="var(--accent)" strokeWidth={2.2} />;
                              }}
                              activeDot={{ r: 5, stroke: 'var(--bg-surface)', fill: 'var(--accent)' }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>}
                    </ChartViewport>
                    <div className="exam-legend flex flex-wrap justify-center gap-3.5 text-[11px] font-bold">
                      <span className="inline-flex items-center gap-1.5 text-[var(--accent-ink)]"><i className="exam-legend-dot is-avg" />میانگین ماهانه</span>
                      {range && <>
                        <span className="inline-flex items-center gap-1.5 text-[var(--ink-muted)]"><i className="exam-legend-dot is-min" />کمترین</span>
                        <span className="inline-flex items-center gap-1.5 text-[var(--success)]"><i className="exam-legend-dot is-max" />بیشترین</span>
                      </>}
                    </div>
                    <div className="exam-month-tabs" role="tablist" aria-label="انتخاب ماه برای دیدن جزئیات">
                      {[...monthly].reverse().map(m => {
                        const active = activeMonth?.key === m.key;
                        return (
                          <button
                            key={m.key}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => setChartMonth(m.key)}
                            className={`exam-month-tab cursor-pointer ${active ? 'is-active' : ''}`}
                          >
                            <span>{sameYear ? m.monthName : m.shortLabel}</span>
                            <bdi>{fmtPercent(m.average)}</bdi>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}

                {activeMonth && monthly.length > 1 && (
                  <div className="exam-month-detail" aria-live="polite">
                    <div className="exam-month-detail-head">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="exam-month-detail-icon" aria-hidden="true"><CalendarDays className="w-4 h-4" /></span>
                        <div className="min-w-0">
                          <strong>{activeMonth.fullLabel}</strong>
                          <span>
                            {faNum(activeMonth.count)} آزمون
                            {chartSubject === 'all' ? ' در همهٔ دروس' : ` در ${getSubject(chartSubject).name}`}
                          </span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeMonth.delta !== null && (
                          <span className={`exam-delta-chip ${deltaClass(activeMonth.delta)}`}>
                            {deltaArrow(activeMonth.delta)} {fmtPercent(Math.abs(activeMonth.delta))} نسبت به ماه قبل
                          </span>
                        )}
                        {range && <span className="exam-chip is-high">بیشترین {fmtPercent(activeMonth.max)}</span>}
                        {range && <span className="exam-chip is-low">کمترین {fmtPercent(activeMonth.min)}</span>}
                      </div>
                    </div>
                    <div className="exam-month-exam-list">
                      {activeMonth.exams.map((exam) => {
                        const subj = getSubject(exam.subject);
                        return (
                          <div key={exam.id} className="exam-month-exam" style={{ ['--exam-dot' as string]: subj.color } as React.CSSProperties}>
                            <span className="exam-month-exam-dot" aria-hidden="true" />
                            <span className="exam-month-exam-name">{subj.name}</span>
                            <span className="exam-month-exam-date">{formatPersianDate(exam.day, 'short')}</span>
                            <bdi className="exam-month-exam-percent">{fmtPercent(exam.percent)}</bdi>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <details className="yar-details border-t border-[var(--border-hairline)] text-xs">
                  <summary className="pt-3 min-h-11 font-bold">
                    <span className="yar-summary-main"><span>جزئیات ماه‌ها ({faNum(monthly.length)})</span></span>
                    <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
                  </summary>
                  <p className="text-[var(--ink-secondary)] text-[11px] leading-6 pt-1">فقط ماه‌های دارای آزمون · برای انتخاب ماه روی هر ردیف بزن</p>
                  <div className="exam-months space-y-1.5 pt-1">
                    {monthly.map(m => (
                      <button
                        key={m.key}
                        type="button"
                        onClick={() => setChartMonth(m.key)}
                        className={`exam-month-row w-full text-right cursor-pointer ${activeMonth?.key === m.key ? 'is-active' : ''}`}
                      >
                        <bdi className="font-extrabold">{m.fullLabel}</bdi>
                        <span className="exam-month-row-val">{fmtPercent(m.average)}</span>
                        <span className="exam-month-row-count">{faNum(m.count)} آزمون</span>
                      </button>
                    ))}
                  </div>
                </details>
              </>
            ) : (
              <div className="exam-trend-empty">
                <span className="exam-trend-empty-icon" aria-hidden="true"><TrendingUp className="w-5 h-5" /></span>
                <p>برای این فیلتر هنوز آزمونی ثبت نشده است.</p>
                <span>اولین کارنامه‌ات را ثبت کن تا روند پیشرفتت از همین‌جا رسم شود.</span>
                <div className="flex flex-wrap justify-center gap-2">
                  <button type="button" onClick={() => setActiveTab('add')} className="h-9 px-3.5 rounded-xl neu-btn-primary text-xs font-bold cursor-pointer">ثبت کارنامه</button>
                  <button type="button" onClick={() => setActiveTab('ai')} className="h-9 px-3.5 rounded-xl neu-btn-secondary text-xs font-bold cursor-pointer">آزمون‌ساز AI</button>
                </div>
              </div>
            )}
          </section>
          <div className="flex items-center justify-between gap-2 pt-1">
            <h2 className="font-extrabold text-sm text-[var(--ink-primary)]">کارنامه‌ها</h2>
            {sortedExams.length > 0 && <span className="exam-count-pill">{faNum(sortedExams.length)} کارنامه</span>}
          </div>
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
            <>
            <div className="editorial-card-subtle rounded-2xl p-3 text-[11px] leading-6 text-[var(--ink-secondary)]">
              کارنامهٔ چنددرسی · {score===null?'نتایج را انتخاب و ضریب هر درس را وارد کن.':<span className="font-extrabold text-[var(--accent-ink)]">امتیاز وزنی {fmtPercent(score)}</span>}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <select className="yar-input w-full h-11 rounded-xl text-xs" aria-label="نوع کارنامه" value={examFilter} onChange={e=>setExamFilter(e.target.value)}>
                <option value="all">همهٔ کارنامه‌ها</option><option value="test">تستی</option><option value="written">تشریحی و نهایی</option>
              </select>
              {sortedExams.some(written)&&examFilter!=='test'&&<div className="text-xs font-bold">میانگین تشریحی: {faNum((sortedExams.filter(written).reduce((a,e)=>a+e.percent/5,0)/sortedExams.filter(written).length).toFixed(2))} از ۲۰</div>}
              {sortedExams.filter(e=>examFilter==='all'||written(e)===(examFilter==='written')).map((exam) => {
                const subj = getSubject(exam.subject);
                const isPassing = exam.percent >= 50;
                const total = exam.correct + exam.wrong + exam.blank;
                const pct = (n: number) => total > 0 ? `${Math.round((n / total) * 1000) / 10}%` : '0%';
                return (
                  <div key={exam.id} className="exam-card p-3.5 flex flex-col gap-3" style={{ ['--exam-accent' as string]: subj.color } as React.CSSProperties}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="exam-subject-tile">
                          <Subject3DIcon subject={subj} size="sm" />
                        </span>
                        <div className="min-w-0">
                          <span className="font-black text-[13px] text-[var(--ink-primary)] block truncate">
                            {subj.name}
                          </span>
                          <span className="text-[10.5px] font-semibold text-[var(--ink-muted)] flex items-center gap-1 mt-0.5">
                            <CalendarDays className="w-3 h-3" />
                            {formatPersianDate(exam.day, 'short')}
                            {exam.duration ? <><span className="opacity-50">·</span><TimerIcon className="w-3 h-3" />{faNum(exam.duration)} دقیقه</> : null}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`exam-percent-badge ${isPassing ? 'is-pass' : 'is-warn'}`}>{written(exam)?`${faNum(+(exam.percent/5).toFixed(2))} از ۲۰`:fmtPercent(exam.percent)}</span>
                        <AnimatedDeleteButton onDelete={() => onDeleteExam(exam.id)} confirmRequired={true} title="حذف آزمون" />
                      </div>
                    </div>

                    {exam.note&&<p className="text-xs break-words">{exam.note}</p>}
                    {written(exam)&&<span className="text-xs">تشریحی · جدا از درصدهای تستی</span>}
                    {exam.sheet?.milliseconds&&<details className="study-tools"><summary><TimerIcon aria-hidden/>عملکرد در سه بخش پاسخ‌برگ</summary>
                      <table className="sheet-parts"><thead><tr>{['بخش','درست','غلط','نزده','ثانیه'].map(t=><th key={t}>{t}</th>)}</tr></thead>
                        <tbody>{sheetBreakdown(exam.sheet).map((part,i)=><tr key={i}><th scope="row">{faNum(i+1)}</th>{[part.correct,part.wrong,part.blank,part.seconds].map((n,j)=><td key={j}>{faNum(n)}</td>)}</tr>)}</tbody></table>
                      {!!exam.sheet.flags?.length&&<p>سؤال‌های نشان‌دار: {exam.sheet.flags.map(i=>faNum(i+1)).join('، ')}</p>}
                    </details>}
                    {exam.assessment?.kind==='raw'&&<span className="text-xs">بدون نمرهٔ منفی</span>}
                    {exam.assessment?.kind==='sections'&&<div className="flex flex-wrap gap-2 text-xs">{sectionsOf(exam).map(p=><span className="rounded-lg bg-[var(--surface-2)] p-2" key={p.subject}>{getSubject(p.subject).short} {fmtPercent(p.percent)}</span>)}</div>}
                    {total>0&&<div className="exam-breakdown space-y-2">
                      <div className="exam-bar" aria-hidden="true">
                        {total > 0 && <>
                          <span className="is-correct" style={{ width: pct(exam.correct) }} />
                          <span className="is-wrong" style={{ width: pct(exam.wrong) }} />
                          <span className="is-blank" style={{ width: pct(exam.blank) }} />
                        </>}
                      </div>
                      <div className="flex items-center justify-between gap-2 text-[10.5px] font-extrabold tabular-nums">
                        <span className="exam-stat-cell is-correct"><i />درست {faNum(exam.correct)}</span>
                        <span className="exam-stat-cell is-wrong"><i />غلط {faNum(exam.wrong)}</span>
                        <span className="exam-stat-cell is-blank"><i />نزده {faNum(exam.blank)}</span>
                      </div>
                    </div>}

                    {!written(exam)&&!isComprehensiveExamSubject(exam.subject) && (
                      <ExamRecall exam={exam} cards={cards} save={saveCards}/>
                    )}

                    <div className="exam-card-foot">
                      {!written(exam)&&<label className="exam-compare">
                        <input
                          type="checkbox"
                          checked={selected.includes(exam.id)}
                          onChange={e=>setSelected(e.target.checked?[...selected,exam.id]:selected.filter(id=>id!==exam.id))}
                        />
                        <span>مقایسه</span>
                        {total>0&&<span className="exam-count">{faNum(total)} سؤال</span>}
                      </label>}
                      {selected.includes(exam.id) && (
                        <input
                          type="number"
                          min="0"
                          step="any"
                          placeholder="ضریب"
                          aria-label="ضریب درس"
                          className="exam-weight yar-input"
                          value={weights[exam.subject] || ''}
                          onChange={e=>setWeights({...weights,[exam.subject]:e.target.value})}
                        />
                      )}
                      <button
                        type="button"
                        className="exam-edit-btn inline-flex items-center gap-1 cursor-pointer"
                        onClick={()=>{resetExam();setKind(exam.assessment?.kind||'counts');setMark(String(written(exam)?exam.percent/5:exam.percent));setParts(Object.fromEntries(Object.entries(exam.assessment?.scores||{}).map(([s,v])=>[s,String(v)])));setEditing(exam);setSubject(exam.subject);setCorrect(String(exam.correct));setWrong(String(exam.wrong));setBlank(String(exam.blank));setDate(exam.day);setDuration(String(exam.duration||0));setNote(exam.note||'');setActiveTab('add')}}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        ویرایش
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
            </>
          )}
        </div>
      )}

      {/* TAB: Manual Exam Form */}
      {activeTab === 'add' && (
        <div className="editorial-card exam-form-card p-4 sm:p-5 max-w-xl mx-auto space-y-3.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
            <FileCheck2 className="w-4 h-4 text-[var(--accent-ink)]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
              ثبت کارنامه آزمون
            </h2>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-3 text-xs">
            {!editing&&<details className="study-tools paper-import"><summary><Upload aria-hidden/>ورود از پاسخنامه</summary>
              <p>فایل پشتیبان JSON را انتخاب کن. فقط آزمون‌های کامل با درس و کلید معتبر خوانده می‌شوند. فایل را برای کسی نفرست.</p>
              <label className="study-action relative">انتخاب فایل JSON<input type="file" accept=".json" className="absolute inset-0 w-full opacity-0 cursor-pointer" onChange={async e=>{
                const file=e.target.files?.[0];if(!file)return;e.target.value='';setPapers([]);setFormError('');
                if(file.size>40*1024*1024){setFormError('فایل بزرگ‌تر از ۴۰ مگابایت است. درصدها را دستی وارد کن.');return;}
                try{const rows=pasokhResults(JSON.parse(await file.text()));setPapers(rows);if(!rows.length)setFormError('کارنامهٔ کامل با درس شناخته‌شده پیدا نشد.');}catch{setFormError('فایل قابل خواندن نیست.');}
              }}/></label>
              {papers.map((p,i)=><button type="button" key={i} className="block min-h-11 text-start" onClick={()=>{
                resetExam();setNote(p.title);setDuration(String(p.duration));setDate(p.day<=studyDayKey()?p.day:'');
                if(Object.keys(p.scores).length>1){changeKind('sections');setParts(p.scores);}
                else{const [id,row]=p.first;setSubject(id);setCorrect(String(row.correct));setWrong(String(row.wrong));setBlank(String(row.blank));}
              }}>{p.title} · {p.day&&formatPersianDate(p.day,'short')} · بررسی و ثبت</button>)}
            </details>}
            <label className="exam-method">روش ثبت کارنامه<select aria-label="روش ثبت کارنامه" className="yar-select yar-input w-full h-11 rounded-xl font-bold" value={kind} onChange={e=>changeKind(e.target.value as typeof kind)}>
              <option value="counts">تستی با نمرهٔ منفی</option><option value="raw">تستی بدون نمرهٔ منفی</option><option value="percent">فقط درصد</option><option value="written">تشریحی / نهایی از ۲۰</option><option value="sections">جامع با درصد هر درس</option>
            </select></label>
            <button type="button" className="exam-date-btn inline-flex items-center gap-2 w-full p-3 min-h-11 rounded-xl cursor-pointer" onClick={()=>setPicker(true)}><CalendarDays size={16} aria-hidden/>تاریخ آزمون · {formatPersianDate(date||studyDayKey(),'short')}</button>
            {picker&&<JalaliDatePickerModal isOpen initialIso={date||studyDayKey()} title="تاریخ آزمون" onClose={()=>setPicker(false)} onSelect={iso=>{setDate(iso>studyDayKey()?studyDayKey():iso);setPicker(false)}}/>}
            <div className="grid grid-cols-2 gap-2.5">
              <label>درس آزمون<select
                value={subject}
                disabled={kind==='sections'} aria-label="درس آزمون"
                onChange={(e) => setSubject(e.target.value)}
                className="yar-select yar-input w-full h-11 rounded-xl font-bold"
              >
                <optgroup label="آزمون جامع" disabled={kind==='written'}>
                  <option value={COMPREHENSIVE_EXAM_SUBJECT_ID}>{COMPREHENSIVE_EXAM_SUBJECT.name} (چنددرس)</option>
                </optgroup>
                <optgroup label="دروس اختصاصی">
                  {KONKOOR_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
                <optgroup label="دروس عمومی">
                  {FINAL_SUBJECTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </optgroup>
              </select></label>

              <label>مدت (دقیقه)<input
                type="number"
                min="0"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
                placeholder="—"
                className="yar-input w-full h-11 rounded-xl font-mono text-center font-bold"
                dir="ltr"
              /></label>
            </div>

            {kind!=='sections'&&isComprehensiveExamSubject(subject) && (
              <p className="rounded-xl border border-[var(--border-hairline)] bg-[var(--accent)]/5 px-3 py-2 text-[10.5px] leading-5 font-semibold text-[var(--ink-secondary)]">
                آزمون جامع بدون انتخاب درس خاص ثبت می‌شود؛ درصد کل در میانگین و روند ماهانه لحاظ می‌شود و در تحلیل ضعیف‌ترین درس‌ها قرار نمی‌گیرد.
              </p>
            )}

            {kind==='sections'&&<div className="section-marks"><p>درصد حداقل دو درس را وارد کن. میانگین سادهٔ درس‌ها نمایش داده می‌شود.</p>
              {[KONKOOR_SUBJECTS,FINAL_SUBJECTS].map((group,i)=><fieldset key={i}><legend>{i?'دروس عمومی':'دروس اختصاصی'}</legend>
                {group.map(s=><label key={s.id}><i style={{background:s.color}}/>{s.name}<input className="yar-input h-11 rounded-xl" dir="ltr" placeholder="٪" value={parts[s.id]||''} onChange={e=>setParts({...parts,[s.id]:e.target.value})}/></label>)}
              </fieldset>)}
            </div>}
            {(kind==='written'||kind==='percent')&&<label className="block">{kind==='written'?'نمره از ۲۰':'درصد آزمون'}<input className="yar-input w-full h-11 rounded-xl" inputMode={kind==='written'?'decimal':'text'} dir="ltr" value={mark} onChange={e=>setMark(e.target.value)} placeholder={kind==='written'?'18.75':'72.5'}/></label>}
            {counted&&<div className="grid grid-cols-3 gap-2 text-center">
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
            </div>}

            <div className="p-3 rounded-xl editorial-card-subtle flex items-center justify-between">
              <span className="text-[11px] font-bold">{counted?`درصد (${faNum(previewTotal)} سؤال)`:kind==='sections'?'میانگین ساده':'نتیجه'}</span>
              <span className="text-lg font-black font-mono text-[var(--accent-ink)] tabular-nums">
                {ready ? kind==='written'?`${faNum(scoreNumber(mark))} از ۲۰`:fmtPercent(previewPercent) : '—'}
              </span>
            </div>

            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="توضیحات آزمون (اختیاری)"
              className="yar-input w-full h-11 rounded-xl font-semibold"
            />

            {formError&&<p role="alert">{formError}</p>}
            {!ready&&mark&&<p role="alert">{kind==='written'?'نمره باید بین صفر و ۲۰ باشد.':'درصد معتبر وارد کن.'}</p>}
            <button
              type="submit"
              disabled={!ready}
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
        <div className="editorial-card exam-form-card p-4 sm:p-5 max-w-xl mx-auto space-y-3.5">
          <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border-hairline)]">
            <Sparkles className="w-4 h-4 text-[var(--accent-ink)]" />
            <h2 className="text-xs sm:text-sm font-extrabold text-[var(--ink-primary)]">
              آزمون‌ساز هوشمند
            </h2>
          </div>

          <div className="exam-tabs p-1 rounded-xl grid grid-cols-2 gap-1 text-[11px] font-extrabold" role="tablist" aria-label="منبع آزمون">
            <button
              type="button"
              role="tab"
              aria-selected={aiSourceMode === 'textbook'}
              onClick={() => setAiSourceMode('textbook')}
              className={`exam-tab py-2 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
                aiSourceMode === 'textbook' ? 'is-active' : ''
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>کتب درسی</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={aiSourceMode === 'custom_source'}
              onClick={() => setAiSourceMode('custom_source')}
              className={`exam-tab py-2 rounded-xl flex items-center justify-center gap-1 cursor-pointer ${
                aiSourceMode === 'custom_source' ? 'is-active' : ''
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
                className="yar-select yar-input w-full h-11 rounded-xl font-bold"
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
                className="yar-select yar-input w-full h-11 rounded-xl font-bold"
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
                  className="yar-select yar-input w-full h-11 rounded-xl font-bold"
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
                  className="yar-input w-full h-11 rounded-xl font-semibold"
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
                  className="yar-input w-full p-3 rounded-xl text-xs leading-6 font-medium"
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
                className="yar-input w-24 h-10 px-2 rounded-xl font-mono text-center font-bold"
                dir="ltr"
              />
            </div>

            {aiError && <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-600 text-xs">{aiError}</div>}

            <button
              type="submit"
              disabled={isAiLoading || (aiSourceMode === 'custom_source' && sourceText.trim().length < 20)}
              className="w-full h-11 rounded-xl neu-btn-primary font-extrabold flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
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
