export type Sound = 'brown' | 'rain' | 'stream' | 'birds' | 'wind';

/** Leaky integration of white noise: ~6 dB/octave rolloff above 30 Hz.
 * The pole limits subsonic drift; variance compensation keeps device levels consistent. */
export function fillBrown(samples: Float32Array, rate: number, random = Math.random) {
  const pole = Math.exp(-2 * Math.PI * 30 / rate);
  const scale = .065 * Math.sqrt(3 * (1 - pole * pole));
  let value = 0;
  for (let i = 0; i < samples.length; i++) {
    value = pole * value + scale * (random() * 2 - 1);
    samples[i] = value;
  }
}

/** Overlap the tail with the head and begin playback just past the overlap. */
export function blendLoop(samples: Float32Array, overlap: number) {
  const start = samples.length - overlap;
  for (let i = 0; i < overlap; i++) {
    const angle = i / overlap * Math.PI / 2;
    samples[start+i] = samples[start+i] * Math.cos(angle) + samples[i] * Math.sin(angle);
  }
}

// Compensate for the different recording levels before mixing.
const trim = {brown: 2.6, rain: 1, stream: 1, birds: 1, wind: 1};
export function focusLevel(id: Sound, volume: number) {
  return trim[id] * Math.max(0, Math.min(100, volume)) / 100;
}

type Track = { gain: GainNode; controller: AbortController; source?: AudioBufferSourceNode; ready?: Promise<void> };

export function waitForPlayback(audio: HTMLAudioElement, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const initial = audio.currentTime;
    const timer = setTimeout(() => finish(true), 15000);
    function finish(failed = false) {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      audio.removeEventListener('error', fail);
      audio.removeEventListener('timeupdate', check);
      if (failed) reject(Error('Playback stalled'));
      else resolve();
    }
    function check() { if (!audio.paused && audio.currentTime !== initial) finish(); }
    function cancel() { finish(); }
    function fail() { finish(true); }
    signal.addEventListener('abort', cancel);
    audio.addEventListener('error', fail);
    audio.addEventListener('timeupdate', check);
    audio.play().then(check, fail);
  });
}

export class FocusAudio {
  private mixer?: BufferMixer;
  private players = new Map<Sound, {audio: HTMLAudioElement; controller: AbortController; ready: Promise<void>}>();
  constructor(private useMixer = false) {}

  async set(id: Sound, volume: number) {
    if (id === 'brown' || this.useMixer) {
      if (!this.mixer && volume) this.mixer = new BufferMixer();
      return this.mixer?.set(id, volume);
    }
    const current = this.players.get(id);
    if (!volume) return this.stop(id);
    if (current && !current.audio.paused) {
      current.audio.volume = volume / 100;
      return current.ready;
    }
    this.stop(id);
    // Call play within the tap handler so mobile browsers retain user activation.
    const audio = new Audio(`${import.meta.env.BASE_URL}focus/${id}.mp3?v=2`);
    audio.loop = true;
    audio.volume = volume / 100;
    const controller = new AbortController();
    const ready = waitForPlayback(audio, controller.signal).catch(err => {
      if (controller.signal.aborted) return;
      this.stop(id);
      throw err;
    });
    this.players.set(id, {audio, controller, ready});
    return ready;
  }

  private stop(id: Sound) {
    const player = this.players.get(id);
    if (!player) return;
    this.players.delete(id);
    player.controller.abort();
    player.audio.pause();
    player.audio.removeAttribute('src');
    player.audio.load();
  }

  close() {
    for (const id of this.players.keys()) this.stop(id);
    this.mixer?.close();
  }
}

class BufferMixer {
  private ctx = new AudioContext();
  private tracks = new Map<Sound, Track>();
  private output = this.ctx.createDynamicsCompressor();

  constructor() {
    this.output.threshold.value = -10;
    this.output.knee.value = 6;
    this.output.ratio.value = 12;
    this.output.attack.value = .003;
    this.output.release.value = .2;
    this.output.connect(this.ctx.destination);
  }

  async set(id: Sound, volume: number) {
    const ctx = this.ctx;
    const track = this.tracks.get(id);
    const level = focusLevel(id, volume);
    if (track) {
      if (volume === 0) {
        this.tracks.delete(id);
        track.controller.abort();
        track.source?.stop(ctx.currentTime + .3);
      }
      track.gain.gain.setTargetAtTime(level, ctx.currentTime, .045);
      if (volume && ctx.state !== 'running') await ctx.resume();
      return volume ? track.ready : undefined;
    }
    if (!volume) return;
    const gain = ctx.createGain();
    const controller = new AbortController();
    const next: Track = {gain, controller};
    this.tracks.set(id, next);
    gain.gain.value = level;
    next.ready = this.start(id, next);
    return next.ready;
  }

  private async start(id: Sound, next: Track) {
    const ctx = this.ctx;
    const {controller, gain} = next;
    try {
      await ctx.resume();
      let buffer: AudioBuffer;
      if (id === 'brown') {
        buffer = ctx.createBuffer(1, ctx.sampleRate * 16, ctx.sampleRate);
        fillBrown(buffer.getChannelData(0), ctx.sampleRate);
      } else {
        const response = await fetch(`${import.meta.env.BASE_URL}focus/${id}.mp3?v=2`, {signal: controller.signal});
        if (!response.ok) throw Error('Audio unavailable');
        buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      }
      if (controller.signal.aborted) return;
      const overlap = id === 'brown' ? buffer.sampleRate : 0;
      for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
        blendLoop(buffer.getChannelData(channel), overlap);
      }
      const source = ctx.createBufferSource();
      next.source = source;
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = overlap / buffer.sampleRate;
      const fade = ctx.createGain();
      fade.gain.setValueAtTime(0, ctx.currentTime);
      fade.gain.linearRampToValueAtTime(1, ctx.currentTime + .35);
      source.connect(fade).connect(gain).connect(this.output);
      source.onended = () => { source.disconnect(); fade.disconnect(); gain.disconnect(); };
      source.start(0, source.loopStart);
    } catch (err) {
      if (controller.signal.aborted) return;
      this.tracks.delete(id);
      throw err;
    }
  }

  close() {
    for (const track of this.tracks.values()) track.controller.abort();
    this.tracks.clear();
    void this.ctx.close();
  }
}
