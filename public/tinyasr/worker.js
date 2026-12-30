import { asset, unzip, CACHE } from './assets.js';
import { Engine, Transcript } from './engine.js';

let engine, loading, session, transcript;
const controller = new AbortController();
async function prepare() {
  let stored = true;
  const files = [];
  // Cache bridges lazily too: a cached model alone cannot boot an offline worker.
  for (const name of ['worker.js', 'assets.js', 'engine.js', 'capture-worklet.js']) {
    const result = await asset(name, controller.signal);
    stored &&= result.cached;
  }
  for (const name of ['tinyasr.wasm', 'silero_vad.onnx.gz.bin', 'fa.tzf.gz.bin']) {
    const result = await asset(name, controller.signal, (received, total) => {
      postMessage({ type: 'progress', name, received, total });
    });
    stored &&= result.cached;
    files.push(result.bytes);
    if (name === 'tinyasr.wasm' && !WebAssembly.validate(result.bytes)) {
      try { await (await caches.open(CACHE)).delete(new URL(name, import.meta.url).href); } catch { /* storage unavailable */ }
      throw new Error('unsupported');
    }
  }
  postMessage({ type: 'loading' });
  const [wasm, vad, model] = files;
  const { instance } = await WebAssembly.instantiate(wasm, { env: { now: () => performance.now() / 1000 } });
  engine = new Engine(instance.exports);
  try {
    engine.load(await unzip(model), await unzip(vad));
  } catch (error) {
    // Do not trap retries on a corrupt but complete cached gzip/model.
    // Memory pressure is not corruption: retain good downloads in that case.
    if (!(error instanceof RangeError) && !(error instanceof WebAssembly.RuntimeError)) {
      try {
        const cache = await caches.open(CACHE);
        for (const name of ['fa.tzf.gz.bin', 'silero_vad.onnx.gz.bin']) await cache.delete(new URL(name, import.meta.url).href);
      } catch { /* storage unavailable */ }
      throw new Error('model');
    }
    throw error;
  }
  return stored;
}

self.onmessage = async ({ data: m }) => {
  try {
    if (m.type === 'prepare') {
      loading ||= prepare();
      const stored = await loading;
      postMessage({ type: 'ready', stored });
    } else if (m.type === 'begin') {
      session = m.id; transcript = new Transcript(); engine.begin();
      postMessage({ type: 'begun', id: session });
    } else if (m.id === session && m.type === 'audio') {
      transcript.apply(engine.push(m.pcm));
      postMessage({ type: 'preview', id: session, text: transcript.text(true) });
      postMessage({ type: 'ack', id: session });
    } else if (m.id === session && m.type === 'finish') {
      transcript.apply(engine.finish());
      postMessage({ type: 'result', id: session, text: transcript.text() });
      session = null; transcript = null;
    }
  } catch (e) {
    postMessage({ type: 'error', id: m.id, code: e instanceof WebAssembly.RuntimeError || e instanceof RangeError ? 'resources' : e.message });
  }
};
