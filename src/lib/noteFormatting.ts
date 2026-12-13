import type {MistakeCard} from '../types';

export const NOTE_MARKS = ['u', 'accent', 'warm', 'success'] as const;
export type NoteMark = typeof NOTE_MARKS[number];
const MARK_PATTERN = /\[\[(u|accent|warm|success):([^\]]+)\]\]/g;
export function noteSegments(text: string): {text:string;mark?:NoteMark}[] {
  const segments: {text:string;mark?:NoteMark}[] = [];
  let position=0;
  for (const match of text.matchAll(MARK_PATTERN)) {
    if (match.index! > position) segments.push({text:text.slice(position,match.index)});
    segments.push({text:match[2],mark:match[1] as NoteMark});position=match.index!+match[0].length;
  }
  if (position < text.length) segments.push({text:text.slice(position)});
  return segments;
}
export function plainNote(text:string) {return noteSegments(text).map(s => s.text).join('');}
export function markNote(text:string,start:number,end:number,mark:NoteMark) {
  if (start < 0 || end <= start || end > text.length) return text;
  for (const match of text.matchAll(MARK_PATTERN)) {
    if (start < match.index! + match[0].length && end > match.index!) return text;
  }
  const selection=plainNote(text.slice(start,end));
  if (/[\[\]\n]/.test(selection)) return text;
  return `${text.slice(0,start)}[[${mark}:${selection}]]${text.slice(end)}`;
}
export function normalizeNote(text:string) {
  return plainNote(text).replace(/ي/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,c => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[\u064B-\u065F\u200c]/g,'').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
}
/** Conservative local signal; a possible contradiction is never a scientific verdict. */
export function similarNotes(text:string, subject:string, cards:MistakeCard[], excludeId?:string) {
  const normalized=normalizeNote(text);
  if (normalized.length < 8) return [];
  const negation=/(?:نیست|نیستند|نمی|نمیشود|ندارد|ندارند|هرگز|\bnot\b|\bnever\b)/;
  const tokens=(value:string) => new Set(value.split(' ').filter(w => w.length>1 && !['است','هست','در','از','به','که','را','با','و'].includes(w)));
  const left=tokens(normalized);
  return cards.filter(c => !c.deleted_at && c.subject===subject && c.id!==excludeId).map(card => {
    const other=normalizeNote(card.question);const right=tokens(other);
    const overlap=[...left].filter(w => right.has(w)).length;
    const score=normalized===other ? 1 : overlap / Math.max(1,new Set([...left,...right]).size);
    return {card,score,possibleConflict:negation.test(normalized)!==negation.test(other)};
  }).filter(result => result.score >= 0.58).sort((a,b)=>b.score-a.score).slice(0,3);
}
