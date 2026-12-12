/* Server-side judge: Whisper base.en (words) + CommonAccent ECAPA with a game-specific head (accent).
   Runs on onnxruntime-web's WebAssembly build inside Node, so the deploy stays small
   (no native onnxruntime binaries). Models live in /models and are loaded once per server instance. */
import { readFileSync } from "node:fs";
import path from "node:path";
import * as ort from "onnxruntime-web";

const SR = 16000;
const MODELS = path.join(process.cwd(), "models");

type Head = { classes: string[]; mean: number[]; std: number[]; coef: number[][]; intercept: number[] };
type Decode = { suppress: number[]; begin_suppress: number[]; start: number; eos: number; no_timestamps: number };

let ready: Promise<{
  accent: ort.InferenceSession;
  encoder: ort.InferenceSession;
  decoder: ort.InferenceSession;
  head: Head;
  mel: Float32Array[];
  decode: Decode;
  vocab: string[];
}> | null = null;

function load() {
  if (!ready) {
    ready = (async () => {
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.wasmPaths = path.join(process.cwd(), "node_modules/onnxruntime-web/dist") + "/";
      const opts: ort.InferenceSession.SessionOptions = { executionProviders: ["wasm"], graphOptimizationLevel: "all" };
      const file = (p: string) => new Uint8Array(readFileSync(path.join(MODELS, p)));
      const [accent, encoder, decoder] = [
        await ort.InferenceSession.create(file("accent.onnx"), opts),
        await ort.InferenceSession.create(file("whisper/encoder_model_quantized.onnx"), opts),
        await ort.InferenceSession.create(file("whisper/decoder_model_merged_quantized.onnx"), opts),
      ];
      const json = (p: string) => JSON.parse(readFileSync(path.join(MODELS, p), "utf8"));
      const head: Head = json("accent-head.json");
      const mel = (json("whisper/mel_filters.json") as number[][]).map((r) => Float32Array.from(r));
      const decode: Decode = json("whisper/decode.json");
      const tok = json("whisper/tokenizer.json") as { model: { vocab: Record<string, number> }; added_tokens: { id: number; content: string }[] };
      const vocab: string[] = [];
      for (const [t, id] of Object.entries(tok.model.vocab)) vocab[id] = t;
      for (const a of tok.added_tokens) vocab[a.id] = a.content;
      return { accent, encoder, decoder, head, mel, decode, vocab };
    })();
    ready.catch(() => (ready = null));
  }
  return ready;
}

/** Warm the models up (call on first request or at boot). */
export const warmUp = () => load().then(() => undefined);

// ---------- audio helpers ----------
export function trim(x: Float32Array): Float32Array {
  let peak = 0;
  for (let i = 0; i < x.length; i++) peak = Math.max(peak, Math.abs(x[i]));
  if (peak === 0) return x;
  const th = 0.02 * peak;
  let a = 0;
  let b = x.length - 1;
  while (a < b && Math.abs(x[a]) < th) a++;
  while (b > a && Math.abs(x[b]) < th) b--;
  return x.slice(a, b + 1);
}

// ---------- Whisper ----------
const N_FFT = 400;
const HOP = 160;
const FRAMES = 3000;
const hann = Float32Array.from({ length: N_FFT }, (_, n) => 0.5 - 0.5 * Math.cos((2 * Math.PI * n) / N_FFT));
const COS: Float32Array[] = [];
const SIN: Float32Array[] = [];
for (let k = 0; k <= N_FFT / 2; k++) {
  COS.push(Float32Array.from({ length: N_FFT }, (_, n) => Math.cos((2 * Math.PI * k * n) / N_FFT)));
  SIN.push(Float32Array.from({ length: N_FFT }, (_, n) => Math.sin((2 * Math.PI * k * n) / N_FFT)));
}

/** Whisper's log-mel features: 30 s window, reflect-padded STFT, 80 slaney mel bins. */
function logMel(audio: Float32Array, mel: Float32Array[]): Float32Array {
  const x = new Float32Array(SR * 30);
  x.set(audio.subarray(0, x.length));
  const pad = N_FFT / 2;
  const at = (i: number) => (i < 0 ? x[-i] : i >= x.length ? x[2 * x.length - 2 - i] : x[i]);
  const used = Math.min(FRAMES, Math.ceil((audio.length + pad) / HOP) + 1);
  const out = new Float32Array(80 * FRAMES); // mel power, row-major [mel][frame]
  const frame = new Float32Array(N_FFT);
  const power = new Float32Array(N_FFT / 2 + 1);
  for (let t = 0; t < used; t++) {
    const start = t * HOP - pad;
    for (let n = 0; n < N_FFT; n++) frame[n] = at(start + n) * hann[n];
    for (let k = 0; k <= N_FFT / 2; k++) {
      const c = COS[k];
      const s = SIN[k];
      let re = 0;
      let im = 0;
      for (let n = 0; n < N_FFT; n++) {
        re += frame[n] * c[n];
        im += frame[n] * s[n];
      }
      power[k] = re * re + im * im;
    }
    for (let m = 0; m < 80; m++) {
      const w = mel[m];
      let v = 0;
      for (let k = 0; k < w.length; k++) v += w[k] * power[k];
      out[m * FRAMES + t] = v;
    }
  }
  let max = -Infinity;
  for (let i = 0; i < out.length; i++) {
    const v = Math.log10(Math.max(out[i], 1e-10));
    out[i] = v;
    if (v > max) max = v;
  }
  for (let i = 0; i < out.length; i++) out[i] = (Math.max(out[i], max - 8) + 4) / 4;
  return out;
}

const BYTE_DECODER: Record<string, number> = (() => {
  const bs: number[] = [];
  for (let i = 33; i <= 126; i++) bs.push(i);
  for (let i = 161; i <= 172; i++) bs.push(i);
  for (let i = 174; i <= 255; i++) bs.push(i);
  const cs = bs.slice();
  let n = 0;
  for (let b = 0; b < 256; b++) if (!bs.includes(b)) {
    bs.push(b);
    cs.push(256 + n++);
  }
  return Object.fromEntries(bs.map((b, i) => [String.fromCharCode(cs[i]), b]));
})();

async function transcribe(audio: Float32Array): Promise<string> {
  const m = await load();

  const feats = logMel(audio, m.mel);
  const enc = await m.encoder.run({ input_features: new ort.Tensor("float32", feats, [1, 80, FRAMES]) });
  const hidden = enc.last_hidden_state;
  const tokens = [m.decode.start, m.decode.no_timestamps];
  const suppress = new Set(m.decode.suppress);
  const maxTokens = Math.min(80, Math.ceil(audio.length / SR) * 8 + 10);
  // KV-cached greedy decoding with the merged decoder.
  const layers = m.decoder.inputNames.filter((n) => n.endsWith(".decoder.key")).length;
  const empty = () => new ort.Tensor("float32", new Float32Array(0), [1, 8, 0, 64]);
  let past: Record<string, ort.Tensor> = {};
  for (let l = 0; l < layers; l++)
    for (const k of ["decoder.key", "decoder.value", "encoder.key", "encoder.value"]) past[`past_key_values.${l}.${k}`] = empty();
  let input = tokens.slice();
  const fetches = ["logits", ...m.decoder.outputNames.filter((n) => n.startsWith("present."))];
  for (let step = 0; step < maxTokens; step++) {
    const out = await m.decoder.run(
      {
        input_ids: new ort.Tensor("int64", BigInt64Array.from(input.map(BigInt)), [1, input.length]),
        encoder_hidden_states: hidden,
        use_cache_branch: new ort.Tensor("bool", [step > 0], [1]),
        ...past,
      },
      fetches,
    );
    const logits = out.logits.data as Float32Array;
    const V = out.logits.dims[2];
    const off = (input.length - 1) * V;
    let best = -1;
    let bestV = -Infinity;
    for (let v = 0; v < m.decode.eos + 1; v++) {
      if (suppress.has(v) || (step === 0 && m.decode.begin_suppress.includes(v))) continue;
      const sc = logits[off + v];
      if (sc > bestV) {
        bestV = sc;
        best = v;
      }
    }
    if (best === m.decode.eos || best < 0) break;
    tokens.push(best);
    const next: Record<string, ort.Tensor> = {};
    for (let l = 0; l < layers; l++)
      for (const k of ["decoder.key", "decoder.value", "encoder.key", "encoder.value"]) {
        // The encoder cache is only produced on the first pass; keep it after that.
        next[`past_key_values.${l}.${k}`] = step > 0 && k.startsWith("encoder") ? past[`past_key_values.${l}.${k}`] : out[`present.${l}.${k}`];
      }
    past = next;
    input = [best];
  }
  const text = tokens
    .slice(2)
    .map((t) => m.vocab[t] ?? "")
    .join("");
  const bytes = Uint8Array.from([...text].map((ch) => BYTE_DECODER[ch] ?? 32));
  return new TextDecoder().decode(bytes).trim();
}

// ---------- accent ----------
function softmax(z: number[]) {
  const mx = Math.max(...z);
  const e = z.map((v) => Math.exp(v - mx));
  const s = e.reduce((a, b) => a + b, 0);
  return e.map((v) => v / s);
}

async function accentProbs(x: Float32Array): Promise<Record<string, number>> {
  const m = await load();
  const L = SR * 5;
  const starts: number[] = [];
  if (x.length <= L * 1.2) starts.push(0);
  else for (let s = 0; s + L <= x.length && starts.length < 3; s += L / 2) starts.push(s);
  const sum = new Array(m.head.classes.length).fill(0);
  for (const s of starts) {
    const seg = x.slice(s, starts.length === 1 ? x.length : s + L);
    let peak = 0;
    for (let i = 0; i < seg.length; i++) peak = Math.max(peak, Math.abs(seg[i]));
    for (let i = 0; i < seg.length; i++) seg[i] = (seg[i] / (peak + 1e-6)) * 0.5;
    const out = await m.accent.run({ wav: new ort.Tensor("float32", seg, [1, seg.length]) });
    const emb = Array.from(out.emb.data as Float32Array);
    const raw = Array.from(out.out.data as Float32Array);
    const norm = Math.sqrt(emb.reduce((a, v) => a + v * v, 0)) || 1;
    const f = [...emb.map((v) => v / norm), ...raw].map((v, i) => (v - m.head.mean[i]) / m.head.std[i]);
    const z = m.head.coef.map((w, c) => w.reduce((a, wi, i) => a + wi * f[i], m.head.intercept[c]));
    softmax(z).forEach((p, c) => (sum[c] += p / starts.length));
  }
  return Object.fromEntries(m.head.classes.map((c, i) => [c, sum[i]]));
}

export type Verdict = { ok: true; probs: Record<string, number>; top: string; transcript: string } | { ok: false; reason: "too_short" };

/** Judges one attempt: 16 kHz mono PCM in, accent probabilities + transcript out. */
export async function judgeAudio(pcm: Float32Array): Promise<Verdict> {
  const x = trim(pcm);
  if (x.length < SR * 1.2) return { ok: false, reason: "too_short" };

  const probs = await accentProbs(x);
  const transcript = await transcribe(x);
  const top = Object.entries(probs).sort((a, b) => b[1] - a[1])[0][0];
  return { ok: true, probs, top, transcript };
}
