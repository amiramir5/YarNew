import React from 'react';
import type {ProgressEntry,Session} from '../../types';
import {chapterCoverage} from '../../lib/chapterCoverage';
import {getSubject} from '../../lib/constants';
import {faNum} from '../../lib/jalali';
export function ChapterCoverage({entries,sessions,day}:{entries:ProgressEntry[];sessions:Session[];day:string}) {
  const rows=chapterCoverage(entries,sessions,day);
  return <section className="editorial-card p-4 space-y-3"><h2 className="font-bold text-sm">نقشهٔ فصل‌ها</h2><p className="text-xs text-[var(--ink-muted)] leading-6">برآورد بر اساس آخرین فصل ثبت‌شده و ترتیب کتاب؛ فصل جاری کامل فرض نمی‌شود و این عدد، تسلط یا تأیید مطالعهٔ تمام فصل‌های قبلی نیست.</p><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{rows.map(row=><article key={`${row.subject}-${row.grade}`} className="yar-surface p-3 rounded-xl space-y-2"><div className="flex justify-between text-xs font-bold"><span>{getSubject(row.subject).name} · {row.grade}</span><span>{row.known?`${faNum(row.percent)}٪`:'ثبت نشده'}</span></div><p className="text-xs leading-6">{row.chapter || 'هنوز فصلی ثبت نکرده‌ای'}</p>{row.note && <p className="text-xs text-[var(--ink-muted)] line-clamp-2">{row.note}</p>}<div className="h-1.5 rounded-full bg-[var(--border-hairline)] overflow-hidden"><div className="h-full bg-[var(--accent)]" style={{width:`${row.percent}%`}}/></div><p className="text-[11px] text-[var(--ink-muted)]">{faNum(row.remaining)} از {faNum(row.total)} فصل، با احتساب فصل جاری</p></article>)}</div></section>;
}
