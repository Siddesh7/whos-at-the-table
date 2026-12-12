/* Client side of the accent judge: records the mic and asks the server (/api/judge) for a verdict.
   The models (CommonAccent ECAPA + Whisper) run on the server, so players download nothing. */

export type AccentId = "indian" | "african" | "scotland" | "arabic" | "us" | "australia" | "england";

export const ACCENT_NAMES: Record<AccentId, string> = {
  indian: "Indian",
  african: "Nigerian",
  scotland: "Scottish",
  arabic: "Arabic",
  us: "American",
  australia: "Aussie",
  england: "English",
};

/** Probability needed for the guest's own accent. Picked from held-out tests: right accent passes ~72%, wrong ~5%. */
export const ACCENT_PASS = 0.35;

const SR = 16000;

export type AccentResult = { probs: Record<AccentId, number>; top: AccentId; transcript: string };

/** Wakes the server judge so the first attempt doesn't wait for a cold start. */
export function warmJudge() {
  fetch("/api/judge").catch(() => {});
}

/** Sends one recording to the server judge. Null means there wasn't enough speech. */
export async function judgeOnServer(pcm16k: Float32Array): Promise<AccentResult | null> {
  const body = pcm16k.length > SR * 15 ? pcm16k.slice(0, SR * 15) : pcm16k;
  const res = await fetch("/api/judge", { method: "POST", body: body.buffer as ArrayBuffer, headers: { "Content-Type": "application/octet-stream" } });
  if (!res.ok) throw new Error("judge " + res.status);
  const v = await res.json();
  if (!v.ok) return null;
  return v as AccentResult;
}

/** Plays a recording back (the "hear yourself" button). */
export function playBack(pcm: Float32Array) {
  try {
    const ctx = new AudioContext();
    const buf = ctx.createBuffer(1, pcm.length, SR);
    buf.copyToChannel(Float32Array.from(pcm), 0);
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(ctx.destination);
    src.onended = () => ctx.close().catch(() => {});
    src.start();
  } catch {
    /* ignore */
  }
}

/** Records the mic at 16 kHz and stops by itself after the speaker goes quiet. */
export class Recorder {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: ScriptProcessorNode | null = null;
  private chunks: Float32Array[] = [];
  private done: ((pcm: Float32Array) => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;

  static supported() {
    return typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== "undefined";
  }

  /** Call from a click. Resolves with the recording when speech ends, after maxMs, or on stop(). */
  async start(onLevel?: (rms: number) => void, maxMs = 12000): Promise<Float32Array> {
    this.chunks = [];
    const ctx = new AudioContext({ sampleRate: SR });
    this.ctx = ctx;
    if (ctx.state === "suspended") await ctx.resume();
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const src = ctx.createMediaStreamSource(this.stream);
    const node = ctx.createScriptProcessor(4096, 1, 1);
    this.node = node;
    let heardSpeech = false;
    let quietMs = 0;
    let noise = 0.004;
    const started = performance.now();
    node.onaudioprocess = (e) => {
      const data = new Float32Array(e.inputBuffer.getChannelData(0));
      this.chunks.push(data);
      let s = 0;
      for (let i = 0; i < data.length; i++) s += data[i] * data[i];
      const rms = Math.sqrt(s / data.length);
      onLevel?.(rms);
      const blockMs = (data.length / ctx.sampleRate) * 1000;
      if (!heardSpeech) noise = noise * 0.9 + Math.min(rms, 0.02) * 0.1;
      if (rms > Math.max(0.015, noise * 3)) {
        heardSpeech = true;
        quietMs = 0;
      } else if (heardSpeech) {
        quietMs += blockMs;
        if (quietMs > 1400) this.stop();
      } else if (performance.now() - started > 6000) {
        this.stop();
      }
    };
    src.connect(node);
    node.connect(ctx.destination);
    this.timer = setTimeout(() => this.stop(), maxMs);
    return new Promise((resolve) => (this.done = resolve));
  }

  stop() {
    if (!this.done) return;
    clearTimeout(this.timer);
    const finish = this.done;
    this.done = null;
    this.node?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    const rate = this.ctx?.sampleRate || SR;
    this.ctx?.close().catch(() => {});
    const len = this.chunks.reduce((a, c) => a + c.length, 0);
    let pcm = new Float32Array(len);
    let o = 0;
    for (const c of this.chunks) {
      pcm.set(c, o);
      o += c.length;
    }
    if (rate !== SR) pcm = resample(pcm, rate, SR);
    finish(pcm);
  }
}

function resample(x: Float32Array, from: number, to: number) {
  const n = Math.floor((x.length * to) / from);
  const y = new Float32Array(n);
  const r = from / to;
  for (let i = 0; i < n; i++) {
    const p = i * r;
    const j = Math.floor(p);
    const t = p - j;
    y[i] = (x[j] ?? 0) * (1 - t) + (x[j + 1] ?? 0) * t;
  }
  return y;
}
