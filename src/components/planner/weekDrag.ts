import type {PlanMove} from '../../lib/planMerge';

/** Only mounted grips initiate moves. Keep each animation frame outside React. */
export function beginWeekDrag(event:React.PointerEvent, source:Omit<PlanMove,'toDay'|'toIndex'>, text:string, commit:(move:PlanMove)=>void) {
  const handle=event.currentTarget as HTMLElement;
  const row=handle.closest<HTMLElement>('[data-week-day]');
  const sheet=handle.closest<HTMLElement>('.weekly-plan-print');
  if(!row || !sheet || event.button!==0 || !event.isPrimary) return;
  const {pointerId,clientX:startX,clientY:startY}=event;
  handle.setPointerCapture(pointerId);
  const table=row.closest<HTMLElement>('.weekly-table-scroll');
  let scroller:HTMLElement|null=sheet.parentElement;
  while(scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY)) scroller=scroller.parentElement;
  const scroll=scroller || document.scrollingElement;
  const ghost=document.createElement('div');
  ghost.className='weekly-drag-preview';
  ghost.textContent=text;
  ghost.dir='rtl';
  ghost.style.cssText='left:0;top:0;width:min(65vw,240px);max-height:84px;overflow:hidden;pointer-events:none';
  let x=startX,y=startY,frame=0,active=false,target:HTMLElement|null=null;
  const controller=new AbortController();
  const opts={signal:controller.signal};
  function hit(){
    const next=document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-week-day]') || null;
    if(next===target) return;
    target?.classList.remove('is-drop-target');
    target=sheet!.contains(next) ? next : null;
    target?.classList.add('is-drop-target');
  }
  function paint(){
    if(!handle.isConnected) return cancel();
    const height=window.visualViewport?.height || innerHeight;
    if(scroll && y>0 && y<height) scroll.scrollTop+=y<115?-9:y>height-125?9:0;
    if(table){
      const box=table.getBoundingClientRect();
      table.scrollLeft+=x<box.left+25?-9:x>box.right-25?9:0;
    }
    hit();
    ghost.style.transform=`translate3d(${Math.max(4,Math.min(innerWidth-ghost.offsetWidth-4,x-55))}px,${y-70}px,0)`;
    frame=requestAnimationFrame(paint);
  }
  function cancel(){
    controller.abort();cancelAnimationFrame(frame);ghost.remove();
    target?.classList.remove('is-drop-target');row?.classList.remove('is-dragging');
    document.body.classList.remove('weekly-dragging-active');
    if(handle.hasPointerCapture(pointerId)) handle.releasePointerCapture(pointerId);
  }
  handle.addEventListener('pointermove',e=>{
    if(e.pointerId!==pointerId) return;
    x=e.clientX;y=e.clientY;
    if(!active && Math.hypot(x-startX,y-startY)>9){
      active=true;document.body.append(ghost);document.body.classList.add('weekly-dragging-active');
      row.classList.add('is-dragging');paint();
    }
  },opts);
  handle.addEventListener('pointerup',e=>{
    if(e.pointerId!==pointerId) return;
    x=e.clientX;y=e.clientY;hit();cancel();
    const toDay=target?.dataset.weekDay,toIndex=Number(target?.dataset.weekRow);
    if(active && toDay && Number.isInteger(toIndex) && (toDay!==source.fromDay || toIndex!==source.fromIndex)) commit({...source,toDay,toIndex});
  },opts);
  handle.addEventListener('pointercancel',cancel,opts);
  handle.addEventListener('lostpointercapture',cancel,opts);
  window.addEventListener('blur',cancel,opts);
  window.addEventListener('keydown',e=>{if(e.key==='Escape') cancel();},opts);
  return cancel;
}
