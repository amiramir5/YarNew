import { useCallback, useEffect, useRef, useState } from 'react';

type SpeechRecognitionLike = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: any) => void) | null;
  onerror: ((event: any) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
};

interface UseVoiceInputOptions {
  lang?: string;
  onTranscript?: (text: string) => void;
  onError?: (message: string) => void;
}

function getRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const w = window as any;
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const ERROR_MESSAGES: Record<string, string> = {
  'not-allowed': 'دسترسی به میکروفون داده نشد. از تنظیمات مرورگر اجازه بده.',
  'service-not-allowed': 'سرویس تبدیل گفتار در این مرورگر فعال نیست.',
  'audio-capture': 'میکروفون پیدا نشد. اتصال میکروفون را بررسی کن.',
  network: 'برای تبدیل گفتار به متن، اتصال اینترنت لازم است.',
  'no-speech': 'صدایی شنیده نشد. دوباره امتحان کن.',
  aborted: '',
};

export function useVoiceInput(options: UseVoiceInputOptions = {}) {
  const { lang = 'fa-IR', onTranscript, onError } = options;
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onErrorRef.current = onError;
  }, [onTranscript, onError]);

  useEffect(() => {
    setIsSupported(!!getRecognitionCtor());
    return () => {
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onstart = recognition.onend = null;
        recognition.onresult = recognition.onerror = null;
      }
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    };
  }, []);

  const stop = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setIsListening(false);
    setInterimText('');
  }, []);

  const start = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      onErrorRef.current?.('مرورگر تو از تایپ صوتی پشتیبانی نمی‌کند. از Chrome استفاده کن.');
      return;
    }
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }

    const recognition = new Ctor();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      if (recognitionRef.current !== recognition) return;
      setIsListening(true);
      setInterimText('');
    };

    recognition.onresult = (event: any) => {
      if (recognitionRef.current !== recognition) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = String(result?.[0]?.transcript || '').trim();
        if (!text) continue;
        if (result.isFinal) {
          onTranscriptRef.current?.(text);
        } else {
          interim += `${text} `;
        }
      }
      setInterimText(interim.trim());
    };

    recognition.onerror = (event: any) => {
      if (recognitionRef.current !== recognition) return;
      const code = String(event?.error || '');
      const message = ERROR_MESSAGES[code] ?? 'خطا در تبدیل گفتار به متن. دوباره تلاش کن.';
      if (message) onErrorRef.current?.(message);
      setIsListening(false);
      setInterimText('');
    };

    recognition.onend = () => {
      if (recognitionRef.current !== recognition) return;
      setIsListening(false);
      setInterimText('');
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      onErrorRef.current?.('شروع ضبط صدا ممکن نشد. کمی بعد دوباره تلاش کن.');
    }
  }, [lang]);

  const toggle = useCallback(() => {
    if (isListening) stop();
    else start();
  }, [isListening, start, stop]);

  return { isSupported, isListening, interimText, start, stop, toggle };
}
