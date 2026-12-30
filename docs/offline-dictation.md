# Offline Persian dictation

All three existing microphone buttons (planner, coach draft, mistake question)
use one `VoiceService` and module worker, without SpeechRecognition, Gemini,
API keys, audio uploads or persisted recordings. The coach only receives text
when the user explicitly submits their draft, as before.

First click downloads approximately 37 MiB in total from our own Pages origin.
Nothing in `public/tinyasr` is precached on app installation. The model, WASM
and four small module bridges are cached lazily in the independent
`tinyasr-yar-v1-c2e03f-fa-0b8ad96` cache. The service worker serves the bridges
offline; the worker reads model bytes directly from that cache. Cache denial
does not prevent online use, but displays a warning. Browser storage eviction
or clearing site data requires downloading again. App upgrades preserve this
cache. When changing the engine/model/bridge protocol, update its version in
both `assets.js` and `sw.js`; do not reuse an incompatible cached bridge.

The unmodified pinned WASM/model revisions, licenses and attribution are in
`public/tinyasr/NOTICE.txt`. The extra `.bin` suffix on gzip files prevents
automatic HTTP Content-Encoding decoding. Asset sizes are checked before
caching. Failed or cancelled downloads are retryable; completed files are
reused (an interrupted individual file restarts rather than using HTTP ranges).

Capture uses a mono AudioWorklet, resampled to 16 kHz float PCM. Recognition
runs only in a dedicated single-thread SIMD WASM worker. One session owns the
microphone. A 30-second processing backlog stops capture and drains the queued
audio in batches of up to one second, preserving the draft. A 150-second limit
also finalizes the current dictation. The warm engine is released
after five idle minutes. Commit/replace/partial follow the actual upstream v10
session API; partials are previews only. Final text is delivered once, using a
functional field updater so edits made during recording are preserved.

Stop drains short pending audio then finishes; cancel, target change, navigation,
page hiding or unmount discard text and release microphone/worker immediately.
Late permission grants and stale worker messages cannot mutate another field.
No input is automatically submitted. Manual typing remains available throughout.

Requirements: HTTPS (or localhost), AudioContext/AudioWorklet, module Worker,
WebAssembly SIMD and DecompressionStream. Insufficient memory, denied microphone,
unsupported browsers, interrupted downloads and no speech have Persian feedback.
Older Safari versions may not meet these requirements; physical iOS microphone
behavior and Persian recognition accuracy still require testing on real devices.

Verification: `tests/voiceInput.test.ts` exercises service ownership, bounded
queues, cancellation/stale callbacks, permissions, retry, duplicate results,
field preservation, complete-only caching/quota errors and the real Persian
WASM model with silent PCM. Browser checks use an isolated guest profile and
fake microphone, including persistent-cache offline reload. Synthetic silence
is an API/integration check, not a claim about transcription quality.
