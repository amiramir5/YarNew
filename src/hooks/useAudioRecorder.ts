import { useCallback, useEffect, useRef, useState } from 'react';
import { transcribeAudio } from '../lib/ai';

interface UseAudioRecorderOptions {
  onTranscript: (text: string) => void;
  onError?: (message: string) => void;
  maxSeconds?: number;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('read-failed'));
    reader.readAsDataURL(blob);
  });
}

function pickMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  if (typeof MediaRecorder === 'undefined') return '';
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

export function useAudioRecorder(options: UseAudioRecorderOptions) {
  const { onTranscript, onError, maxSeconds = 150 } = options;
  const onTranscriptRef = useRef(onTranscript);
  const onErrorRef = useRef(onError);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);

  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);

  useEffect(() => {
    onTranscriptRef.current = onTranscript;
    onErrorRef.current = onError;
  }, [onTranscript, onError]);

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      try {
        recorderRef.current?.stop();
      } catch {
        // ignore
      }
      cleanupStream();
    };
  }, [cleanupStream]);

  const stop = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    try {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    setIsRecording(false);
  }, []);

  const start = useCallback(async () => {
    if (isRecording || isTranscribing) return;
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      onErrorRef.current?.('ضبط صدا در این مرورگر پشتیبانی نمی‌شود.');
      return;
    }
    if (typeof MediaRecorder === 'undefined') {
      onErrorRef.current?.('ضبط صدا در این مرورگر پشتیبانی نمی‌شود.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = pickMimeType();
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      streamRef.current = stream;
      recorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };

      recorder.onerror = () => {
        onErrorRef.current?.('ضبط صدا قطع شد. دوباره تلاش کن.');
        setIsRecording(false);
        cleanupStream();
      };

      recorder.onstop = async () => {
        setIsRecording(false);
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        chunksRef.current = [];
        cleanupStream();
        if (!blob.size) {
          onErrorRef.current?.('صدایی ضبط نشد. دوباره تلاش کن.');
          return;
        }
        setIsTranscribing(true);
        try {
          const dataUrl = await blobToDataUrl(blob);
          const text = await transcribeAudio(dataUrl, blob.type || 'audio/webm');
          const clean = (text || '').trim();
          if (clean) onTranscriptRef.current(clean);
          else onErrorRef.current?.('متن قابل تشخیصی شنیده نشد.');
        } catch {
          onErrorRef.current?.('تبدیل صدا به متن ناموفق بود. دوباره تلاش کن.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start();
      setIsRecording(true);
      timerRef.current = window.setTimeout(() => stop(), maxSeconds * 1000);
    } catch {
      cleanupStream();
      onErrorRef.current?.('دسترسی به میکروفون ممکن نشد. از تنظیمات مرورگر اجازه بده.');
    }
  }, [cleanupStream, isRecording, isTranscribing, maxSeconds, stop]);

  return { isRecording, isTranscribing, start, stop };
}
