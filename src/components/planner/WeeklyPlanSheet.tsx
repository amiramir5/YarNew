import React, {useEffect, useMemo, useState} from 'react';
import {Check, ChevronDown, Copy, Printer} from 'lucide-react';
import type {DailyPlan, Session} from '../../types';
import {formatPersianDate, getWeekDays, normalizeStudyDay, faNum} from '../../lib/jalali';
import {uid} from '../../lib/storage';
import {getSubject} from '../../lib/constants';
import {parseChapterPosition} from '../../lib/chapterPosition';
import {playSound} from '../../lib/audio';
import {
  PLAN_TASK_STATUS_LABELS,
  countPlanStatuses,
  flattenPlanItems,
  getPlansForDay,
  groupPlansByDay,
  nextPlanItemStatus,
  planItemStatus,
  type FlattenedPlanItem,
} from '../../lib/planMerge';

function emptyPlan(day: string): DailyPlan {
  const now = Date.now();
  return {
    id: uid(),
    day,
    wake_time: '',
    items: [],
    created_at: now,
    updated_at: now,
    device_id: 'client',
    deleted_at: null,
  };
}

function formatStudyDuration(seconds: number): string {
  const minutes = Math.round((seconds || 0) / 60);
  if (minutes <= 0) return 'زیر ۱ دقیقه';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${faNum(minutes)} دقیقه`;
  return rest ? `${faNum(hours)} ساعت و ${faNum(rest)} دقیقه` : `${faNum(hours)} ساعت`;
}

interface CompactPosition {
  grade: string | null;
  chapter: number | null;
  goftar: number | null;
}

/** Numbers only for reports: `دوازدهم ف۳ گ۲`, never chapter/goftar names or notes. */
function compactSessionPosition(session: Session): CompactPosition | null {
  const position = parseChapterPosition(session.book, session.chapter, session.goftar);
  if (position.chapter === null && position.goftar === null) return null;
  return position;
}

function formatCompactPositions(positions: CompactPosition[]): string {
  const byNumbers = new Map<string, string | null>();
  for (const position of positions) {
    const numbers = [
      position.chapter !== null ? `ف${faNum(position.chapter)}` : '',
      position.goftar !== null ? `گ${faNum(position.goftar)}` : '',
    ].filter(Boolean).join(' ');
    if (!numbers) continue;
    const current = byNumbers.get(numbers);
    if (current === undefined || (!current && position.grade)) byNumbers.set(numbers, position.grade);
  }
  const groups = new Map<string, string[]>();
  for (const [numbers, grade] of byNumbers) {
    const key = grade || '';
    groups.set(key, [...(groups.get(key) || []), numbers]);
  }
  const parts: string[] = [];
  for (const [grade, numbers] of groups) {
    parts.push(`${grade ? `${grade} ` : ''}${numbers.slice(0, 3).join('، ')}`);
  }
  return parts.join(' · ');
}

interface DaySubjectSummary {
  name: string;
  seconds: number;
  tests: number;
  correct: number;
  attempted: number;
  positions: CompactPosition[];
}

const REPORT_RULE = '──────────────';

export function WeeklyPlanSheet({day,plans,sessions,onSave,soundEnabled=true}:{day:string;plans:DailyPlan[];sessions:Session[];onSave:(plan:DailyPlan)=>void;soundEnabled?:boolean}) {
  const [copied,setCopied]=useState(false);
  const days=useMemo(()=>getWeekDays(day),[day]);
  const playTap=()=>playSound('tap',soundEnabled);

  useEffect(()=>{
    if(!copied)return;
    const timer=window.setTimeout(()=>setCopied(false),2200);
    return ()=>window.clearTimeout(timer);
  },[copied]);

  // Index plans once instead of scanning the full plans array for every cell.
  const plansByDay=useMemo(()=>groupPlansByDay(plans),[plans]);
  const sessionsByDay=useMemo(()=>{
    const map=new Map<string,Session[]>();
    for(const session of sessions){
      if(!session || session.deleted_at)continue;
      const iso=normalizeStudyDay(session.day);
      if(!iso)continue;
      const list=map.get(iso);
      if(list)list.push(session);
      else map.set(iso,[session]);
    }
    for(const list of map.values()){
      list.sort((a,b)=>(a.created_at||0)-(b.created_at||0));
    }
    return map;
  },[sessions]);

  const columns=useMemo(()=>days.map(date=>{
    const dayPlans=getPlansForDay(plansByDay,date.iso);
    return {date,dayPlans,rows:flattenPlanItems(dayPlans)};
  }),[days,plansByDay]);

  const rowCount=useMemo(
    ()=>Math.max(7,...columns.map(column=>column.rows.length)),
    [columns]
  );

  const report=useMemo(()=>{
    let totalSeconds=0;
    let totalTests=0;
    let totalAttempted=0;
    let totalCorrect=0;
    const planTotals={full:0,partial:0,unread:0};

    const blocks=days.map((date,dayIndex)=>{
      const parts=sessionsByDay.get(date.iso)||[];
      const rows=columns[dayIndex]?.rows||[];
      const counts=countPlanStatuses(rows.map(row=>row.item));
      planTotals.full+=counts.full;
      planTotals.partial+=counts.partial;
      planTotals.unread+=counts.unread;

      // Group the day's sessions by subject so three short parts become one neat line.
      const bySubject=new Map<string,DaySubjectSummary>();
      let daySeconds=0;
      for(const session of parts){
        daySeconds+=(session.seconds||0);
        const name=getSubject(session.subject).name;
        let entry=bySubject.get(session.subject);
        if(!entry){
          entry={name,seconds:0,tests:0,correct:0,attempted:0,positions:[]};
          bySubject.set(session.subject,entry);
        }
        entry.seconds+=(session.seconds||0);
        const correct=session.correct||0;
        const wrong=session.wrong||0;
        const blank=session.blank||0;
        entry.tests+=correct+wrong+blank;
        entry.correct+=correct;
        entry.attempted+=correct+wrong;
        const position=compactSessionPosition(session);
        if(position)entry.positions.push(position);
      }
      for(const entry of bySubject.values()){
        totalSeconds+=entry.seconds;
        totalTests+=entry.tests;
        totalCorrect+=entry.correct;
        totalAttempted+=entry.attempted;
      }

      const lines:string[]=[];
      lines.push(`📅 ${formatPersianDate(date.iso,'weekday')} · ${parts.length?formatStudyDuration(daySeconds):'بدون مطالعه'}`);

      const summaries=[...bySubject.values()].sort((a,b)=>b.seconds-a.seconds);
      for(const summary of summaries){
        const meta:string[]=[formatStudyDuration(summary.seconds)];
        if(summary.tests>0){
          const accuracy=summary.attempted>0?` (${faNum(Math.round((summary.correct/summary.attempted)*100))}٪)`:'';
          meta.push(`${faNum(summary.tests)} تست${accuracy}`);
        }
        const positions=formatCompactPositions(summary.positions);
        if(positions)meta.push(positions);
        lines.push(`  • ${summary.name} — ${meta.join(' · ')}`);
      }

      if(rows.length){
        lines.push(`  ✅ برنامه: ${faNum(counts.full)} کامل · ${faNum(counts.partial)} ناقص · ${faNum(counts.unread)} نخونده`);
      }
      if(!parts.length && !rows.length) lines.push('  بدون مطالعه و برنامهٔ ثبت‌شده');
      return lines.join('\n');
    });

    const summary:string[]=[];
    const accuracy=totalAttempted>0?` · دقت ${faNum(Math.round((totalCorrect/totalAttempted)*100))}٪`:'';
    summary.push(`⏱ جمع هفته: ${formatStudyDuration(totalSeconds)} · ${faNum(totalTests)} تست${accuracy}`);
    const planTotal=planTotals.full+planTotals.partial+planTotals.unread;
    if(planTotal>0){
      summary.push(`✅ برنامهٔ هفته: ${faNum(planTotals.full)} کامل · ${faNum(planTotals.partial)} ناقص · ${faNum(planTotals.unread)} نخونده`);
    }
    return [...blocks, REPORT_RULE, ...summary].join('\n\n');
  },[days,sessionsByDay,columns]);

  const autoSize=(el:HTMLTextAreaElement|null)=>{
    if(!el)return;
    el.style.height='auto';
    el.style.height=`${Math.max(el.scrollHeight, 64)}px`;
  };

  const commitCell=(dateIso:string,rowIndex:number,rawText:string)=>{
    const column=columns.find(c=>c.date.iso===dateIso);
    if(!column)return;
    const text=rawText.trim();
    const active=column.rows[rowIndex];

    if(active){
      if(text===(active.item.text || ''))return;
      const items=(active.plan.items || []).map((item,index)=>
        index===active.index ? {...item,text} : item
      );
      onSave({...active.plan,items,updated_at:Date.now()});
      return;
    }

    if(!text)return;
    const base=column.dayPlans[0] || emptyPlan(dateIso);
    const items=(base.items || []).map(item=>({...item}));
    // Append instead of padding by row index: duplicate/hidden items can never
    // be overwritten by typing into a visually empty lower row.
    items.push({id:uid(),text,done:false,status:'unread'});
    onSave({...base,items,updated_at:Date.now()});
  };

  const cycleStatus=(row:FlattenedPlanItem)=>{
    playTap();
    const current=planItemStatus(row.item);
    const next=nextPlanItemStatus(current);
    const items=(row.plan.items || []).map((item,index)=>
      index===row.index ? {...item,status:next,done:next==='full'} : item
    );
    onSave({...row.plan,items,updated_at:Date.now()});
  };

  return <section className="editorial-card p-3 sm:p-4 space-y-4 weekly-plan-print" aria-label="برنامهٔ تایپ‌شدهٔ هفتگی">
    <header className="flex flex-wrap items-center justify-between gap-2">
      <div className="min-w-0">
        <h2 className="font-bold">برگهٔ هفتگی من</h2>
        <p className="text-[10.5px] text-[var(--ink-muted)] mt-1">وضعیت هر پارت را همان‌جا بزن: نخونده ← کامل ← ناقص</p>
      </div>
      <div className="flex gap-2">
        <button type="button" className="yar-surface rounded-xl p-3 text-xs flex gap-2 cursor-pointer" onClick={async()=>{
          playTap();
          try{await navigator.clipboard.writeText(report);setCopied(true);}catch{setCopied(false);}
        }}>{copied?<Check size={16}/>:<Copy size={16}/>} کپی گزارش کار</button>
        <button type="button" onClick={()=>{playTap();window.print();}} className="yar-surface rounded-xl p-3 text-xs flex gap-2 cursor-pointer"><Printer size={16}/> چاپ / PDF</button>
      </div>
    </header>
    <p className="text-xs text-[var(--ink-muted)] print:hidden">هر خانه را مستقیم ویرایش کن؛ با خروج از خانه ذخیره می‌شود و ارتفاع خانه خودکار باز می‌شود. پارت‌های اضافی قبلی هم حفظ می‌شوند.</p>
    <div className="overflow-x-auto"><table className="weekly-paper w-full min-w-[780px] table-fixed border-collapse text-xs"><thead><tr><th className="w-14">پارت</th>{days.map(date=><th key={date.iso}>{formatPersianDate(date.iso,'weekday')}</th>)}</tr></thead><tbody>
      {Array.from({length:rowCount},(_,index)=><tr key={index}><th>{faNum(index+1)}</th>{columns.map(column=>{
        const row=column.rows[index];
        const status=row?planItemStatus(row.item):null;
        return <td key={column.date.iso}>
          <div className="weekly-cell">
            <textarea
              key={`${column.date.iso}-${index}-${row?.item.id || row?.plan.id || 'new'}-${row?.item.text || ''}`}
              aria-label={`پارت ${index+1} ${formatPersianDate(column.date.iso,'weekday')}`}
              defaultValue={row?.item.text || ''}
              rows={2}
              ref={autoSize}
              onInput={e=>autoSize(e.currentTarget)}
              className="w-full resize-none overflow-hidden bg-transparent px-2 py-1.5 outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              onBlur={e=>commitCell(column.date.iso,index,e.target.value)}
            />
            {row && status && (
              <button
                type="button"
                className={`weekly-status-btn is-${status} print:hidden`}
                onClick={()=>cycleStatus(row)}
                title="برای تغییر وضعیت بزن: نخونده ← کامل ← ناقص"
                aria-label={`وضعیت ${formatPersianDate(column.date.iso,'weekday')} پارت ${faNum(index+1)}: ${PLAN_TASK_STATUS_LABELS[status]}؛ برای تغییر بزن`}
              >
                <span className="weekly-status-mark" aria-hidden="true">{status==='full'?'✓':status==='partial'?'◐':'○'}</span>
                {PLAN_TASK_STATUS_LABELS[status]}
              </button>
            )}
            <span className="hidden print:block whitespace-pre-wrap px-2 pb-2 text-[10px]">
              {(row?.item.text || '').trim()}{status?` — ${PLAN_TASK_STATUS_LABELS[status]}`:''}
            </span>
          </div>
        </td>;
      })}</tr>)}
    </tbody></table></div>
    <details className="yar-details text-xs leading-7 mt-3 pt-3 border-t border-[var(--border-hairline)]">
      <summary className="font-bold min-h-10 rounded-xl px-3 py-2 bg-[var(--plan-cell)] border-[1.5px] border-[var(--plan-border)] shadow-[2px_2px_0_var(--plan-shadow)]">
        <span className="yar-summary-main"><span>گزارش کار هفتگی</span></span>
        <span className="yar-summary-icon" aria-hidden="true"><ChevronDown /></span>
      </summary>
      <pre className="whitespace-pre-wrap font-[inherit] mt-3 leading-8 report-pre">{report}</pre>
    </details>
  </section>;
}
