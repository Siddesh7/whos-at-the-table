/* In-browser accent judge.
   Model: SpeechBrain CommonAccent ECAPA (Zuluaga-Gomez et al., 2023) exported to ONNX (int8),
   plus a small logistic-regression head retrained on Speech Accent Archive speakers for this game's guests.
   Audio never leaves the device. */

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

type Head = { classes: AccentId[]; mean: number[]; std: number[]; coef: number[][]; intercept: number[] };
type OrtSession = { run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array }>> };
type Ort = {
  env: { wasm: { wasmPaths: string; numThreads: number } };
  Tensor: new (type: string, data: Float32Array, dims: number[]) => unknown;
  InferenceSession: { create(url: string, opts?: unknown): Promise<OrtSession> };
};

const SR = 16000;
let loading: Promise<{ ort: Ort; session: OrtSession; head: Head }> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if ((window as unknown as { ort?: Ort }).ort) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Could not load " + src));
    document.head.appendChild(s);
  });
}

/** Starts downloading the judge (about 21 MB, cached after the first visit). */
export function loadJudge() {
  if (!loading) {
    loading = (async () => {
      await loadScript("/ort/ort.wasm.min.js");
      const ort = (window as unknown as { ort: Ort }).ort;
      ort.env.wasm.wasmPaths = "/ort/";
      ort.env.wasm.numThreads = (globalThis as unknown as { crossOriginIsolated?: boolean }).crossOriginIsolated ? 2 : 1;
      const [session, head] = await Promise.all([
        ort.InferenceSession.create("/models/accent.int8.onnx", { executionProviders: ["wasm"] }),
        fetch("/models/accent-head.json").then((r) => r.json() as Promise<Head>),
      ]);
      return { ort, session, head };
    })();
    loading.catch(() => {
      loading = null;
    });
  }
  return loading;
}

function softmax(z: number[]) {
  const m = Math.max(...z);
  const e = z.map((v) => Math.exp(v - m));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

/** Cuts leading and trailing silence. */
export function trim(x: Float32Array): Float32Array {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  if (peak === 0) return x;
  const th = 0.02 * peak;
  let a = 0;
  let b = x.length - 1;
  while (a < b && Math.abs(x[a]) < th) a++;
  while (b > a && Math.abs(x[b]) < th) b--;
  return x.subarray(a, b + 1);
}

export type AccentResult = { probs: Record<AccentId, number>; top: AccentId };

/** Scores 16 kHz mono audio. Returns null when there's too little speech to judge. */
export async function judgeAccent(pcm16k: Float32Array): Promise<AccentResult | null> {
  const { ort, session, head } = await loadJudge();
  const x = trim(pcm16k);
  if (x.length < SR * 1.2) return null;
  const L = SR * 5;
  const starts: number[] = [];
  if (x.length <= L * 1.2) starts.push(0);
  else for (let s = 0; s + L <= x.length && starts.length < 3; s += L / 2) starts.push(s);

  const sum = new Array(head.classes.length).fill(0);
  for (const s of starts) {
    const seg = x.slice(s, Math.min(x.length, s + (starts.length === 1 ? x.length : L)));
    let peak = 0;
    for (let i = 0; i < seg.length; i++) peak = Math.max(peak, Math.abs(seg[i]));
    for (let i = 0; i < seg.length; i++) seg[i] = (seg[i] / (peak + 1e-6)) * 0.5;
    const out = await session.run({ wav: new ort.Tensor("float32", seg, [1, seg.length]) });
    const emb = Array.from(out.emb.data);
    const raw = Array.from(out.out.data);
    const norm = Math.sqrt(emb.reduce((a, v) => a + v * v, 0)) || 1;
    const f = [...emb.map((v) => v / norm), ...raw].map((v, i) => (v - head.mean[i]) / head.std[i]);
    const z = head.coef.map((w, c) => w.reduce((a, wi, i) => a + wi * f[i], head.intercept[c]));
    softmax(z).forEach((p, c) => (sum[c] += p / starts.length));
  }
  const probs = Object.fromEntries(head.classes.map((c, i) => [c, sum[i]])) as Record<AccentId, number>;
  const top = head.classes[sum.indexOf(Math.max(...sum))];
  return { probs, top };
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
