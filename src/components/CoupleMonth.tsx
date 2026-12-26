import { useState } from 'react';
import type { Session } from '../types';
import { addDays, faNum, fmtHM, formatPersianDate, jalaliPartsFromIso, normalizeStudyDay } from '../lib/jalali';

interface Props {
  names: string[];
  today: string;
  rows: Session[][];
  seconds: number[];
  tests: number[];
}

export function CoupleMonth({ names, today, rows, seconds, tests }: Props) {
  const [selected, select] = useState<string>();
  const count = jalaliPartsFromIso(today)?.[2] || 1;
  const dates = Array.from({ length: count }, (_, i) => addDays(today, i + 1 - count));
  const members = rows.map((sessions, i) => {
    const daily = Array<number>(count).fill(0);
    daily[count - 1] = seconds[i];
    let totalTests = tests[i];
    for (const row of sessions) {
      if (row.deleted_at) continue;
      const index = dates.indexOf(normalizeStudyDay(row.day));
      if (index < 0 || index === count - 1) continue;
      daily[index] += row.seconds || 0;
      totalTests += (row.correct || 0) + (row.wrong || 0) + (row.blank || 0);
    }
    return { daily, totalTests, total: daily.reduce((a, b) => a + b, 0) };
  });
  const max = Math.max(3600, ...members.flatMap(m => m.daily));
  const index = dates.indexOf(selected || '');
  const day = index < 0 ? count - 1 : index;
  return <section className="editorial-card couple-month" dir="rtl">
    <header><h3>{formatPersianDate(today, 'month-year')}</h3><span>ساعت و دقیقه</span></header>
    <div className="month-members">
      {members.map(({total, totalTests}, i) => <article key={i} className={i ? 'other' : ''}>
        <h4>{names[i]}</h4>
        <span>میانگین روزانه</span>
        <strong dir="ltr">{fmtHM(total / 60 / count)}</strong>
        <div>کل ماه <b dir="ltr">{fmtHM(total / 60)}</b></div>
        <div>تست <b>{faNum(totalTests)}</b></div>
      </article>)}
    </div>
    <header><h4>روند مطالعه</h4><span>{formatPersianDate(dates[day], 'short')}</span></header>
    <div className="month-key" aria-live="polite">
      {members.map((m, i) => <b key={i} className={i ? 'other' : ''}>{names[i]} <bdi dir="ltr">{fmtHM(m.daily[day] / 60)}</bdi></b>)}
    </div>
    <div className="month-scroll">
      <div className="month-bars" style={{minWidth: count * 26}}>
        {dates.map((date, d) => <button type="button" key={date} aria-pressed={day === d}
          aria-label={`روز ${faNum(d+1)}، ${members.map((m, i) => `${names[i]} ${fmtHM(m.daily[d]/60)}`).join('، ')}`}
          onClick={() => select(date)}>
          {members.map((m, i) => <i key={i} className={i ? 'other' : ''}
            style={{height: m.daily[d] ? Math.max(3, 106 * m.daily[d] / max) : 0}} />)}
          <span>{faNum(d+1)}</span>
        </button>)}
      </div>
    </div>
    <footer>تست‌های امروز دو نفر <b>{faNum(tests[0] + tests[1])}</b></footer>
  </section>;
}
