import React, { useEffect, useState } from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';
import { useVoiceInput } from '../../hooks/useVoiceInput';
import { useAudioRecorder } from '../../hooks/useAudioRecorder';
import { isAiKeyConfigured, refineVoiceTranscript } from '../../lib/ai';

interface VoiceMicButtonProps {
  onTranscript: (text: string) => void;
  /** Run browser speech transcripts through AI to fix punctuation and mixed English terms. */
  refine?: boolean;
  className?: string;
  title?: string;
}

export const VoiceMicButton: React.FC<VoiceMicButtonProps> = ({
  onTranscript,
  refine = true,
  className = '',
  title,
}) => {
  const [isRefining, setIsRefining] = useState(false);
  const [error, setError] = useState('');

  const aiReady = isAiKeyConfigured();
  const canRecordAudio =
    aiReady &&
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    !!window.navigator?.mediaDevices?.getUserMedia;

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(''), 5000);
    return () => window.clearTimeout(timer);
  }, [error]);

  const handleSpeechTranscript = async (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    if (!refine || !aiReady) {
      onTranscript(clean);
      return;
    }
    setIsRefining(true);
    try {
      const refined = await refineVoiceTranscript(clean);
      onTranscript((refined || clean).trim());
    } catch {
      onTranscript(clean);
    } finally {
      setIsRefining(false);
    }
  };

  const speech = useVoiceInput({
    onTranscript: handleSpeechTranscript,
    onError: (message) => setError(message),
  });

  const recorder = useAudioRecorder({
    onTranscript: (text) => onTranscript(text.trim()),
    onError: (message) => setError(message),
  });

  const busy = isRefining || recorder.isTranscribing;
  const isListening = canRecordAudio ? recorder.isRecording : speech.isListening;
  const supported = canRecordAudio || speech.isSupported;
  const label = title || (isListening ? 'توقف ضبط صدا' : 'تایپ صوتی');

  const handleClick = () => {
    if (canRecordAudio) {
      if (recorder.isRecording) recorder.stop();
      else void recorder.start();
    } else {
      speech.toggle();
    }
  };

  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={handleClick}
        disabled={busy || !supported}
        className={`w-9 h-9 rounded-xl flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
          isListening
            ? 'bg-rose-500 text-white animate-pulse'
            : 'yar-surface text-[var(--accent-ink)] hover:text-[var(--ink-primary)]'
        } ${className}`}
        title={
          !supported
            ? 'مرورگر از تایپ صوتی پشتیبانی نمی‌کند (Chrome را امتحان کن)'
            : isListening
            ? 'در حال شنیدن… برای پایان و تبدیل به متن کلیک کن'
            : label
        }
        aria-label={label}
      >
        {busy ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : isListening ? (
          <MicOff className="w-4 h-4" />
        ) : (
          <Mic className="w-4 h-4" />
        )}
      </button>

      {error && (
        <span className="absolute bottom-full right-0 mb-1.5 w-56 rounded-xl bg-slate-900/95 text-white text-[10px] leading-relaxed px-2.5 py-1.5 shadow-lg z-20">
          {error}
        </span>
      )}
    </span>
  );
};
