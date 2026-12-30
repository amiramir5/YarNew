// YarNew TinyASR assets. Versioned independently of app releases; no startup prefetch.
export const CACHE = 'tinyasr-yar-v1-c2e03f-fa-0b8ad96';
export const FILES = {
  'tinyasr.wasm': 885977,
  // .bin avoids hosts treating the stored gzip bytes as HTTP Content-Encoding.
  'silero_vad.onnx.gz.bin': 1936861,
  'fa.tzf.gz.bin': 35815690,
};

/** Cache only complete responses; cancellation/network/quota errors remain retryable. */
export async function asset(name, signal, progress = (_received, _total) => {}, storage = globalThis.caches, get = globalThis.fetch) {
  const url = new URL(name, import.meta.url).href;
  let cache;
  try { cache = await storage?.open(CACHE); } catch { /* private mode: online-only until storage works */ }
  let hit;
  try { hit = await cache?.match(url); } catch { /* storage can become unavailable */ }
  if (hit) {
    const bytes = await hit.arrayBuffer();
    if (!FILES[name] || bytes.byteLength === FILES[name]) return { bytes, cached: true };
    await cache.delete(url);
  }
  const response = await get(url, { signal, cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('download');
  const total = FILES[name] || 0;
  const reader = response.body.getReader(), chunks = [];
  let received = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
      chunks.push(value); received += value.byteLength;
      progress(received, total);
    }
  } catch (error) { await reader.cancel().catch(() => {}); throw error; }
  if (signal.aborted) throw new DOMException('Cancelled', 'AbortError');
  if (total && received !== total) throw new Error('download');
  const blob = new Blob(chunks);
  let cached = false;
  if (cache) try {
    await cache.put(url, new Response(blob, { headers: { 'content-type': name.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' } }));
    cached = true;
  } catch { /* Inference is still usable; tell the user that offline storage failed. */ }
  return { bytes: await blob.arrayBuffer(), cached };
}

export async function unzip(bytes) {
  return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
