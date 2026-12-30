import React, { useId } from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';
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
  const label = voice.isListening ? 'توقف و تبدیل به متن' : busy ? 'لغو تایپ صوتی' : title || 'تایپ صوتی آفلاین';
  return (
    <span className="relative inline-flex shrink-0">
      <button type="button" aria-label={label} aria-pressed={voice.active} aria-describedby={voice.message ? id : undefined}
        onClick={() => voice.isListening ? voice.stop() : voice.active ? voice.cancel() : voice.start()}
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer ${
          voice.isListening ? 'bg-rose-500 text-white' : 'yar-surface text-[var(--accent-ink)] hover:text-[var(--ink-primary)]'
        } ${className}`} title={label}>
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : voice.isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>
      {voice.message && <span id={id} className="voice-status" role="status" aria-live="polite" dir="rtl">
        <span>{voice.message}</span>
        {voice.progress !== null && <progress className="block w-full mt-1" value={voice.progress} max={100} aria-label="دریافت مدل فارسی" />}
        {voice.interimText && <span className="block opacity-75 mt-1">پیش‌نویس: {voice.interimText}</span>}
        {voice.active && <button type="button" className="underline min-h-9 px-2" onClick={voice.cancel}>لغو</button>}
        {!voice.active && <button type="button" className="underline min-h-9 px-2" onClick={voice.dismiss}>بستن</button>}
        {!voice.stored && <span className="block mt-1">ذخیرهٔ آفلاین ممکن نشد؛ فضای مرورگر را بررسی کن.</span>}
        <a className="block underline mt-1" href={`${import.meta.env.BASE_URL}tinyasr/NOTICE.txt`} target="_blank" rel="noreferrer">TinyASR · پردازش محلی · مجوزها</a>
      </span>}
    </span>
  );
};
