export interface VoiceCapture {
  open: () => Promise<void>;
  stop: (flush?: boolean) => Promise<void>;
}

/** Create/resume the context in the click's user activation (important on iOS).
 * Permission is requested only by open(), after preparation; late grants are released.
 */
export function createVoiceCapture(base: string, chunk: (pcm: Float32Array) => void, failed: () => void): VoiceCapture {
  const ctx = new AudioContext();
  const resumed = ctx.resume();
  void resumed.catch(() => {});
  let closed = false, stopping = false, stream: MediaStream, node: AudioWorkletNode, source: MediaStreamAudioSourceNode;
  let flushed: (() => void) | undefined;
  const release = () => {
    closed = true;
    stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
    source?.disconnect(); node?.disconnect();
    if (node) { node.port.onmessage = null; node.port.close(); }
    void ctx.close().catch(() => {});
  };
  return {
    async open() {
      if (closed) return;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, autoGainControl: true } });
        if (closed) { stream.getTracks().forEach(t => t.stop()); return; }
        await ctx.audioWorklet.addModule(`${base}capture-worklet.js`);
        if (closed) return;
        source = ctx.createMediaStreamSource(stream);
        node = new AudioWorkletNode(ctx, 'yar-dictation');
        node.onprocessorerror = () => { if (!closed && !stopping) failed(); };
        node.port.onmessage = ({ data }) => {
          if (data === 'flushed') flushed?.();
          else if (!closed) chunk(data);
        };
        source.connect(node);
        // A zero-output worklet is still pulled by Safari when connected to destination.
        node.connect(ctx.destination);
        stream.getTracks().forEach(t => { t.onended = () => { if (!stopping && !closed) failed(); }; });
        ctx.onstatechange = () => {
          if (!closed && !stopping && (ctx.state as string) === 'interrupted') failed();
        };
        await resumed;
        if (ctx.state === 'suspended') await ctx.resume();
      } catch (error) { release(); throw error; }
    },
    async stop(flush = false) {
      if (closed) return;
      stopping = true;
      // Stop the microphone immediately, then drain the worklet's short partial chunk.
      stream?.getTracks().forEach(t => { t.onended = null; t.stop(); });
      source?.disconnect();
      if (flush && node) await new Promise<void>(resolve => {
        const timer = setTimeout(resolve, 250);
        flushed = () => { clearTimeout(timer); resolve(); };
        node.port.postMessage('flush');
      });
      release();
    },
  };
}
