/* YarNew service worker.
 *
 * The precache list is discovered at install time by reading the built
 * index.html, so Vite's hashed bundle names are never hardcoded here. This
 * keeps the first offline launch working after every deploy.
 */
const REQUIRED = [];
const ARTWORK = [];
const SHELL_CACHE = 'yarnew-shell-v5-dev';
const RUNTIME_CACHE = 'yarnew-runtime-v5-dev';
self.addEventListener('message',event=>{
  if(event.data==='activate-update') event.waitUntil(self.skipWaiting());
});
const staticUrls = new Set([...REQUIRED, ...ARTWORK].map(path=>scopeUrl(path)));
const SCHEMA_CACHE_PREFIX = 'yarnew-';

/** Resolve an app-relative path against the SW scope (works under /YarNew/). */
function scopeUrl(path) {
  return new URL(path, self.registration.scope).toString();
}

/**
 * Extract same-origin JS/CSS URLs from index.html. Kept as a standalone
 * function so the extraction logic can be unit tested outside the SW.
 */
function collectAssetUrls(html, base) {
  const urls = [];
  const seen = new Set();
  const re = /(?:src|href)=["']([^"']+)["']/gi;
  let match;
  while ((match = re.exec(html))) {
    const raw = match[1];
    if (!/\.(?:js|css)(?:\?[^"']*)?$/i.test(raw)) continue;
    if (/^(?:data:|blob:)/i.test(raw)) continue;
    if (/^(?:https?:)?\/\//i.test(raw)) continue;
    const absolute = new URL(raw, base).toString();
    if (seen.has(absolute)) continue;
    seen.add(absolute);
    urls.push(absolute);
  }
  return urls;
}

async function cacheUrl(cache, url, signal) {
  try {
    const response = await fetch(url, { cache: 'reload', signal });
    if (response && response.ok) {
      await cache.put(url, response);
      return true;
    }
  } catch {
    // A missing optional asset must not abort the whole install.
  }
  return false;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);

      if(!await cacheUrl(cache,scopeUrl('./index.html'))) throw new Error('Missing index');
      await cacheUrl(cache,scopeUrl('./icons/icon-192.png'));
      const pending = REQUIRED.slice();
      await Promise.all(Array.from({length:10},async()=>{
        while(pending.length){
          const url=scopeUrl(pending.shift());
          if(!await cacheUrl(cache,url) && !await cacheUrl(cache,url)) throw new Error('Offline bundle incomplete');
        }
      }));

      // Read the freshly built HTML and precache the hashed JS/CSS it points
      // to. Without this, the first offline run has no app bundle.
      if (!REQUIRED.length) try {
        const indexUrl = scopeUrl('./index.html');
        const response = await fetch(indexUrl, { cache: 'reload' });
        if (response && response.ok) {
          await cache.put(indexUrl, response.clone());
          const html = await response.text();
          const assets = collectAssetUrls(html, self.registration.scope);
          await Promise.all(assets.map((url) => cacheUrl(cache, url)));
        }
      } catch {
        // Keep whatever shell entry we managed to cache.
      }

      // Both collections must work offline even before the gallery is opened.
      // Keep this list beside the extracted PNGs so the crop tool generates it.
      const manifestUrl = scopeUrl('./companions/dental/precache.json');
      const manifestResponse = await fetch(manifestUrl, { cache: 'reload' });
      if (!manifestResponse.ok) throw new Error('Companion offline manifest is unavailable');
      const companionPaths = await manifestResponse.clone().json();
      if (!Array.isArray(companionPaths) || companionPaths.length !== 22) {
        throw new Error('Expected 22 companion sprites');
      }
      const cachedCompanions = await Promise.all(companionPaths.map((path) => {
        const url = scopeUrl(path);
        if (!url.startsWith(scopeUrl('./companions/dental/')) || !url.endsWith('.png')) {
          throw new Error('Invalid companion sprite path');
        }
        return cacheUrl(cache, url);
      }));
      if (cachedCompanions.some((cached) => !cached)) throw new Error('Companion precache incomplete');
      await cache.put(manifestUrl, manifestResponse.clone());

      // Prime seasonal scenes before first control. Slow or missing artwork
      // must not prevent installation of the study tools.
      if (ARTWORK.length) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
          await Promise.all(ARTWORK.map(path => cacheUrl(cache, scopeUrl(path), controller.signal)));
        } finally {
          clearTimeout(timeout);
        }
      }

      if (!self.registration.active) await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith(SCHEMA_CACHE_PREFIX) && key !== SHELL_CACHE && key !== RUNTIME_CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message',event=>{
  if(event.data==='cache-artwork') event.waitUntil((async()=>{
    const cache=await caches.open(SHELL_CACHE);
    for(const path of ARTWORK){
      const url=scopeUrl(path);
      if(!await cache.match(url)) await cacheUrl(cache,url);
    }
  })());
});

function isDataApi(url) {
  const host = url.hostname;
  if (host.endsWith('.supabase.co') || host.endsWith('.supabase.in')) return true;
  if (host.endsWith('.supabase.com')) return true;
  const path = url.pathname;
  return (
    path.includes('/rest/v1') ||
    path.includes('/auth/v1') ||
    path.includes('/functions/v1') ||
    path.includes('/storage/v1') ||
    path.includes('/realtime/v1') ||
    path.startsWith('/api/') ||
    path.includes('/api/')
  );
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  // TinyASR owns a versioned lazy cache. Never duplicate/prefetch its large assets
  // in the app runtime cache; app upgrades must not remove the offline model.
  if (url.origin === self.location.origin && url.pathname.startsWith(new URL('./tinyasr/', self.registration.scope).pathname)) {
    // Large binaries are managed by assets.js (streaming progress, complete-only writes).
    // Small module scripts must also boot offline, but never fetch them on install.
    if (url.pathname.endsWith('.js')) event.respondWith((async () => {
      let cache, hit;
      try {
        cache = await caches.open('tinyasr-yar-v1-c2e03f-fa-0b8ad96');
        hit = await cache.match(request);
      } catch { /* Private/quota-limited browsing must still work online. */ }
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && cache) try { await cache.put(request, response.clone()); } catch { /* quota */ }
      return response;
    })());
    return;
  }
  // Never cache Supabase, AI proxy or other backend traffic.
  if (isDataApi(url)) return;

  // Cross-origin font/CDN requests are network-only; they are not part of the
  // app shell and caching them would silently break versions.
  if (url.origin !== self.location.origin) return;

  // Safari probes media with a small byte range before starting playback.
  const range = request.headers.get('range');
  if (range && url.pathname.endsWith('.mp3')) {
    event.respondWith((async () => {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range);
      const cached = match && await caches.match(url.href, {ignoreVary:true});
      if (!cached || cached.status !== 200) return fetch(request);
      const blob = await cached.blob();
      const start = Number(match[1]);
      const end = Math.min(Number(match[2] || blob.size - 1), blob.size - 1);
      if (end < start) return new Response(null, {status:416, headers:{'Content-Range':`bytes */${blob.size}`}});
      return new Response(blob.slice(start, end + 1), {status:206, headers:{
        'Content-Type':'audio/mpeg', 'Accept-Ranges':'bytes',
        'Content-Length':String(end - start + 1), 'Content-Range':`bytes ${start}-${end}/${blob.size}`
      }});
    })());
    return;
  }

  const isNavigation = request.mode === 'navigate';
  const acceptsHtml = (request.headers.get('accept') || '').includes('text/html');

  if (isNavigation || acceptsHtml) {
    event.respondWith(
      (async () => {
        const installed = await (await caches.open(SHELL_CACHE)).match(scopeUrl('./index.html'));
        if (installed) return installed;
        try {
          const response = await fetch(request);
          if (response && response.ok) {
            const cache = await caches.open(SHELL_CACHE);
            await cache.put(request, response.clone());
          }
          return response;
        } catch {
          const cache = await caches.open(SHELL_CACHE);
          return (
            (await cache.match(request)) ||
            (await cache.match(scopeUrl('./index.html'))) ||
            (await cache.match(scopeUrl('./'))) ||
            Response.error()
          );
        }
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      if(staticUrls.has(url.href)) {
        const bundled = await (await caches.open(SHELL_CACHE)).match(url.href,{ignoreVary:true});
        if(bundled) return bundled;
      }
      const cache = await caches.open(RUNTIME_CACHE);
      const cached = (await cache.match(request)) || (await caches.match(request));
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && response.status === 200 && response.type === 'basic') {
          await cache.put(request, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(request)) || Response.error();
      }
    })()
  );
});
