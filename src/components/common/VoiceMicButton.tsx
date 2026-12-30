import React, { useId } from 'react';
import { Mic, Square, Loader2, X, Info } from 'lucide-react';
import { createPortal } from 'react-dom';
import { faNum } from '../../lib/jalali';
import { useVoiceInput } from '../../hooks/useVoiceInput';

interface VoiceMicButtonProps {
  onTranscript: (text: string) => void;
  targetKey?: string;
  className?: string;
  title?: string;
}
export const VoiceMicButton: React.FC<VoiceMicButtonProps> = ({ onTranscript, targetKey, className = '', title }) => {
  const voice = useVoiceInput({ onTranscript, targetKey });
  const id = useId();
  const busy = voice.active && !voice.isListening;
  const anchor = React.useRef<HTMLButtonElement>(null);
  const panel = React.useRef<HTMLDivElement>(null);
  const visible = !!voice.message && voice.phase !== 'cancelled' && (voice.phase !== 'done' || !voice.stored);
  React.useLayoutEffect(()=>{
    const box=panel.current, button=anchor.current;
    if(!visible || !box || !button) return;
    const viewport=window.visualViewport;
    const position=()=>{
      const rect=button.getBoundingClientRect();
      const top=(viewport?.offsetTop || 0)+10, bottom=top+(viewport?.height || innerHeight)-20;
      const y=rect.top-box.offsetHeight-8;
      box.style.top=`${Math.max(top,Math.min(bottom-box.offsetHeight,y>=top?y:rect.bottom+8))}px`;
      box.style.left=`${Math.max(12,Math.min(innerWidth-box.offsetWidth-12,rect.left+rect.width/2-box.offsetWidth/2))}px`;
    };
    const observer=new ResizeObserver(position); observer.observe(box); position();
    window.addEventListener('scroll',position,true); window.addEventListener('resize',position);
    viewport?.addEventListener('resize',position); viewport?.addEventListener('scroll',position);
    return ()=>{observer.disconnect();window.removeEventListener('scroll',position,true);window.removeEventListener('resize',position);
      viewport?.removeEventListener('resize',position); viewport?.removeEventListener('scroll',position);};
  },[visible]);
  React.useEffect(()=>{const p=panel.current?.querySelector('p');if(p)p.scrollTop=p.scrollHeight;},[voice.interimText]);
  const label = voice.isListening ? 'توقف و تبدیل به متن' : busy ? 'لغو تایپ صوتی' : title || 'تایپ صوتی آفلاین';
  return (
    <span className="relative inline-flex shrink-0">
      <button ref={anchor} type="button" aria-label={label} aria-pressed={voice.active} aria-describedby={visible ? id : undefined}
        onClick={() => voice.isListening ? voice.stop() : voice.active ? voice.cancel() : voice.start()}
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
          voice.isListening ? 'bg-rose-500 text-white' : 'yar-surface text-[var(--accent-ink)] hover:text-[var(--ink-primary)]'
        } ${className}`} title={label}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : voice.isListening ? <Square size={14} fill="currentColor" /> : <Mic size={18} />}
      </button>
      {visible && createPortal(<div ref={panel} className="voice-status" dir="rtl">
        <div className="flex items-center gap-1">
          {voice.isListening && <span className="size-2 rounded-full bg-rose-500 me-1"/>}
          <span id={id} role="status" className="flex-1 font-bold">{voice.message} {voice.progress !== null && `${faNum(voice.progress)}٪`}</span>
          {voice.isListening && <button type="button" className="voice-accept" onClick={voice.stop}>پایان</button>}
          {!voice.active && voice.isSupported && voice.phase==='error' && <button type="button" className="voice-accept" onClick={voice.start}>تلاش دوباره</button>}
          <a className="voice-icon" aria-label="دربارهٔ پردازش محلی و مجوز TinyASR" href={`${import.meta.env.BASE_URL}tinyasr/NOTICE.txt`} target="_blank" rel="noreferrer"><Info size={16}/></a>
          <button type="button" className="voice-icon" aria-label={voice.active?'لغو':'بستن'} onClick={voice.active?voice.cancel:voice.dismiss}><X size={18}/></button>
        </div>
        {voice.progress !== null && <progress className="block w-full mt-1" value={voice.progress} max={100} aria-label="دریافت مدل فارسی" />}
        {voice.interimText && <p>{voice.interimText}</p>}
        {!voice.stored && <span>ذخیرهٔ آفلاین ممکن نشد؛ فضای مرورگر را بررسی کن.</span>}
      </div>,document.body)}
    </span>
  );
};
