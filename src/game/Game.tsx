"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GUESTS, shuffled, type Guest } from "./guests";
import { GuestArt, type Mood } from "./GuestArt";
import { PASS_SCORE, score as judge } from "./judge";
import { getEar, say, type Ear } from "./speech";

type Phase =
  | "enter"
  | "walk-in"
  | "sit"
  | "ready"
  | "listening"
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
  const [notice, setNotice] = useState("");
  const [ear, setEar] = useState<Ear | null | "loading">("loading");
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
    getEar().then((e) => alive && setEar(e));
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
    setOrder(shuffled(GUESTS));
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

  const finishAttempt = (text: string) => {
    setHeard(text);
    if (!text.trim()) {
      setNotice("Didn't catch anything. Try again, a little louder.");
      setPhase("ready");
      return;
    }
    const s = judge(guest.line, text);
    setLastScore(s);
    if (s >= PASS_SCORE) {
      setPoints((p) => p + POINTS[TRIES - triesRef.current]);
      setServed((n) => n + 1);
      setPhase("pass");
    } else {
      setTries((n) => n - 1);
      triesRef.current -= 1;
      setPhase("fail");
    }
  };

  const listen = () => {
    if (!ear || ear === "loading") return;
    if (phase === "listening") {
      ear.stop();
      return;
    }
    if (phase !== "ready") return;
    setNotice("");
    setHeard("");
    setLastScore(null);
    setPhase("listening");
    ear.start(guest.listenLang, {
      onPartial: (txt) => setHeard(txt),
      onFinal: (txt) => finishAttempt(txt),
      onError: (code) => {
        if (code === "no-speech" || code === "aborted") {
          setNotice("Didn't catch anything. Try again, a little louder.");
        } else if (code === "not-allowed" || code === "not_granted" || code === "service-not-allowed") {
          setNotice("The microphone is blocked. Allow it in your browser, then tap the mic again.");
        } else if (code === "dismissed") {
          setNotice("Tap the mic and allow the microphone to play.");
        } else {
          setNotice("Something went wrong with the mic. Try again.");
        }
        setPhase("ready");
      },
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
  const seated = ["sit", "ready", "listening", "pass", "fail", "giveup"].includes(phase);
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

  const micReady = ear && ear !== "loading" && (phase === "ready" || phase === "listening");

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
              {phase === "pass" ? "Nailed it" : "Not quite"} · understood {lastScore}%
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
              A guest walks in and sits down. Your team has to figure out where they&apos;re from and say their line the way they would. If they understand you, they&apos;re happy. Three tries per guest.
            </p>
            <button className="primary" onClick={start} data-testid="start">
              Open the door
            </button>
            {ear === null && <p className="warn">This browser can&apos;t hear you. Play in Chrome, Edge or Safari with a microphone.</p>}
            <p className="fine">Gather your friends around one screen. Every guest is drawn with love, so laugh with them, never at them.</p>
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
                    {phase === "listening" ? heard || "Listening…" : notice || (heard ? `Heard: “${heard}”` : " ")}
                  </p>
                </div>
                <div className="mic-wrap">
                  <button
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
            {ear === null && <p className="warn">This browser can&apos;t hear you. Play in Chrome, Edge or Safari with a microphone.</p>}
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
