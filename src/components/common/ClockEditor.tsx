import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { toLatinDigits } from '../../lib/chapterPosition';
import { faNum } from '../../lib/jalali';

// Keep the raw digits while editing; validation belongs to the containing form.
export function ClockEditor({label, value, change}: {label:string; value:string; change:(time:string)=>void}) {
  const parts = value.split(':');
  return <div className="clock-editor" dir="ltr" role="group" aria-label={label}>
    {parts.map((part,index) => {
      const unit = index ? 'دقیقه' : 'ساعت';
      const limit = index ? 60 : 24;
      const set = (next:string) => change(index ? `${parts[0]}:${next}` : `${next}:${parts[1]}`);
      const step = (by:number) => set(String((Number(part) + limit + by) % limit).padStart(2,'0'));
      return <React.Fragment key={unit}>
        {index === 1 && <b aria-hidden="true">:</b>}
        <div>
          <button type="button" aria-label={`افزایش ${unit} ${label}`} onClick={()=>step(index ? 5 : 1)}><ChevronUp size={19}/></button>
          <input aria-label={`${unit} ${label}`} inputMode="numeric" autoComplete="off" maxLength={2}
            value={faNum(part)} onFocus={e=>e.currentTarget.select()} onClick={e=>e.currentTarget.select()}
            onChange={e=>set(toLatinDigits(e.target.value).replace(/\D/g,'').slice(0,2))}
            onBlur={()=>{if(part.length===1)set(part.padStart(2,'0'));}}
            onKeyDown={e=>{if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(e.key==='ArrowUp'?1:-1);}}}/>
          <button type="button" aria-label={`کاهش ${unit} ${label}`} onClick={()=>step(index ? -5 : -1)}><ChevronDown size={19}/></button>
        </div>
      </React.Fragment>;
    })}
  </div>;
}
