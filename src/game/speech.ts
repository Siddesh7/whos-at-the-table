/* Speech input and output, with two back ends:
   - the browser's Web Speech API (Chrome, Edge, Safari) on a normal website
   - the Claude artifact runtime's "dictation" capability when hosted as a Claude artifact */

export type ListenHandlers = {
  onPartial: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (code: string) => void;
};

export interface Ear {
  kind: "web" | "claude";
  /** Must be called straight from a click handler. */
  start(lang: string, h: ListenHandlers): void;
  stop(): void;
}

type AnyRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function webEar(): Ear | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => AnyRec; webkitSpeechRecognition?: new () => AnyRec };
  const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
  if (!Ctor) return null;
  let rec: AnyRec | null = null;
  return {
    kind: "web",
    start(lang, h) {
      rec?.abort();
      const r = new Ctor();
      rec = r;
      r.lang = lang;
      r.interimResults = true;
      r.continuous = false;
      r.maxAlternatives = 1;
      let finalText = "";
      let latest = "";
      let failed = false;
      r.onresult = (e) => {
        let interim = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) finalText += res[0].transcript + " ";
          else interim += res[0].transcript;
        }
        latest = (finalText + interim).trim();
        h.onPartial(latest);
      };
      r.onerror = (e) => {
        failed = true;
        h.onError(e.error || "error");
      };
      r.onend = () => {
        if (rec === r) rec = null;
        if (!failed) h.onFinal((finalText.trim() || latest).trim());
      };
      try {
        r.start();
      } catch {
        h.onError("start-failed");
      }
    },
    stop() {
      rec?.stop();
    },
  };
}

type Dictation = {
  start(): Promise<unknown>;
  stop(): Promise<unknown>;
  onPartial(cb: (e: { text: string }) => void): unknown;
  onFinal(cb: (e: { text: string }) => void): unknown;
  onState(cb: (e: { state: string; reason?: string }) => void): unknown;
};

function claudeEar(d: Dictation): Ear {
  let h: ListenHandlers | null = null;
  let finals = "";
  let partial = "";
  let silence: ReturnType<typeof setTimeout> | undefined;
  let cap: ReturnType<typeof setTimeout> | undefined;
  let active = false;
  const finish = () => {
    if (!active) return;
    active = false;
    clearTimeout(silence);
    clearTimeout(cap);
    const text = (finals + " " + partial).trim();
    const handlers = h;
    d.stop().catch(() => {});
    handlers?.onFinal(text);
  };
  d.onPartial(({ text }) => {
    if (!active) return;
    partial = text;
    h?.onPartial((finals + " " + partial).trim());
    clearTimeout(silence);
    silence = setTimeout(finish, 2200);
  });
  d.onFinal(({ text }) => {
    if (!active) return;
    finals = (finals + " " + text).trim();
    partial = "";
    h?.onPartial(finals);
    clearTimeout(silence);
    silence = setTimeout(finish, 1200);
  });
  d.onState(({ state }) => {
    if (state === "idle" && active) finish();
  });
  return {
    kind: "claude",
    start(_lang, handlers) {
      h = handlers;
      finals = "";
      partial = "";
      active = true;
      d.start().catch((err: { code?: string } | string) => {
        active = false;
        const code = typeof err === "string" ? err : err?.code || "error";
        handlers.onError(code);
      });
      cap = setTimeout(finish, 14000);
    },
    stop() {
      finish();
    },
  };
}

/** Resolves the best available ear, or null when this browser can't listen. */
export async function getEar(): Promise<Ear | null> {
  if (typeof window === "undefined") return null;
  const claude = (window as unknown as { claude?: { use(n: string): Promise<unknown> } }).claude;
  if (claude && typeof claude.use === "function") {
    try {
      const d = (await Promise.race([
        claude.use("dictation"),
        new Promise((r) => setTimeout(() => r(null), 8000)),
      ])) as Dictation | null;
      if (d) return claudeEar(d);
    } catch {
      /* fall through */
    }
  }
  return webEar();
}

/** Speaks a guest's reply aloud with a matching regional voice when the device has one. */
export function say(text: string, lang: string): void {
  try {
    const synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    const exact = voices.find((v) => v.lang.replace("_", "-").toLowerCase() === lang.toLowerCase());
    const family = voices.find((v) => v.lang.toLowerCase().startsWith("en"));
    const voice = exact || family;
    if (voice) u.voice = voice;
    u.lang = voice?.lang || lang;
    u.rate = 1;
    synth.speak(u);
  } catch {
    /* speech output is a bonus */
  }
}
