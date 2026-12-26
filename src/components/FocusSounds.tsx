import { useEffect, useRef, useState } from 'react';
import { AudioLines, Bird, ChevronDown, CloudRain, Pause, Play, Waves, Wind } from 'lucide-react';
import { FocusAudio, type Sound } from '../lib/focusAudio';
import { faNum } from '../lib/jalali';

const sounds = [
  ['brown', 'براون نویز', AudioLines], ['rain', 'باران', CloudRain], ['stream', 'جویبار', Waves],
  ['birds', 'پرندگان', Bird], ['wind', 'باد', Wind],
] as const;
const silent = {brown: 0, rain: 0, stream: 0, birds: 0, wind: 0};
const defaults = {...silent, brown: 45};

export function FocusSounds({ inRoom }: { inRoom: boolean }) {
  const engine = useRef<FocusAudio | null>(null);
  const [open, setOpen] = useState(false);
  const [useMixer, setUseMixer] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);
  const revision = useRef(0);
  const [error, setError] = useState('');
  const [mix, setMix] = useState(() => {
    const initial = {...defaults};
    try {
      const saved = JSON.parse(localStorage.getItem('yar.focus.mix') || '{}');
      for (const [id] of sounds) if (Number.isInteger(saved[id])) initial[id] = Math.max(0, Math.min(100, saved[id]));
    } catch {}
    return initial;
  });
  useEffect(() => () => engine.current?.close(), []);
  useEffect(() => { setOpen(false); }, [inRoom]);
  useEffect(() => { try { localStorage.setItem('yar.focus.mix', JSON.stringify(mix)); } catch {} }, [mix]);
  const active = sounds.filter(([id]) => mix[id] > 0);
  if (!inRoom && !playing) return null;

  function update(next: typeof mix, play: boolean, mixer = useMixer) {
    if (play && !Object.values(next).some(Boolean)) play = false;
    const request = ++revision.current;
    setError('');
    setMix(next);
    try {
      if (!engine.current && play) engine.current = new FocusAudio(mixer);
      setPlaying(play);
      setLoading(play);
      let remaining = Object.values(next).filter(Boolean).length;
      void Promise.all(sounds.map(([id, label]) =>
        engine.current?.set(id, play ? next[id] : 0).catch(() => {
          if (revision.current !== request) return;
          setError(`پخش ${label} شروع نشد. روش پخش رو تغییر بده و دوباره امتحان کن.`);
          setMix(prev => ({...prev, [id]: 0}));
          if (--remaining === 0) setPlaying(false);
        })
      )).finally(() => { if (revision.current === request) setLoading(false); });
    } catch { setError('مرورگر از پخش این صداها پشتیبانی نمی‌کند.'); }
  }
  function change(id: Sound, value: number) {
    update({...(playing || !value ? mix : silent), [id]: value}, playing || value > 0);
  }
  return <section className="focus-sounds" aria-label="صدای تمرکز" dir="rtl">
    <div className="flex items-center gap-3">
      <button className="focus-play" type="button" aria-label={playing ? 'توقف صدا' : 'پخش صدا'}
        onClick={() => update(active.length ? mix : defaults, !playing)}>
        {playing ? <Pause size={18}/> : <Play size={18}/>}
      </button>
      <button type="button" className="flex items-center flex-1 gap-2 min-w-0 text-right min-h-11" aria-expanded={open} onClick={() => setOpen(!open)}>
        <strong className="shrink-0">صدای تمرکز</strong>
        <span className="truncate flex-1 text-xs text-[var(--ink-secondary)]">{loading ? 'در حال آماده‌سازی…' : active.map(([,label]) => label).join(' + ') || 'انتخاب صدا'}</span>
        <ChevronDown className={open ? 'rotate-180' : ''} size={17}/>
      </button>
    </div>
    {error && <p role="alert">{error}</p>}
    {open && <div className="focus-mix">
      {sounds.map(([id, label, Icon]) => <div key={id}>
        <button aria-pressed={!loading && playing && mix[id] > 0} type="button" onClick={() => change(id, playing && mix[id] ? 0 : mix[id] || 45)}>
          <Icon size={18}/>{label}
        </button>
        <input aria-label={`بلندی ${label}`} type="range" dir="ltr" min="0" max="100" value={mix[id]} onChange={e => change(id, Number(e.target.value))}/>
        <span>{faNum(mix[id])}٪</span>
      </div>)}
      <label className="flex items-center gap-2 text-xs py-2">
        <input style={{width:18,height:18}} type="checkbox" checked={useMixer} onChange={() => {
          engine.current?.close();
          engine.current = null;
          setUseMixer(!useMixer);
          update(mix, playing, !useMixer);
        }}/>روش پخش جایگزین (کنترل جداگانهٔ صدا در آیفون)
      </label>
      <footer className="flex justify-between gap-3 text-xs text-[var(--ink-secondary)] py-2">
        <span>فقط روی دستگاه خودت پخش می‌شه.</span>
        <a className="underline" target="_blank" rel="noreferrer" href={`${import.meta.env.BASE_URL}focus/credits.txt`}>منابع صدا</a>
      </footer>
    </div>}
  </section>;
}
