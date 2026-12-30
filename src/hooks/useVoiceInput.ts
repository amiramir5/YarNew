import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { VoiceService } from '../lib/voiceService';
import { createVoiceCapture } from '../lib/voiceCapture';

const base = `${import.meta.env.BASE_URL}tinyasr/`;
const supported = () => typeof window !== 'undefined' && window.isSecureContext &&
  typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined' && typeof DecompressionStream !== 'undefined' &&
  typeof AudioContext !== 'undefined' && 'audioWorklet' in AudioContext.prototype && !!navigator.mediaDevices?.getUserMedia;
const service = new VoiceService({
  supported,
  worker: () => new Worker(`${base}worker.js`, { type: 'module' }),
  capture: (chunk, failed) => createVoiceCapture(base, chunk, failed),
});

interface Options { onTranscript?: (text: string) => void; targetKey?: string; }
export function useVoiceInput({ onTranscript, targetKey = '' }: Options = {}) {
  const owner = useRef(Symbol('dictation')).current;
  const callback = useRef(onTranscript), target = useRef(targetKey);
  const [error, setError] = useState('');
  const state = useSyncExternalStore(service.subscribe, service.snapshot);
  // A day/form can change without unmounting the button. Cancel before delivery to a new target.
  useLayoutEffect(() => {
    if (target.current !== targetKey) { service.cancel(owner); target.current = targetKey; setError(''); }
    callback.current = onTranscript;
  }, [targetKey, onTranscript, owner]);
  useEffect(() => {
    const cancel = () => service.cancel(owner);
    const hidden = () => { if (document.hidden) cancel(); };
    window.addEventListener('pagehide', cancel);
    document.addEventListener('visibilitychange', hidden);
    return () => { cancel(); window.removeEventListener('pagehide', cancel); document.removeEventListener('visibilitychange', hidden); };
  }, [owner]);
  const mine = state.owner === owner;
  const active = mine && ['preparing', 'permission', 'listening', 'processing'].includes(state.phase);
  const start = useCallback(() => {
    setError('');
    const currentTarget = target.current;
    void service.start(owner, text => { if (target.current === currentTarget) callback.current?.(text); })
      .then(ok => { if (!ok && service.snapshot().owner !== owner) setError('تایپ صوتی دیگری باز است؛ اول آن را متوقف کن.'); });
  }, [owner]);
  const stop = useCallback(() => { void service.stop(owner); }, [owner]);
  const cancel = useCallback(() => service.cancel(owner), [owner]);
  const dismiss = useCallback(() => { service.dismiss(owner); setError(''); }, [owner]);
  return {
    start, stop, cancel, dismiss, isSupported: supported(), isListening: mine && state.phase === 'listening', active,
    phase: mine ? state.phase : 'idle', interimText: mine ? state.preview : '',
    message: error || (mine ? state.message : ''), progress: mine ? state.progress : null,
    stored: state.stored,
  };
}
