"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GUESTS, shuffled, type Guest } from "./guests";
import { GuestArt, type Mood } from "./GuestArt";
import { ACCENT_NAMES, ACCENT_PASS, Recorder, judgeAccent, loadJudge, type AccentResult } from "./accent";
import { WORDS_PASS, score as judge } from "./judge";
import { getEar, say, type Ear } from "./speech";

type Phase =
  | "enter"
  | "walk-in"
  | "sit"
  | "ready"
  | "listening"
  | "judging"
  | "pass"
  | "fail"
  | "giveup"
  | "walk-out"
  | "gone";

const DOOR_X = 90;
const SEAT_X = 660;
const TRIES = 3;
const POINTS = [100, 70, 40];
const VIEW_NARROW = { x: 90, y: 70, w: 900, h: 620 };

function useSpeed() {
  const [speed, setSpeed] = useState(1);
  useEffect(() => {
    const m = /[?&#]speed=(\d+)/.exec(window.location.search + window.location.hash);
    if (m) setSpeed(Math.max(1, Number(m[1])));
  }, []);
  return speed;
}

function Hearts({ left }: { left: number }) {
  return (
    <span className="hearts" aria-label={`${left} of ${TRIES} tries left`}>
      {Array.from({ length: TRIES }, (_, i) => (
        <svg key={i} width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z" fill={i < left ? "#FF6B57" : "rgba(255,244,224,.22)"} />
        </svg>
      ))}
    </span>
  );
}

function MicIcon() {
  return (
    <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </svg>
  );
}

function AdSlot() {
  const client = process.env.NEXT_PUBLIC_ADSENSE_CLIENT;
  const slot = process.env.NEXT_PUBLIC_ADSENSE_SLOT;
  useEffect(() => {
    if (!client || !slot) return;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      (w.adsbygoogle = w.adsbygoogle || []).push({});
    } catch {
      /* ad blockers */
    }
  }, [client, slot]);
  if (!client || !slot) return null;
  return (
    <div className="ad">
      <ins className="adsbygoogle" style={{ display: "block" }} data-ad-client={client} data-ad-slot={slot} data-ad-format="horizontal" data-full-width-responsive="true" />
    </div>
  );
}

export default function Game() {
  const speed = useSpeed();
  const ms = useCallback((n: number) => Math.round(n / speed), [speed]);

  const [screen, setScreen] = useState<"title" | "play" | "end">("title");
  const [order, setOrder] = useState<Guest[]>(GUESTS);
  const [idx, setIdx] = useState(0);
  const [phase, setPhase] = useState<Phase>("gone");
  const [tries, setTries] = useState(TRIES);
  const [points, setPoints] = useState(0);
  const [served, setServed] = useState(0);
  const [heard, setHeard] = useState("");
  const [lastScore, setLastScore] = useState<number | null>(null);
  const [result, setResult] = useState<{ accent: number; words: number | null; sounded: string; tip: string } | null>(null);
  const [level, setLevel] = useState(0);
  const [judgeReady, setJudgeReady] = useState(false);
  const recRef = useRef<Recorder | null>(null);
  const [notice, setNotice] = useState("");
  const [ear, setEar] = useState<Ear | null | "loading">("loading");
  const [canRecord, setCanRecord] = useState(true);
  const [copied, setCopied] = useState(false);

  const guest = order[idx];
  const triesRef = useRef(tries);
  triesRef.current = tries;

  // Fit the 1280x720 scene to whatever width we have.
  const stageRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () => {
      const n = window.innerWidth < 700;
      setNarrow(n);
      // On phones we crop to the door-to-table part of the room so the guest stays big.
      setK(el.clientWidth / (n ? VIEW_NARROW.w : 1280));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    let alive = true;
    setEar(getEar());
    setCanRecord(Recorder.supported());
    try {
      window.speechSynthesis?.getVoices();
    } catch {
      /* ignore */
    }
    return () => {
      alive = false;
    };
  }, []);

  // The scripted part of every visit: door, walk, sit, reply, leave.
  useEffect(() => {
    if (screen !== "play") return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const next = (p: Phase, after: number) => {
      t = setTimeout(() => setPhase(p), ms(after));
    };
    switch (phase) {
      case "enter":
        next("walk-in", 700);
        break;
      case "walk-in":
        next("sit", 2300);
        break;
      case "sit":
        next("ready", 550);
        break;
      case "pass":
        say(guest.thanks, guest.voiceLang);
        next("walk-out", 3200);
        break;
      case "fail":
        t = setTimeout(() => setPhase(triesRef.current > 0 ? "ready" : "giveup"), ms(2000));
        break;
      case "giveup":
        say(guest.goodbye, guest.voiceLang);
        next("walk-out", 2600);
        break;
      case "walk-out":
        next("gone", 2400);
        break;
      case "gone":
        t = setTimeout(() => {
          if (idx + 1 >= order.length) {
            setScreen("end");
          } else {
            setIdx((i) => i + 1);
            setTries(TRIES);
            setHeard("");
            setLastScore(null);
            setNotice("");
            setPhase("enter");
          }
        }, ms(700));
        break;
    }
    return () => clearTimeout(t);
  }, [phase, screen, idx, order.length, guest, ms]);

  const start = () => {
    loadJudge()
      .then(() => setJudgeReady(true))
      .catch(() => setNotice("Couldn't load the accent judge. Check your connection and reload."));
    const pick = /[?&]guests=([a-z,]+)/.exec(window.location.search)?.[1]?.split(",");
    const fixed = pick?.map((id) => GUESTS.find((g) => g.id === id)).filter((g): g is Guest => !!g);
    setOrder(fixed?.length ? fixed : shuffled(GUESTS));
    setResult(null);
    setIdx(0);
    setTries(TRIES);
    setPoints(0);
    setServed(0);
    setHeard("");
    setLastScore(null);
    setNotice("");
    setCopied(false);
    setScreen("play");
    setPhase("enter");
  };

  const finishAttempt = (text: string | null, acc: AccentResult | null) => {
    if (!acc) {
      setNotice("Didn't catch that. Try again, a little louder and closer to the mic.");
      setPhase("ready");
      return;
    }
    const words = text === null ? null : judge(guest.line, text);
    const p = acc.probs[guest.accent];
    const accentPct = Math.round(p * 100);
    const wordsOk = words === null || words >= WORDS_PASS;
    const accentOk = p >= ACCENT_PASS;
    const sounded = ACCENT_NAMES[acc.top];
    let tip = "";
    if (!wordsOk) tip = "Say the actual line, word for word!";
    else if (!accentOk && acc.top === guest.accent) tip = "Close! Lay the accent on thicker.";
    else if (!accentOk) tip = `That sounded more ${sounded} than ${ACCENT_NAMES[guest.accent]}.`;
    setResult({ accent: accentPct, words, sounded, tip });
    setLastScore(accentPct);
    if (wordsOk && accentOk) {
      setPoints((pts) => pts + POINTS[TRIES - triesRef.current]);
      setServed((n) => n + 1);
      setPhase("pass");
    } else {
      setTries((n) => n - 1);
      triesRef.current -= 1;
      setPhase("fail");
    }
  };

  const listen = () => {
    if (phase === "listening") {
      recRef.current?.stop();
      return;
    }
    if (phase !== "ready" || !canRecord) return;
    setNotice("");
    setHeard("");
    setResult(null);
    setLastScore(null);
    setPhase("listening");

    // Words: the browser's speech-to-text, if it has one.
    let transcript = "";
    let textDone: (t: string | null) => void = () => {};
    const textPromise = new Promise<string | null>((res) => (textDone = res));
    const e = ear && ear !== "loading" ? ear : null;
    if (e) {
      e.start(guest.listenLang, {
        onPartial: (t) => {
          transcript = t;
          setHeard(t);
        },
        onFinal: (t) => textDone((t || transcript).trim() || null),
        onError: () => textDone(transcript.trim() || null),
      });
    } else textDone(null);

    // Accent: the raw audio, judged on this device.
    const rec = new Recorder();
    recRef.current = rec;
    rec
      .start((rms) => setLevel(rms))
      .then(async (pcm) => {
        e?.stop();
        setLevel(0);
        setPhase("judging");
        const text = await Promise.race([textPromise, new Promise<string | null>((r) => setTimeout(() => r(transcript.trim() || null), 2500))]);
        if (text) setHeard(text);
        let acc: AccentResult | null = null;
        try {
          acc = await judgeAccent(pcm);
        } catch {
          setNotice("The accent judge failed to load. Check your connection and try again.");
          setPhase("ready");
          return;
        }
        finishAttempt(text, acc);
      })
      .catch(() => {
        e?.stop();
        setNotice("The microphone is blocked. Allow it in your browser, then tap the mic again.");
        setPhase("ready");
      });
  };

  const skip = () => {
    if (phase !== "ready") return;
    setTries(0);
    triesRef.current = 0;
    setPhase("giveup");
  };

  const brag = async () => {
    const text = `We served ${served} of ${order.length} guests at Who's at the Table? and scored ${points}. Bet your crew can't beat that: ${window.location.href.split("#")[0]}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  // Pose of the guest for the current phase.
  const playing = screen === "play";
  const atDoor = phase === "enter" || phase === "gone";
  const leaving = phase === "walk-out" || phase === "gone";
  const x = atDoor ? DOOR_X : leaving ? DOOR_X : SEAT_X;
  const seated = ["sit", "ready", "listening", "judging", "pass", "fail", "giveup"].includes(phase);
  const walking = phase === "walk-in" || phase === "walk-out";
  const visible = playing && phase !== "gone";
  const doorOpen = playing && phase !== "gone";
  const mood: Mood = phase === "pass" ? "happy" : phase === "fail" ? "confused" : phase === "giveup" ? "happy" : "neutral";
  const bubble = phase === "pass" ? guest.thanks : phase === "fail" ? guest.confused : phase === "giveup" ? guest.goodbye : "";
  const walkMs = phase === "walk-out" ? ms(2300) : ms(2200);

  const guestStyle: React.CSSProperties = {
    transform: `translateX(${x}px) translateY(${seated ? 38 : 0}px) scaleX(${leaving ? -1 : 1})`,
    opacity: visible ? 1 : 0,
    transition: walking
      ? `transform ${walkMs}ms linear, opacity ${ms(400)}ms`
      : `transform ${ms(420)}ms ease-out, opacity ${ms(400)}ms`,
  };

  const micReady = canRecord && (phase === "ready" || phase === "listening");

  return (
    <main className="game" style={{ ["--walk" as string]: `${ms(500)}ms` }}>
      <div className={`stage ${narrow ? "narrow" : ""}`} ref={stageRef}>
        <div className="scene" style={{ transform: narrow ? `scale(${k}) translate(${-VIEW_NARROW.x}px, ${-VIEW_NARROW.y}px)` : `scale(${k})` }}>
          <div className="wall-top" />
          <div className="floor" />
          <div className="floor-edge" />
          <div className="board b1" />
          <div className="board b2" />

          <div className="window">
            <div className="moon" />
            <div className="mullion" />
          </div>
          <div className="sill" />
          <div className="frame">
            <div className="frame-art" />
          </div>

          <div className="doorway">
            <div className="door-hole" />
            <div className={`door ${doorOpen ? "open" : ""}`} style={{ transitionDuration: `${ms(550)}ms` }}>
              <div className="panel p1" />
              <div className="panel p2" />
              <div className="knob" />
            </div>
          </div>

          <div className="cord" />
          <div className="shade" />
          <div className="bulb" />
          <div className="glow" />

          <div className="chair" />

          <div className={`guest ${walking ? "walking" : ""}`} style={guestStyle} data-testid="guest" data-phase={phase}>
            <div className="bob">
              <GuestArt id={guest.id} mood={mood} />
            </div>
          </div>

          <div className="table-top" />
          <div className="table-front" />
          <div className="table-leg l" />
          <div className="table-leg r" />
          <div className="cup" />
          <div className="cup-handle" />
          <div className="plate" />

          {bubble && (
            <div className="bubble" key={phase + idx} data-testid="bubble">
              {bubble}
            </div>
          )}

          {lastScore !== null && (phase === "pass" || phase === "fail") && (
            <div className={`verdict ${phase}`} data-testid="verdict">
              {phase === "pass" ? (
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                  <path d="M5 12l5 5 9-10" />
                </svg>
              ) : (
                <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              )}
              {phase === "pass" ? `Nailed it · ${lastScore}% ${ACCENT_NAMES[guest.accent]}` : result?.tip.startsWith("Say") ? "Wrong words" : `Sounded ${result?.sounded ?? "off"} · ${lastScore}% ${ACCENT_NAMES[guest.accent]}`}
            </div>
          )}

          <div className="logo">Who&apos;s at the Table?</div>
        </div>
      </div>

      <section className="card" aria-live="polite">
        {screen === "title" && (
          <div className="intro">
            <h1>Who&apos;s at the Table?</h1>
            <p className="lede">
              A guest walks in and sits down. Your team has to figure out where they&apos;re from and say their line in their accent. The game listens to how you sound, not just the words. Three tries per guest.
            </p>
            <button className="primary" onClick={start} data-testid="start">
              Open the door
            </button>
            {!canRecord && <p className="warn">This browser can&apos;t use the microphone. Play in Chrome, Edge or Safari.</p>}
            <p className="fine">Your voice is judged on your own device and never uploaded. Gather your friends around one screen. Every guest is drawn with love, so laugh with them, never at them.</p>
          </div>
        )}

        {screen === "play" && (
          <div className="turn">
            <div className="hud">
              <span>
                Guest {idx + 1} of {order.length}
              </span>
              <Hearts left={tries} />
              <span className="pts" data-testid="points">
                {points} pts
              </span>
            </div>

            {phase === "pass" || phase === "giveup" || phase === "walk-out" || phase === "gone" ? (
              <div className="reveal" data-testid="reveal">
                <span className="small">That was</span>
                <strong>{guest.name}</strong>
                <span>
                  {guest.from} · {guest.blurb}
                </span>
              </div>
            ) : (
              <div className="say">
                <div className="line-wrap">
                  <span className="small">{seated ? "Say it like them" : "Someone's coming in…"}</span>
                  <p className="line" data-testid="line">
                    {seated ? `“${guest.line}”` : " "}
                  </p>
                  <p className="heard" data-testid="heard">
                    {phase === "listening"
                      ? heard || "Listening… speak now"
                      : phase === "judging"
                        ? judgeReady
                          ? "Hmm, let me listen to that again…"
                          : "Warming up the accent judge (one-time download)…"
                        : notice || (result ? `${result.tip || "Accent match"} Accent ${result.accent}%${result.words !== null ? ` · words ${result.words}%` : ""}` : " ")}
                  </p>
                </div>
                <div className="mic-wrap">
                  <button
                    style={{ ["--lvl" as string]: Math.min(1, level * 12).toFixed(2) }}
                    className={`mic ${phase === "listening" ? "on" : ""}`}
                    onClick={listen}
                    disabled={!micReady}
                    aria-label={phase === "listening" ? "Stop and judge" : "Hold the mic and speak"}
                    data-testid="mic"
                  >
                    <MicIcon />
                  </button>
                  <button className="link" onClick={skip} disabled={phase !== "ready"}>
                    Skip guest
                  </button>
                </div>
              </div>
            )}
            {!canRecord && <p className="warn">This browser can&apos;t use the microphone. Play in Chrome, Edge or Safari.</p>}
          </div>
        )}

        {screen === "end" && (
          <div className="intro" data-testid="end">
            <h1>Dinner&apos;s over!</h1>
            <p className="lede">
              Your team made <strong>{served}</strong> of {order.length} guests feel at home and scored <strong>{points}</strong> points.
            </p>
            <div className="row">
              <button className="primary" onClick={start}>
                Play again
              </button>
              <button className="ghost" onClick={brag}>
                {copied ? "Copied!" : "Copy our score"}
              </button>
            </div>
          </div>
        )}
      </section>
      <AdSlot />
    </main>
  );
}
