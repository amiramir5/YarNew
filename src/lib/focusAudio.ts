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
const trim = {brown: 2.6, rain: 4, stream: 4, birds: 5, wind: 2.8};
export function focusLevel(id: Sound, volume: number) {
  return trim[id] * Math.max(0, Math.min(100, volume)) / 100;
}

type Track = { gain: GainNode; controller: AbortController; source?: AudioBufferSourceNode; ready?: Promise<void> };

export class FocusAudio {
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
        const response = await fetch(`${import.meta.env.BASE_URL}focus/${id}.mp3`, {signal: controller.signal});
        if (!response.ok) throw Error('Audio unavailable');
        buffer = await ctx.decodeAudioData(await response.arrayBuffer());
      }
      if (controller.signal.aborted) return;
      const overlap = Math.min(buffer.sampleRate, Math.floor(buffer.length / 3));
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
