// Compatibility entry point: dictation has one offline implementation, never a cloud fallback.
import { useVoiceInput } from './useVoiceInput';
export function useAudioRecorder(options: { onTranscript: (text: string) => void; targetKey?: string }) {
  const voice = useVoiceInput(options);
  return { ...voice, isRecording: voice.isListening, isTranscribing: voice.phase === 'processing' };
}
