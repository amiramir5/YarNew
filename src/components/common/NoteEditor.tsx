import React, {useLayoutEffect, useRef} from 'react';
import {noteSegments, NoteMark, NOTE_MARKS} from '../../lib/noteFormatting';

const markStyle: Record<NoteMark,string> = {u:'text-decoration:underline;text-underline-offset:4px',accent:'color:var(--accent-ink)',warm:'color:var(--note-warm, #b45309)',success:'color:var(--note-success, #047857)'};
/** Serialize only text and our own marks; pasted HTML is never stored or rendered. */
function serialize(node: Node, inherited?: NoteMark): string {
  if(node.nodeType === Node.TEXT_NODE) {
    const text=node.textContent || '';
    return inherited && text && !/[\[\]\n]/.test(text) ? `[[${inherited}:${text}]]` : text;
  }
  if(node instanceof HTMLBRElement) return '\n';
  const own=node instanceof HTMLElement ? node.dataset.noteMark as NoteMark : undefined;
  const mark=NOTE_MARKS.includes(own!) ? own : inherited;
  const text=Array.from(node.childNodes).map(child=>serialize(child,mark)).join('');
  return node instanceof HTMLElement && /^(DIV|P)$/.test(node.tagName) && node.nextSibling ? `${text}\n` : text;
}
export function NoteEditor({value,onChange}: {value:string;onChange:(value:string)=>void}) {
  const ref=useRef<HTMLDivElement>(null);
  const lastValue=useRef<string | null>(null);
  const selected=useRef<Range | null>(null);
  useLayoutEffect(()=>{
    if(!ref.current || lastValue.current===value) return;
    const fragment=document.createDocumentFragment();
    for(const segment of noteSegments(value)) {
      if(!segment.mark) fragment.append(document.createTextNode(segment.text));
      else {const span=document.createElement('span');span.dataset.noteMark=segment.mark;span.style.cssText=markStyle[segment.mark];span.textContent=segment.text;fragment.append(span);}
    }
    ref.current.replaceChildren(fragment);lastValue.current=value;
  },[value]);
  const save=()=>{if(!ref.current)return;const next=Array.from(ref.current.childNodes).map(node=>serialize(node)).join('');lastValue.current=next;onChange(next);};
  const remember=()=>{const selection=window.getSelection();if(selection?.rangeCount && ref.current?.contains(selection.anchorNode) && ref.current.contains(selection.focusNode)) selected.current=selection.getRangeAt(0).cloneRange();};
  const format=(mark:NoteMark)=>{
    const range=selected.current;
    if(!range || range.collapsed || !ref.current?.contains(range.commonAncestorContainer)) return;
    const span=document.createElement('span');span.dataset.noteMark=mark;span.style.cssText=markStyle[mark];span.append(range.extractContents());range.insertNode(span);
    const selection=window.getSelection();selection?.removeAllRanges();range.selectNodeContents(span);selection?.addRange(range);selected.current=range.cloneRange();save();
  };
  return <div className="space-y-2">
    <div className="flex flex-wrap gap-2" role="group" aria-label="قالب‌بندی متن انتخاب‌شده">{([{mark:'u',label:'زیرخط'},{mark:'accent',label:'رنگ اصلی'},{mark:'warm',label:'تأکید گرم'},{mark:'success',label:'تأکید سبز'}] as {mark:NoteMark;label:string}[]).map(({mark,label})=><button key={mark} type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>format(mark)} className="yar-surface px-3 py-3 rounded-xl text-xs font-bold cursor-pointer">{label}</button>)}</div>
    <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label="متن نکتهٔ لایتنر" data-placeholder="نکته را بنویس؛ سپس واژه‌ای را انتخاب کن و قالب بده." onInput={save} onKeyUp={remember} onMouseUp={remember} onTouchEnd={remember} onBlur={remember} onPaste={e=>{e.preventDefault();const text=e.clipboardData.getData('text/plain');const selection=window.getSelection();if(!selection?.rangeCount)return;const range=selection.getRangeAt(0);if(!ref.current?.contains(range.commonAncestorContainer))return;range.deleteContents();const node=document.createTextNode(text);range.insertNode(node);range.setStartAfter(node);range.collapse(true);selection.removeAllRanges();selection.addRange(range);save();}} className="note-rich-editor w-full min-h-36 whitespace-pre-wrap break-words rounded-xl p-3 border border-[var(--border-hairline)] bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-sm leading-7 focus-visible:outline-2 focus-visible:outline-[var(--accent)]" />
  </div>;
}
