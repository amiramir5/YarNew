import type { VoiceCapture } from './voiceCapture';

export type VoicePhase = 'idle' | 'preparing' | 'permission' | 'listening' | 'processing' | 'done' | 'cancelled' | 'error';
export interface VoiceState {
  owner: symbol | null;
  phase: VoicePhase;
  message: string;
  preview: string;
  progress: number | null;
  stored: boolean;
}
export interface VoiceWorker {
  onmessage: ((e: MessageEvent) => any) | null;
  onerror: ((e: any) => void) | null;
  onmessageerror: ((e: any) => void) | null;
  postMessage: Worker['postMessage'];
  terminate: () => void;
}
interface Dependencies {
  supported: () => boolean;
  worker: () => VoiceWorker;
  capture: (chunk: (pcm: Float32Array) => void, failed: () => void) => VoiceCapture;
}
export function voiceError(error: unknown): string {
  const code = error instanceof Error ? error.name === 'Error' ? error.message : error.name : String(error);
  if (code === 'NotAllowedError' || code === 'SecurityError') return 'اجازهٔ میکروفن داده نشد؛ می‌توانی دستی بنویسی.';
  if (code === 'NotFoundError' || code === 'DevicesNotFoundError') return 'میکروفن پیدا نشد؛ اتصالش را بررسی کن.';
  if (code === 'NotReadableError') return 'میکروفن در دسترس نیست؛ برنامهٔ دیگر را ببند.';
  if (code === 'unsupported') return 'تایپ صوتی آفلاین در این مرورگر پشتیبانی نمی‌شود؛ دستی بنویس.';
  if (code === 'resources' || code === 'RangeError') return 'منابع دستگاه کافی نیست؛ برنامه‌های دیگر را ببند و دوباره بزن.';
  if (code === 'download' || code === 'TypeError' || code === 'TimeoutError') return 'دریافت مدل قطع شد؛ اینترنت را بررسی کن و دوباره بزن.';
  if (code === 'model') return 'مدل باز نشد؛ صفحه را تازه کن و دوباره بزن.';
  if (code === 'capture') return 'ضبط صدا قطع شد؛ دوباره بزن یا دستی بنویس.';
  if (code === 'no-speech') return 'صدای قابل تشخیصی نبود؛ دوباره بگو.';
  return 'تبدیل صدا انجام نشد؛ دوباره بزن یا دستی بنویس.';
}

/** One owner, worker/model and bounded audio queue for the entire app. */
export class VoiceService {
  state: VoiceState = { owner: null, phase: 'idle', message: '', preview: '', progress: null, stored: true };
  private listeners = new Set<() => void>();
  private worker: VoiceWorker | null = null;
  private capture: VoiceCapture | null = null;
  private request: { resolve: (m: any) => void; reject: (e: Error) => void; type: string } | null = null;
  private active: { owner: symbol; id: number; result: (text: string) => void } | null = null;
  private sequence = 0;
  private prepared = false;
  private pending: Float32Array[] = [];
  private samples = 0;
  private inFlight = false;
  private finishSent = false;
  private captureStopped = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  constructor(private deps: Dependencies) {}
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  snapshot = () => this.state;
  private set(patch: Partial<VoiceState>) { this.state = { ...this.state, ...patch }; this.listeners.forEach(fn => fn()); }
  private send(type: string, id?: number) { this.worker?.postMessage({ type, id }); }
  private waitFor(type: string, send: string, id?: number) {
    return new Promise<any>((resolve, reject) => {
      this.request = { type, resolve, reject };
      this.send(send, id);
    });
  }
  private destroy() {
    this.worker?.terminate(); this.worker = null; this.prepared = false;
    this.request?.reject(new Error('cancelled')); this.request = null;
  }
  private release() {
    clearTimeout(this.timer);
    void this.capture?.stop(); this.capture = null;
    this.pending = []; this.samples = 0; this.inFlight = false;
  }
  private fail = (error: unknown) => {
    if (!this.active) return;
    this.active = null; this.release(); this.destroy();
    this.set({ phase: 'error', message: voiceError(error), preview: '', progress: null });
  };
  private received = ({ data: m }: { data: any }) => {
    if (!this.active) return;
    if (m.id !== undefined && m.id !== this.active.id) return;
    if (m.type === 'error') { this.fail(new Error(m.code)); return; }
    if (m.type === 'progress') {
      const message = m.name === 'fa.tzf.gz.bin' ? 'دریافت مدل فارسی · ۳۶ مگابایت' : 'دریافت موتور آفلاین…';
      const progress = m.total ? Math.min(100, Math.round(m.received / m.total * 100)) : null;
      if (message !== this.state.message || progress !== this.state.progress) this.set({ message, progress });
      this.watchdog(90000);
    } else if (m.type === 'loading') {
      this.set({ message: 'بازکردن مدل روی دستگاه…', progress: null }); this.watchdog(90000);
    } else if (m.type === 'preview') {
      if (m.text !== this.state.preview) this.set({ preview: m.text });
    } else if (m.type === 'ack') {
      if (this.state.phase === 'processing') this.watchdog(45000);
      this.inFlight = false; this.drain();
    }
    else if (m.type === 'result') {
      const active = this.active; this.active = null;
      this.release();
      this.set({ phase: m.text.trim() ? 'done' : 'error', message: m.text.trim() ? 'متن اضافه شد؛ قبل از ثبت مرورش کن.' : voiceError(new Error('no-speech')), preview: '' });
      // Drop ownership before invoking a field callback: duplicate/late results are ignored.
      if (m.text.trim()) active.result(m.text.trim());
      this.idleTimer = setTimeout(() => this.destroy(), 5 * 60000);
    }
    if (this.request && this.request.type === m.type) {
      const req = this.request; this.request = null; req.resolve(m);
    }
  };
  private watchdog(ms: number) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.fail(new Error(ms === 90000 ? 'download' : 'resources')), ms);
  }
  async start(owner: symbol, result: (text: string) => void) {
    if (this.active) return false;
    clearTimeout(this.idleTimer);
    const session = { owner, id: ++this.sequence, result };
    this.active = session; this.finishSent = false; this.captureStopped = false;
    this.set({ owner, phase: 'preparing', message: 'آماده‌سازی تایپ صوتی آفلاین…', preview: '', progress: null });
    try {
      if (!this.deps.supported()) throw new Error('unsupported');
      this.capture = this.deps.capture(pcm => {
        if (this.active !== session) return;
        this.samples += pcm.length;
        this.pending.push(pcm); this.drain();
        // A slower phone must not lose the whole draft. Finish at 30s backlog.
        if (this.samples >= 30 * 16000 && this.state.phase === 'listening') {
          void this.stop(owner);
          this.set({ message: 'ضبط متوقف شد؛ در حال تبدیل صدای ضبط‌شده…' });
        }
      }, () => { if (this.active === session) this.fail(new Error('capture')); });
      this.watchdog(90000);
      if (!this.worker) {
        const worker = this.deps.worker();
        this.worker = worker;
        worker.onmessage = e => { if (this.worker === worker) this.received(e); };
        worker.onerror = worker.onmessageerror = () => { if (this.worker === worker) this.fail(new Error('resources')); };
      }
      if (!this.prepared) {
        const ready = await this.waitFor('ready', 'prepare');
        if (this.active !== session) return false;
        this.prepared = true; this.set({ stored: ready.stored });
      }
      await this.waitFor('begun', 'begin', session.id);
      if (this.active !== session) return false;
      clearTimeout(this.timer);
      this.set({ phase: 'permission', message: 'اجازهٔ میکروفن را تأیید کن…', progress: null });
      await this.capture.open();
      if (this.active !== session) return false;
      this.set({ phase: 'listening', message: 'گوش می‌دم…' });
      this.timer = setTimeout(() => this.stop(owner), 150000);
      return true;
    } catch (error) { if (this.active === session) this.fail(error); return false; }
  }
  private drain() {
    if (!this.active || this.inFlight) return;
    if (this.pending.length) {
      const pcm = new Float32Array(Math.min(this.samples, 16000));
      let at = 0;
      while (at < pcm.length) {
        const chunk = this.pending[0], n = Math.min(chunk.length, pcm.length - at);
        pcm.set(chunk.subarray(0,n), at); at += n;
        if (n === chunk.length) this.pending.shift(); else this.pending[0] = chunk.subarray(n);
      }
      this.samples -= pcm.length; this.inFlight = true;
      this.worker?.postMessage({ type: 'audio', id: this.active.id, pcm }, [pcm.buffer]);
    } else if (this.state.phase === 'processing' && this.captureStopped && !this.finishSent) {
      this.finishSent = true; this.send('finish', this.active.id);
    }
  }
  async stop(owner: symbol) {
    const active = this.active;
    if (!active || active.owner !== owner || this.state.phase !== 'listening') return;
    this.set({ phase: 'processing', message: 'تبدیل صدا روی دستگاه…' });
    this.watchdog(45000);
    await this.capture?.stop(true);
    if (this.active !== active) return;
    this.capture = null; this.captureStopped = true; this.drain();
  }
  cancel(owner: symbol) {
    if (this.active?.owner !== owner) return;
    this.active = null; this.release(); this.destroy();
    this.set({ phase: 'cancelled', message: 'لغو شد؛ متنی اضافه نشد.', preview: '', progress: null });
  }
  dismiss(owner: symbol) {
    if (this.active || this.state.owner !== owner) return;
    this.set({ phase: 'idle', message: '', preview: '', progress: null });
  }
}

/** Use with a functional state updater, never a captured pre-recording value. */
export const appendDictation = (current: string, text: string) => `${current}${current && !/\s$/.test(current) ? ' ' : ''}${text.trim()}`;
