/* Tiny synthesized sound effects (Web Audio), so there are no audio files to download. */
let ctx: AudioContext | null = null;
let muted = false;

export const setMuted = (m: boolean) => {
  muted = m;
};

function ac(): AudioContext | null {
  if (muted || typeof window === "undefined") return null;
  try {
    ctx = ctx || new AudioContext();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = "triangle", vol = 0.18, slideTo?: number) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + start;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(start: number, dur: number, vol = 0.12, freq = 1200) {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + start;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = freq;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(c.destination);
  src.start(t);
}

export const sfx = {
  door() {
    tone(180, 0, 0.5, "sawtooth", 0.05, 120);
    tone(260, 0.05, 0.4, "sawtooth", 0.03, 200);
  },
  step(i: number) {
    noise(i * 0.25, 0.06, 0.08, 300);
  },
  drumroll(seconds = 3) {
    const n = Math.floor(seconds * 18);
    for (let i = 0; i < n; i++) noise(i / 18, 0.05, 0.05 + (i / n) * 0.08, 900);
  },
  win() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.25, "triangle", 0.16));
    tone(1568, 0.36, 0.5, "sine", 0.08);
  },
  streak() {
    [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.16, "square", 0.06));
  },
  lose() {
    [392, 370, 349].forEach((f, i) => tone(f, i * 0.32, 0.3, "sawtooth", 0.07));
    tone(330, 0.96, 0.8, "sawtooth", 0.07, 260);
  },
  click() {
    tone(880, 0, 0.06, "square", 0.05);
  },
};
