"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { GUESTS, shuffled, type Guest } from "./guests";
import { GuestArt, type Mood } from "./GuestArt";
import { ACCENT_NAMES, ACCENT_PASS, Recorder, judgeOnServer, playBack, warmJudge, type AccentId, type AccentResult } from "./accent";
import { WORDS_PASS, score as judge } from "./judge";
import { sfx, setMuted } from "./sfx";
import { say } from "./speech";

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

const ROASTS: Record<AccentId, string> = {
  indian: "That was pure Bollywood, my friend!",
  us: "Wait, did a cowboy just walk in?",
  england: "Very posh. Very wrong.",
  scotland: "Was that a bagpipe? Try again!",
  australia: "Crikey, a surfer just showed up!",
  african: "Ehen, that one came straight from Lagos!",
  arabic: "Big habibi energy, wrong guest!",
};

const RANKS = [
  { min: 1, title: "Accent Legend", line: "Every guest left happy. Book a world tour." },
  { min: 0.66, title: "Smooth Talker", line: "Most of the room thinks you're a local." },
  { min: 0.33, title: "Enthusiastic Tourist", line: "You tried. The guests appreciated the effort." },
  { min: 0, title: "Lost in Translation", line: "The guests are still confused. Rematch?" },
];

function Flame() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2c1 4 5 6 5 11a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 0-3-1-6 1-9.5z" fill="#FF8A3D" />
    </svg>
  );
}

function Confetti({ seed }: { seed: number }) {
  const colors = ["#FFC845", "#FF6B57", "#7FE0B0", "#8FB8FF", "#F08A24", "#FFF4E0"];
  return (
    <div className="confetti" key={seed} aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => {
        const x = ((i * 53 + seed * 17) % 100) - 50;
        const d = 0.9 + ((i * 7) % 10) / 10;
        return (
          <span
            key={i}
            style={{
              left: `${50 + x * 0.9}%`,
              background: colors[i % colors.length],
              animationDuration: `${d}s`,
              animationDelay: `${(i % 6) * 0.04}s`,
              ["--dx" as string]: `${x * 6}px`,
              ["--rot" as string]: `${(i * 97) % 720}deg`,
            }}
          />
        );
      })}
    </div>
  );
}

function SpeakerIcon({ off }: { off: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor" />
      {off ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
    </svg>
  );
}

type Result = { accent: number; words: number; sounded: AccentId; transcript: string; roast: string; tip: string };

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
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [meter, setMeter] = useState(0);
  const [notice, setNotice] = useState("");
  const [level, setLevel] = useState(0);
  const [canRecord, setCanRecord] = useState(true);
  const [muted, setMutedState] = useState(false);
  const [copied, setCopied] = useState(false);
  const [confetti, setConfetti] = useState(0);
  const recRef = useRef<Recorder | null>(null);
  const takeRef = useRef<Float32Array | null>(null);
  const [hasTake, setHasTake] = useState(false);

  const guest = order[idx];
  const triesRef = useRef(tries);
  triesRef.current = tries;

  const stageRef = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(0.5);
  const [narrow, setNarrow] = useState(false);
  useLayoutEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const fit = () => {
      const n = window.innerWidth < 700;
      setNarrow(n);
      setK(el.clientWidth / (n ? VIEW_NARROW.w : 1280));
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    setCanRecord(Recorder.supported());
    try {
      window.speechSynthesis?.getVoices();
    } catch {
      /* ignore */
    }
  }, []);

  const toggleMute = () => {
    setMuted(!muted);
    setMutedState(!muted);
    if (muted) sfx.click();
    else window.speechSynthesis?.cancel();
  };

  const speak = useCallback(
    (text: string, lang: string) => {
      if (!muted) say(text, lang);
    },
    [muted],
  );

  // The scripted part of every visit: door, walk, sit, reply, leave.
  useEffect(() => {
    if (screen !== "play") return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const next = (p: Phase, after: number) => {
      t = setTimeout(() => setPhase(p), ms(after));
    };
    switch (phase) {
      case "enter":
        sfx.door();
        next("walk-in", 700);
        break;
      case "walk-in":
        for (let i = 0; i < 8; i++) sfx.step(i);
        next("sit", 2300);
        break;
      case "sit":
        next("ready", 550);
        break;
      case "pass":
        speak(guest.thanks, guest.voiceLang);
        next("walk-out", 3400);
        break;
      case "fail":
        if (result) speak(result.roast, guest.voiceLang);
        t = setTimeout(() => setPhase(triesRef.current > 0 ? "ready" : "giveup"), ms(2600));
        break;
      case "giveup":
        speak(guest.goodbye, guest.voiceLang);
        next("walk-out", 2600);
        break;
      case "walk-out":
        for (let i = 0; i < 8; i++) sfx.step(i);
        next("gone", 2400);
        break;
      case "gone":
        t = setTimeout(() => {
          if (idx + 1 >= order.length) {
            setScreen("end");
            if (served >= order.length / 2) sfx.win();
          } else {
            setIdx((i) => i + 1);
            setTries(TRIES);
            setResult(null);
            setNotice("");
            setHasTake(false);
            setPhase("enter");
          }
        }, ms(700));
        break;
    }
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, screen, idx, order.length, guest, ms]);

  const start = () => {
    warmJudge();
    sfx.click();
    const pick = /[?&]guests=([a-z,]+)/.exec(window.location.search)?.[1]?.split(",");
    const fixed = pick?.map((id) => GUESTS.find((g) => g.id === id)).filter((g): g is Guest => !!g);
    setOrder(fixed?.length ? fixed : shuffled(GUESTS));
    setIdx(0);
    setTries(TRIES);
    setPoints(0);
    setServed(0);
    setStreak(0);
    setBestStreak(0);
    setResult(null);
    setNotice("");
    setCopied(false);
    setHasTake(false);
    setScreen("play");
    setPhase("enter");
  };

  const finishAttempt = (acc: AccentResult | null) => {
    if (!acc) {
      setNotice("Didn't catch that. Try again, a little louder and closer to the mic.");
      setPhase("ready");
      return;
    }
    const words = acc.transcript ? judge(guest.line, acc.transcript) : 0;
    const p = acc.probs[guest.accent] ?? 0;
    const accentPct = Math.round(p * 100);
    const wordsOk = words >= WORDS_PASS;
    const accentOk = p >= ACCENT_PASS;
    let roast = guest.confused;
    let tip = "";
    if (!wordsOk) {
      roast = "Those weren't even my words!";
      tip = "Say the actual line, word for word.";
    } else if (!accentOk && acc.top === guest.accent) {
      roast = "Ooh, so close. More flavour!";
      tip = "Close! Lay the accent on thicker.";
    } else if (!accentOk) {
      roast = ROASTS[acc.top];
      tip = `That sounded more ${ACCENT_NAMES[acc.top]} than ${ACCENT_NAMES[guest.accent]}.`;
    }
    setResult({ accent: accentPct, words, sounded: acc.top, transcript: acc.transcript, roast, tip });
    setMeter(accentPct);
    if (wordsOk && accentOk) {
      const firstTry = triesRef.current === TRIES;
      const newStreak = firstTry ? streak + 1 : 0;
      const extra = newStreak >= 2 ? (newStreak - 1) * 50 : 0;
      setStreak(newStreak);
      setBestStreak((b) => Math.max(b, newStreak));
      setBonus(extra);
      setPoints((pts) => pts + POINTS[TRIES - triesRef.current] + extra);
      setServed((n) => n + 1);
      setConfetti((c) => c + 1);
      sfx.win();
      if (extra) setTimeout(() => sfx.streak(), 450);
      setPhase("pass");
    } else {
      setStreak(0);
      setBonus(0);
      setTries((n) => n - 1);
      triesRef.current -= 1;
      sfx.lose();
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
    setResult(null);
    setPhase("listening");
    const rec = new Recorder();
    recRef.current = rec;
    rec
      .start((rms) => setLevel(rms))
      .then(async (pcm) => {
        setLevel(0);
        takeRef.current = pcm;
        setHasTake(true);
        setMeter(0);
        setPhase("judging");
        sfx.drumroll(3);
        let acc: AccentResult | null = null;
        try {
          acc = await judgeOnServer(pcm);
        } catch {
          setNotice("The judge didn't answer. Check your connection and try again.");
          setPhase("ready");
          return;
        }
        finishAttempt(acc);
      })
      .catch(() => {
        setNotice("The microphone is blocked. Allow it in your browser, then tap the mic again.");
        setPhase("ready");
      });
  };

  const replay = () => {
    if (takeRef.current) playBack(takeRef.current);
  };

  const skip = () => {
    if (phase !== "ready") return;
    setTries(0);
    triesRef.current = 0;
    setStreak(0);
    setPhase("giveup");
  };

  const rank = RANKS.find((r) => served / order.length >= r.min) ?? RANKS[RANKS.length - 1];

  const brag = async () => {
    const text = `We're "${rank.title}" at Who's at the Table? ${served}/${order.length} guests served, ${points} points. Bet your crew can't beat it: ${window.location.href.split(/[?#]/)[0]}`;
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
  const x = atDoor || leaving ? DOOR_X : SEAT_X;
  const seated = ["sit", "ready", "listening", "judging", "pass", "fail", "giveup"].includes(phase);
  const walking = phase === "walk-in" || phase === "walk-out";
  const visible = playing && phase !== "gone";
  const doorOpen = playing && phase !== "gone";
  const mood: Mood = phase === "pass" || phase === "giveup" ? "happy" : phase === "fail" ? "confused" : "neutral";
  const bubble = phase === "pass" ? guest.thanks : phase === "fail" ? result?.roast || guest.confused : phase === "giveup" ? guest.goodbye : phase === "listening" ? "I'm listening…" : "";
  const walkMs = phase === "walk-out" ? ms(2300) : ms(2200);
  const react = phase === "pass" ? "cheer" : phase === "fail" ? "puzzled" : phase === "listening" ? "lean" : "";

  const guestStyle: React.CSSProperties = {
    transform: `translateX(${x}px) translateY(${seated ? 38 : 0}px) scaleX(${leaving ? -1 : 1})`,
    opacity: visible ? 1 : 0,
    transition: walking ? `transform ${walkMs}ms linear, opacity ${ms(400)}ms` : `transform ${ms(420)}ms ease-out, opacity ${ms(400)}ms`,
  };

  const micReady = canRecord && (phase === "ready" || phase === "listening");
  const showMeter = phase === "judging" || ((phase === "pass" || phase === "fail") && result);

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
            <div className={`bob ${react}`}>
              <GuestArt id={guest.id} mood={mood} />
            </div>
          </div>
          {phase === "fail" && (
            <div className="qmarks" aria-hidden="true">
              <span>?</span>
              <span>?</span>
              <span>?</span>
            </div>
          )}

          <div className="table-top" />
          <div className="table-front" />
          <div className="table-leg l" />
          <div className="table-leg r" />
          <div className="cup" />
          <div className="cup-handle" />
          <div className="plate" />

          {bubble && (
            <div className={`bubble ${phase === "listening" ? "soft" : ""}`} key={phase + idx + (result?.roast ?? "")} data-testid="bubble">
              {bubble}
            </div>
          )}

          {showMeter && (
            <div className={`meter ${phase}`} data-testid="meter">
              <div className="meter-label">
                <span>Accent-o-meter</span>
                <strong>{phase === "judging" ? "…" : `${result?.accent ?? 0}% ${ACCENT_NAMES[guest.accent]}`}</strong>
              </div>
              <div className="meter-track">
                <div className={`meter-fill ${phase === "judging" ? "spin" : ""}`} style={{ width: phase === "judging" ? "100%" : `${Math.max(2, meter)}%` }} />
                <div className="meter-pass" style={{ left: `${ACCENT_PASS * 100}%` }} />
              </div>
            </div>
          )}

          {(phase === "pass" || phase === "fail") && result && (
            <div className={`verdict ${phase}`} data-testid="verdict">
              {phase === "pass" ? `Nailed it · ${result.accent}% ${ACCENT_NAMES[guest.accent]}` : result.words < WORDS_PASS ? "Wrong words" : `Sounded ${ACCENT_NAMES[result.sounded]} · ${result.accent}% ${ACCENT_NAMES[guest.accent]}`}
            </div>
          )}
          {phase === "pass" && bonus > 0 && (
            <div className="streak-pop" key={"s" + idx}>
              <Flame /> Streak x{streak} · +{bonus}
            </div>
          )}
          {phase === "pass" && <Confetti seed={confetti} />}

          <div className="logo">Who&apos;s at the Table?</div>
        </div>
      </div>

      <section className="card" aria-live="polite">
        {screen === "title" && (
          <div className="intro">
            <h1>Who&apos;s at the Table?</h1>
            <p className="lede">
              A guest walks in and sits down. Your team has to figure out where they&apos;re from and say their line in their accent. The game listens to how you sound, not just the words. Three tries per guest, and first-try streaks earn bonus points.
            </p>
            <button className="primary" onClick={start} data-testid="start">
              Open the door
            </button>
            {!canRecord && <p className="warn">This browser can&apos;t use the microphone. Play in Chrome, Edge or Safari.</p>}
            <p className="fine">Gather your friends around one screen and turn the sound up. Every guest is drawn with love, so laugh with them, never at them.</p>
          </div>
        )}

        {screen === "play" && (
          <div className="turn">
            <div className="hud">
              <span>
                Guest {idx + 1} of {order.length}
              </span>
              <Hearts left={tries} />
              {streak >= 2 && (
                <span className="streak" data-testid="streak">
                  <Flame /> x{streak}
                </span>
              )}
              <span className="pts" data-testid="points">
                {points} pts
              </span>
              <button className="icon" onClick={toggleMute} aria-label={muted ? "Turn sound on" : "Mute"}>
                <SpeakerIcon off={muted} />
              </button>
            </div>

            {phase === "pass" || phase === "giveup" || phase === "walk-out" || phase === "gone" ? (
              <div className="reveal" data-testid="reveal">
                <span className="small">That was</span>
                <strong>{guest.name}</strong>
                <span>
                  {guest.from} · {guest.blurb}
                </span>
                {hasTake && (
                  <button className="link left" onClick={replay}>
                    Hear your winning take
                  </button>
                )}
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
                      ? "Listening… speak now, then stop talking to finish"
                      : phase === "judging"
                        ? "The guest is thinking it over…"
                        : notice || (result ? `${result.tip} ${result.transcript ? `Heard: “${result.transcript}”` : ""}` : " ")}
                  </p>
                  {hasTake && (phase === "ready" || phase === "fail") && (
                    <button className="link left" onClick={replay} data-testid="replay">
                      Hear yourself
                    </button>
                  )}
                </div>
                <div className="mic-wrap">
                  <button
                    style={{ ["--lvl" as string]: Math.min(1, level * 12).toFixed(2) }}
                    className={`mic ${phase === "listening" ? "on" : ""}`}
                    onClick={listen}
                    disabled={!micReady}
                    aria-label={phase === "listening" ? "Stop and judge" : "Tap and speak"}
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
            <span className="small">Your team is…</span>
            <h1>{rank.title}</h1>
            <p className="lede">
              {rank.line} You made <strong>{served}</strong> of {order.length} guests feel at home and scored <strong>{points}</strong> points{bestStreak >= 2 ? `, with a best streak of ${bestStreak}` : ""}.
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
