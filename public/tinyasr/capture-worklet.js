// Apache-2.0. Adapted/modified from TinyASR web/index.html (see NOTICE.txt).
// Device-rate mono -> 16 kHz PCM, 80ms chunks. No recording is persisted.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super(); this.r = sampleRate / 16000; this.t = 0; this.p = 0; this.q = 0; this.o = [];
    this.port.onmessage = () => { this.flush(); this.port.postMessage('flushed'); };
  }
  flush() {
    if (!this.o.length) return;
    const pcm = Float32Array.from(this.o); this.o = [];
    this.port.postMessage(pcm, [pcm.buffer]);
  }
  process(inputs) {
    const c = inputs[0]?.[0]; if (!c) return true;
    const n = c.length, x = new Float32Array(n);
    for (let j = 0; j < n; j++) {
      const a = j ? c[j - 1] : this.p, b = c[j], d = j + 1 < n ? c[j + 1] : b;
      x[j] = this.r >= 2 ? (a + b + d) / 3 : b;
    }
    let t = this.t;
    while (t < n - 1) {
      const k = Math.floor(t), f = t - k, a = k < 0 ? this.q : x[k];
      this.o.push(a + (x[k + 1] - a) * f); t += this.r;
    }
    this.t = t - n; this.p = c[n - 1]; this.q = x[n - 1];
    if (this.o.length >= 1280) this.flush();
    return true;
  }
}
registerProcessor('yar-dictation', Capture);
