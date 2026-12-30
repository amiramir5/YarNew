// Apache-2.0. Adapted/modified from dkaraush/tinyasr web/index.html; see NOTICE.txt.
// The API/arguments below correspond to the pinned upstream include/tinyasr.h (v10).
export class Engine {
  constructor(exports) { this.x = exports; this.model = 0; this.session = 0; }
  str(p) {
    if (!p) return '';
    const bytes = new Uint8Array(this.x.memory.buffer);
    let end = p; while (bytes[end]) end++;
    return new TextDecoder().decode(bytes.subarray(p, end));
  }
  put(bytes) {
    const p = this.x.tinyasr_alloc(bytes.length);
    if (!p) throw new Error('resources');
    new Uint8Array(this.x.memory.buffer).set(bytes, p);
    return p;
  }
  load(model, vad) {
    const a = this.put(new Uint8Array(model)), v = this.put(new Uint8Array(vad));
    const err = this.put(new Uint8Array(512));
    try {
      this.model = this.x.tinyasr_load(a, model.byteLength, v, vad.byteLength, err, 512);
      if (!this.model) throw new Error('model');
    } finally {
      this.x.tinyasr_dealloc(a, model.byteLength);
      this.x.tinyasr_dealloc(v, vad.byteLength);
      this.x.tinyasr_dealloc(err, 512);
    }
  }
  begin() {
    this.cancel();
    const lang = new TextEncoder().encode('fa\0'), l = this.put(lang), e = this.put(new Uint8Array(512));
    try {
      this.session = this.x.tinyasr_session_new(this.model, l, this.x.tinyasr_clock(), 1, 0, e, 512);
      if (!this.session) throw new Error('resources');
    } finally { this.x.tinyasr_dealloc(l, lang.length); this.x.tinyasr_dealloc(e, 512); }
  }
  push(pcm) {
    const p = this.put(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
    try { return JSON.parse(this.str(this.x.tinyasr_session_push(this.session, p, pcm.length)) || '[]'); }
    finally { this.x.tinyasr_dealloc(p, pcm.byteLength); }
  }
  finish() {
    try { return JSON.parse(this.str(this.x.tinyasr_session_finish(this.session)) || '[]'); }
    finally { this.cancel(); }
  }
  cancel() { if (this.session) this.x.tinyasr_session_free(this.session); this.session = 0; }
}

/** commit/replace are session text, partial is preview only, never a field mutation. */
export class Transcript {
  constructor() { this.words = []; this.partial = []; }
  apply(events) {
    for (const e of events) {
      if (e.type === 'commit') { this.words.push(...e.words); this.partial = []; }
      else if (e.type === 'replace') { this.words = e.words; this.partial = []; }
      else if (e.type === 'partial') this.partial = [...e.open, ...e.tail];
    }
  }
  text(preview = false) {
    return (preview ? [...this.words, ...this.partial] : this.words)
      .map((w, i) => `${i && !w.join && !w.text.startsWith('\n') ? ' ' : ''}${w.text}`).join('').trim();
  }
}
