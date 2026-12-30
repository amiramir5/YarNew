import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { VoiceService, appendDictation, voiceError, type VoiceWorker } from '../src/lib/voiceService';
import { toggleDayOff } from '../src/lib/calendarDays';
import { createVoiceCapture } from '../src/lib/voiceCapture';
// These are the production worker modules, not a separate mock implementation.
import { Engine, Transcript } from '../public/tinyasr/engine.js';
import { asset, CACHE } from '../public/tinyasr/assets.js';

function harness() {
  const workers: any[] = [], captures: any[] = [];
  let permissionError: Error | undefined;
  const service = new VoiceService({
    supported: () => true,
    worker: () => {
      const worker: any = { onmessage: null, terminated: false, sent: [],
        emit(data: any) { this.onmessage?.({ data }); },
        terminate() { this.terminated = true; },
        postMessage(m: any) {
          this.sent.push(m);
          if (m.type === 'prepare') queueMicrotask(() => this.emit({ type: 'ready', stored: true }));
          if (m.type === 'begin') queueMicrotask(() => this.emit({ type: 'begun', id: m.id }));
        },
      };
      workers.push(worker); return worker as VoiceWorker;
    },
    capture: (chunk, failed) => {
      const capture = { chunk, failed, stops: 0, opened: false,
        async open() { if (permissionError) throw permissionError; this.opened = true; },
        async stop() { this.stops++; },
      };
      captures.push(capture); return capture;
    },
  });
  return { service, workers, captures, deny() { permissionError = new DOMException('denied', 'NotAllowedError'); } };
}

describe('Offline voice ownership and field safety', () => {
  it('releases a microphone permission grant that arrives after cancellation', async () => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext');
    let grant!: (stream: any) => void, stopped = 0, closed = 0;
    const oldNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    class FakeContext {
      resume() { return Promise.resolve(); }
      close() { closed++; return Promise.resolve(); }
    }
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: FakeContext });
    Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { mediaDevices: { getUserMedia: () => new Promise(resolve => { grant = resolve; }) } } });
    try {
      const capture = createVoiceCapture('./', () => assert.fail('late audio'), () => assert.fail('late failure'));
      const opening = capture.open(); await capture.stop();
      grant({ getTracks: () => [{ stop: () => { stopped++; } }] }); await opening;
      assert.equal(stopped, 1); assert.equal(closed, 1);
    } finally {
      if (previous) Object.defineProperty(globalThis, 'AudioContext', previous); else Reflect.deleteProperty(globalThis, 'AudioContext');
      if (oldNavigator) Object.defineProperty(globalThis, 'navigator', oldNavigator); else Reflect.deleteProperty(globalThis, 'navigator');
    }
  });
  it('reserves one microphone, batches PCM, drains before final and delivers exactly once', async () => {
    const h = harness(), a = Symbol(), b = Symbol(); let text = 'متن قبلی';
    await h.service.start(a, value => { text = appendDictation(text, value); });
    assert.equal(await h.service.start(b, () => assert.fail('second owner')), false);
    assert.equal(h.workers.length, 1); assert.equal(h.captures.length, 1);
    text += ' و اصلاح دستی';
    h.captures[0].chunk(new Float32Array(1280));
    h.captures[0].chunk(new Float32Array(1280));
    const worker = h.workers[0];
    worker.emit({ type: 'preview', id: 1, text: 'پیش‌نویس' });
    assert.equal(text, 'متن قبلی و اصلاح دستی');
    await h.service.stop(a);
    assert.equal(worker.sent.some((m: any) => m.type === 'finish'), false);
    worker.emit({ type: 'ack', id: 1 }); worker.emit({ type: 'ack', id: 1 });
    assert.equal(worker.sent.filter((m: any) => m.type === 'finish').length, 1);
    worker.emit({ type: 'result', id: 1, text: ' زیست فصل سه ' });
    worker.emit({ type: 'result', id: 1, text: 'تکراری' });
    assert.equal(text, 'متن قبلی و اصلاح دستی زیست فصل سه');
    await h.service.start(a, () => {});
    assert.equal(h.workers.length, 1, 'warm model is reused');
    h.service.cancel(a);
  });

  it('cancels download/navigation and ignores stale workers, results and capture failures', async () => {
    const h = harness(), a = Symbol(), b = Symbol();
    const starting = h.service.start(a, () => assert.fail('cancelled transcript'));
    h.service.cancel(a); await starting;
    assert.equal(h.captures[0].stops, 1); assert.equal(h.workers[0].terminated, true);
    await h.service.start(b, () => {});
    h.workers[0].emit({ type: 'error', code: 'download' }); h.captures[0].failed();
    h.workers[0].emit({ type: 'result', id: 1, text: 'دیررس' });
    assert.equal(h.service.snapshot().phase, 'listening');
    h.service.cancel(b);
    assert.equal(h.service.snapshot().preview, '');
  });

  it('handles denied permission, retry, no speech and supported error messages without changing text', async () => {
    const h = harness(), owner = Symbol(); h.deny();
    assert.equal(await h.service.start(owner, () => assert.fail()), false);
    assert.match(h.service.snapshot().message, /اجازه/);
    assert.ok(h.captures[0].stops > 0);
    const retry = harness(); await retry.service.start(owner, () => assert.fail());
    await retry.service.stop(owner);
    retry.workers[0].emit({ type: 'result', id: 1, text: '' });
    assert.equal(retry.service.snapshot().phase, 'error');
    // Release warm worker's idle timer before exiting the test.
    await retry.service.start(owner, () => {}); retry.service.cancel(owner);
    assert.match(voiceError(new Error('unsupported')), /دستی/);
    assert.match(voiceError(new Error('download')), /دوباره/);
    assert.equal(appendDictation('متن\n', ' اضافه '), 'متن\nاضافه');
  });

  it('drains slow-worker audio without losing the whole draft on overload', async () => {
    const h = harness(), owner = Symbol(); let result=''; await h.service.start(owner, text => {result=text;});
    h.captures[0].chunk(new Float32Array(16000));
    h.captures[0].chunk(new Float32Array(80001));
    assert.equal(h.service.snapshot().phase, 'listening');
    h.captures[0].chunk(new Float32Array(399999));
    await Promise.resolve();
    assert.equal(h.service.snapshot().phase, 'processing');
    assert.ok(h.captures[0].stops > 0);
    for(let i=0;i<31;i++) h.workers[0].emit({type:'ack',id:1});
    assert.equal(h.workers[0].sent.at(-1).type,'finish');
    h.workers[0].emit({type:'result',id:1,text:'متن کامل'});
    assert.equal(result,'متن کامل');
    await h.service.start(owner,()=>{}); h.service.cancel(owner);
  });
});

describe('Actual TinyASR engine and lazy offline assets', () => {
  it('loads the shipped Persian model into the real WASM API and finishes silence', async () => {
    const { instance } = await WebAssembly.instantiate(fs.readFileSync('public/tinyasr/tinyasr.wasm'), { env: { now: () => performance.now() / 1000 } });
    const engine = new Engine(instance.exports);
    engine.load(gunzipSync(fs.readFileSync('public/tinyasr/fa.tzf.gz.bin')), gunzipSync(fs.readFileSync('public/tinyasr/silero_vad.onnx.gz.bin')));
    engine.begin();
    const transcript = new Transcript();
    transcript.apply(engine.push(new Float32Array(16000))); transcript.apply(engine.finish());
    assert.equal(transcript.text(), '');
  });

  it('keeps partial/replace events separate and handles replacement without duplicate words', () => {
    const t = new Transcript();
    t.apply([{ type: 'partial', open: [{ text: 'پیش‌نویس' }], tail: [] }]);
    assert.equal(t.text(), ''); assert.equal(t.text(true), 'پیش‌نویس');
    t.apply([{ type: 'commit', words: [{ text: 'زیست' }] }]);
    t.apply([{ type: 'replace', words: [{ text: 'زیست' }, { text: 'سه' }] }]);
    assert.equal(t.text(), 'زیست سه');
  });

  it('caches complete downloads, reports progress and works without network after caching', async () => {
    const entries = new Map<string, Response>(); let gets = 0, progress = 0;
    const cache = { match: async (url: string) => entries.get(url)?.clone(), put: async (url: string, response: Response) => { entries.set(url, response); } };
    const storage = { open: async (name: string) => { assert.equal(name, CACHE); return cache; } } as unknown as CacheStorage;
    const get = async () => { gets++; return new Response(new Uint8Array([1, 2, 3])); };
    const first = await asset('test.bin', new AbortController().signal, (n: number) => { progress = n; }, storage, get);
    assert.equal(first.cached, true); assert.equal(progress, 3);
    const offline = await asset('test.bin', new AbortController().signal, () => {}, storage, async () => { throw Error('offline'); });
    assert.equal(offline.bytes.byteLength, 3); assert.equal(gets, 1);
  });

  it('never caches incomplete/aborted assets; quota errors leave online typing usable', async () => {
    let writes = 0;
    const cache = { match: async () => undefined, put: async () => { writes++; throw Error('quota'); } };
    const storage = { open: async () => cache } as unknown as CacheStorage;
    await assert.rejects(asset('tinyasr.wasm', new AbortController().signal, () => {}, storage, async () => new Response('truncated')), /download/);
    assert.equal(writes, 0);
    const controller = new AbortController(); controller.abort();
    await assert.rejects(asset('test', controller.signal, () => {}, storage, async () => new Response('data')), /Cancelled/);
    assert.equal(writes, 0);
    const result = await asset('test', new AbortController().signal, () => {}, storage, async () => new Response('data'));
    assert.equal(result.cached, false); assert.equal(result.bytes.byteLength, 4);
  });

  it('uses offline dictation at all three existing buttons, with functional append and target cancellation', () => {
    for (const name of ['PlanView', 'AIView', 'MistakesView']) {
      const source = fs.readFileSync(`src/components/views/${name}.tsx`, 'utf8');
      assert.match(source, /appendDictation\(prev, text\)/); assert.match(source, /targetKey=/);
    }
    const hook = fs.readFileSync('src/hooks/useVoiceInput.ts', 'utf8');
    assert.match(hook, /pagehide/); assert.match(hook, /visibilitychange/); assert.match(hook, /service.cancel\(owner\)/);
    for (const file of ['src/components/common/VoiceMicButton.tsx', 'src/hooks/useVoiceInput.ts', 'src/hooks/useAudioRecorder.ts']) {
      assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /transcribeAudio|refineVoiceTranscript|SpeechRecognition|isAiKeyConfigured/);
    }
    assert.match(fs.readFileSync('public/sw.js', 'utf8'), /tinyasr-yar-v1-c2e03f-fa-0b8ad96/);
  });
});

describe('Calendar day-off behavior', () => {
  it('adds/removes in one action and deduplicates legacy timestamp formats', () => {
    const off = toggleDayOff([], '2026-12-26'); assert.deepEqual(off, ['2026-12-26']);
    assert.deepEqual(toggleDayOff(off, '2026-12-26'), []);
    assert.deepEqual(toggleDayOff(['2026-12-26T12:00:00Z', '2026-12-26', '2026-12-27'], '2026-12-26'), ['2026-12-27']);
    const source = fs.readFileSync('src/components/planner/PersianCalendar.tsx', 'utf8');
    assert.match(source, /onToggleDayOff\(selectedDate\)/);
  });
});
