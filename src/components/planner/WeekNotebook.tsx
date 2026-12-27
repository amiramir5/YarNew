import React,{useRef,useState} from 'react';
import {GripVertical, Play, Plus} from 'lucide-react';
import {faNum,formatPersianDate,getWeekDays} from '../../lib/jalali';
import {uid} from '../../lib/storage';
import {inferTask} from '../../lib/smartStudy';
import {planVolumeText,planMinutesText} from '../../lib/planFormat';
import {PLAN_TASK_STATUS_MARKS,PLAN_TASK_STATUS_LABELS,planItemStatus, type FlattenedPlanItem as Row} from '../../lib/planMerge';
import {Subject3DIcon} from '../common/Subject3DIcon';
import type {DailyPlan,PlanItem,StudyPath,TimerPlanContext} from '../../types';
import './week.css';

type Column={date:ReturnType<typeof getWeekDays>[number];rows:Row[];dayPlans:DailyPlan[]};
interface Props {
  columns:Column[];anchorDay:string;setAnchorDay:(s:string)=>void;mode:'day'|'all'|'edit';
  studyPaths:StudyPath[];onSave:(p:DailyPlan)=>void;onTask?:(context:TimerPlanContext)=>void;
  cycleStatus:(r:Row)=>void;openEditorFor:(day:string,index:number)=>void;
  handleDragHandlePointerDown:(e:React.PointerEvent,r:Row,d:string,i:number)=>void;
  handleHandleKeyDown:(e:React.KeyboardEvent,r:Row,d:string,i:number)=>void;
}

export function WeekNotebook({columns,anchorDay,setAnchorDay,mode,studyPaths,onSave,onTask,cycleStatus,openEditorFor,handleDragHandlePointerDown,handleHandleKeyDown}:Props){
  const editing=mode==='edit';
  const [drafts,setDrafts]=useState<Record<string,string>>({});
  const [insert,setInsert]=useState<number>();
  const [copy,setCopy]=useState<number>();
  const [undo,setUndo]=useState<{day:string;items:PlanItem[]}>();
  const input=useRef<HTMLTextAreaElement>(null);
  const active=columns.find(c=>c.date.iso===anchorDay) || columns[0];
  const draft=drafts[anchorDay] || '';
  React.useEffect(()=>{setCopy(undefined);setInsert(undefined)},[anchorDay]);
  function save(col:Column,items:PlanItem[]){
    const now=Date.now();
    const plan=col.dayPlans[0] || {id:uid(),day:col.date.iso,created_at:now,device_id:'client',wake_time:'',deleted_at:null};
    onSave({...plan,items,updated_at:now});
  }
  function add(col:Column,items:PlanItem[],at=col.rows.length){
    if(!items.length)return;
    const next=col.rows.map(r=>r.item);
    next.splice(at,0,...items);save(col,next);setUndo({day:col.date.iso,items});
  }
  function submit(){
    const lines=draft.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    add(active,lines.map(text=>({id:uid(),text,done:false,status:'unread',...inferTask(text,studyPaths)})),insert);
    setDrafts({...drafts,[anchorDay]:''});setInsert(undefined);input.current?.focus();
  }
  const undoCol=columns.find(c=>c.date.iso===undo?.day);
  const canUndo=undo && undoCol && undo.items.every(i=>undoCol.rows.some(r=>r.item.id===i.id && JSON.stringify(r.item)===JSON.stringify(i)));
  return <div className="week-book print:hidden">
    {mode!=='all' && <div className="week-ribbon">
      {columns.map(({date,rows},i)=><button key={date.iso} data-week-day={date.iso} data-week-row={rows.length}
        aria-label={`${formatPersianDate(date.iso,'weekday')}، ${faNum(rows.length)} پارت`} aria-pressed={date.iso===anchorDay} onClick={()=>setAnchorDay(date.iso)}>
        <span>{['شنبه','یکشنبه','دوشنبه','سه‌شنبه','چهارشنبه','پنجشنبه','جمعه'][i]}</span><b>{faNum(date.dayNum)}</b>
      </button>)}
    </div>}
    {(mode==='all'?columns:[active]).map(({date,rows})=><section key={date.iso}>
      <h3>{formatPersianDate(date.iso,'weekday')}<small>{faNum(rows.length)} پارت</small></h3>
      {editing && <>
        <form className="week-write" onSubmit={e=>{e.preventDefault();submit();}}>
          <textarea ref={input} rows={2} aria-label="افزودن پارت" enterKeyHint="next" placeholder="هر خط یک پارت؛ با اینتر ثبت کن" value={draft}
            onFocus={e=>e.currentTarget.scrollIntoView({block:'center'})}
            onKeyDown={e=>{if(e.key==='Enter' && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();submit();}}}
            onChange={e=>setDrafts({...drafts,[anchorDay]:e.target.value})}/>
          <button aria-label="ثبت پارت‌ها" disabled={!draft.trim()}><Plus size={20}/></button>
        </form>
        <div className="week-options">
          <select aria-label="محل درج" value={insert??''} onChange={e=>setInsert(e.target.value===''?undefined:Number(e.target.value))}>
            <option value="">آخر روز</option>{rows.map((r,i)=><option key={i} value={i}>قبل پارت {faNum(i+1)}</option>)}
          </select>
          {!!rows.length && <select value="" aria-label="تکرار در روز دیگر" onChange={e=>setCopy(Number(e.target.value))}>
            <option value="" disabled>تکرار…</option><option value="-1">کل روز</option>
            {rows.map((r,i)=><option key={i} value={i}>پارت {faNum(i+1)} · {r.item.text.slice(0,25)}</option>)}
          </select>}
          {canUndo && <button onClick={()=>{save(undoCol,undoCol.rows.filter(r=>!undo.items.some(i=>i.id===r.item.id)).map(r=>r.item));setUndo(undefined);}}>لغو افزودن</button>}
        </div>
        {copy!==undefined && <div className="week-copy">{copy===-1?'کل روز':`پارت ${faNum(copy+1)}`} به انتهای کدام روز اضافه شود؟
          <div>{columns.map(c=><button key={c.date.iso} onClick={()=>{
            const list=rows.filter((r,i)=>copy===-1||i===copy).map(({item})=>{
              const {reviewKeys,completedDay,progressAmount,startedAt,holidayStudy,...rest}=item;
              return {...rest,id:uid(),status:'unread' as const,done:false};
            });add(c,list);setCopy(undefined);
          }}>{formatPersianDate(c.date.iso,'weekday').split('،')[0]}</button>)}<button onClick={()=>setCopy(undefined)}>لغو</button></div>
        </div>}
        <p className="text-[11px] text-[var(--ink-muted)]">برای جابه‌جایی، دسته را روی پارت یا روز مقصد بکش. با لمس متن، جزئیات باز می‌شود.</p>
      </>}
      {!rows.length && !editing && <p className="py-3 text-xs">هنوز پارتی ندارد.</p>}
      {rows.map((row,i)=>{
        const item=row.item, status=planItemStatus(item), path=studyPaths.find(p=>p.id===item.pathId);
        const subject=path?.subject || item.subject || inferTask(item.text,[]).subject;
        const meta=[path?.name,planVolumeText(item),planMinutesText(item.plannedMinutes)].filter(Boolean).join(' · ');
        return <div key={item.id||i} className="week-line" data-week-day={date.iso} data-week-row={i}>
          {editing ? <button className="week-grip" aria-label={`جابه‌جایی پارت ${faNum(i+1)}`}
            onPointerDown={e=>handleDragHandlePointerDown(e,row,date.iso,i)} onKeyDown={e=>handleHandleKeyDown(e,row,date.iso,i)}><GripVertical size={19}/></button>
          : <button className={`week-mark ${status}`} aria-label={`${PLAN_TASK_STATUS_LABELS[status]}، تغییر وضعیت ${item.text}`} onClick={()=>cycleStatus(row)}>{PLAN_TASK_STATUS_MARKS[status]}</button>}
          <button className="week-text" onClick={()=>openEditorFor(date.iso,i)}>
            {subject && <Subject3DIcon subject={subject} size="xs"/>} {item.text || 'پارت بدون عنوان'}
            {meta && <small>{meta}</small>}
          </button>
          {editing ? <small>{faNum(i+1)}</small> : status!=='full' && onTask && <button className="week-play" aria-label={`شروع ${item.text}`} onClick={()=>onTask({planDay:date.iso,itemId:item.id,text:item.text,subject,pathId:item.pathId,pathName:path?.name,targetAmount:item.targetAmount,targetUnit:item.targetUnit,plannedMinutes:item.plannedMinutes||path?.defaultMinutes,priority:item.priority})}><Play size={16}/></button>}
        </div>;
      })}
    </section>)}
  </div>;
}
