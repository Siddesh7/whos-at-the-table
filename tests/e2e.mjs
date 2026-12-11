// End-to-end run of a whole dinner with a fake microphone.
// Usage: node tests/e2e.mjs http://localhost:3000
import { chromium } from "playwright-core";

const base = process.argv[2] || "http://localhost:3000";
const shots = process.argv[3] || "/tmp/shots";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) fails.push(msg); };

async function newPage(viewport) {
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e) => fails.push("page error: " + e.message));
  await page.addInitScript(() => {
    window.__mode = "right";
    window.__langs = [];
    class FakeRec {
      constructor() { this.lang = ""; this.interimResults = false; this.continuous = false; }
      start() {
        window.__langs.push(this.lang);
        const line = (document.querySelector('[data-testid="line"]')?.textContent || "").replace(/[“”]/g, "");
        const mode = window.__mode;
        setTimeout(() => {
          if (mode === "silent") { this.onerror?.({ error: "no-speech" }); this.onend?.(); return; }
          const text = mode === "right" ? line.replace("Bhai", "by").replace("jollof", "jolly") : "banana pancakes are my favourite thing";
          const half = text.split(" ").slice(0, 4).join(" ");
          const mk = (t, fin) => { const r = [{ transcript: t }]; r.isFinal = fin; return r; };
          this.onresult?.({ resultIndex: 0, results: [mk(half, false)] });
          setTimeout(() => { this.onresult?.({ resultIndex: 0, results: [mk(text, true)] }); this.onend?.(); }, 60);
        }, 80);
      }
      stop() {}
      abort() {}
    }
    window.webkitSpeechRecognition = FakeRec;
    window.SpeechRecognition = FakeRec;
  });
  return page;
}

const page = await newPage({ width: 1280, height: 900 });
await page.goto(base + "/?speed=6");
await page.screenshot({ path: `${shots}/01-title.png` });
await page.click('[data-testid="start"]');
await page.waitForFunction(() => document.querySelector('[data-testid="guest"]')?.dataset.phase === "walk-in");
await page.waitForTimeout(150);
await page.screenshot({ path: `${shots}/02-walking.png` });
await page.waitForSelector('[data-testid="mic"]:not([disabled])');
await page.screenshot({ path: `${shots}/03-seated.png` });

// Guest 1: silent, then wrong, then right.
await page.evaluate(() => (window.__mode = "silent"));
await page.click('[data-testid="mic"]');
await page.waitForFunction(() => /Didn't catch/.test(document.querySelector('[data-testid="heard"]')?.textContent || ""));
check(true, "silence asks to try again without losing a try");
await page.evaluate(() => (window.__mode = "wrong"));
await page.click('[data-testid="mic"]');
await page.waitForSelector('[data-testid="verdict"]');
check((await page.textContent('[data-testid="verdict"]')).includes("Not quite"), "wrong line is judged Not quite");
await page.screenshot({ path: `${shots}/04-fail.png` });
check(!!(await page.$('[data-testid="bubble"]')), "guest asks again when confused");
await page.waitForSelector('[data-testid="mic"]:not([disabled])');
await page.evaluate(() => (window.__mode = "right"));
await page.click('[data-testid="mic"]');
await page.waitForFunction(() => document.querySelector('[data-testid="verdict"]')?.textContent?.includes("Nailed"));
await page.screenshot({ path: `${shots}/05-pass.png` });
check((await page.textContent('[data-testid="points"]')).startsWith("70"), "second-try pass scores 70");
check(!!(await page.$('[data-testid="reveal"]')), "guest is revealed after a pass");

// Remaining guests: right first time, except one we fail three times.
for (let g = 2; g <= 6; g++) {
  await page.waitForFunction((n) => document.querySelector(".hud span")?.textContent?.includes(`Guest ${n} of`), g, { timeout: 20000 });
  await page.waitForSelector('[data-testid="mic"]:not([disabled])', { timeout: 20000 });
  await page.screenshot({ path: `${shots}/06-guest${g}.png`, clip: { x: 500, y: 150, width: 460, height: 300 } });
  if (g === 4) {
    await page.evaluate(() => (window.__mode = "wrong"));
    for (let t = 0; t < 3; t++) {
      await page.waitForSelector('[data-testid="mic"]:not([disabled])', { timeout: 20000 });
      await page.click('[data-testid="mic"]');
      await page.waitForSelector('[data-testid="verdict"]');
      await page.waitForTimeout(50);
    }
    await page.waitForFunction(() => !!document.querySelector('[data-testid="reveal"]'), null, { timeout: 20000 });
    check(true, "three misses send the guest home");
    await page.evaluate(() => (window.__mode = "right"));
  } else {
    await page.click('[data-testid="mic"]');
    await page.waitForFunction(() => document.querySelector('[data-testid="verdict"]')?.textContent?.includes("Nailed"));
  }
}
await page.waitForSelector('[data-testid="end"]', { timeout: 20000 });
const endText = await page.textContent('[data-testid="end"]');
check(/made 5 of 6/.test(endText) && /470/.test(endText), `end screen tally: ${endText.replace(/\s+/g, " ").slice(0, 90)}`);
await page.screenshot({ path: `${shots}/07-end.png` });
const langs = await page.evaluate(() => window.__langs);
check(langs.some((l) => l === "en-IN") && langs.some((l) => l === "en-AU"), "recognizer switches language per guest: " + [...new Set(langs)].join(","));

// Phone layout
const phone = await newPage({ width: 390, height: 844 });
await phone.goto(base + "/?speed=6");
await phone.click('[data-testid="start"]');
await phone.waitForSelector('[data-testid="mic"]:not([disabled])');
await phone.screenshot({ path: `${shots}/08-phone.png`, fullPage: true });
const overflow = await phone.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
check(!overflow, "no sideways scroll on a phone");

// Browser without speech recognition
const deaf = await browser.newPage({ viewport: { width: 1000, height: 800 } });
await deaf.addInitScript(() => { delete window.webkitSpeechRecognition; delete window.SpeechRecognition; Object.defineProperty(window, "webkitSpeechRecognition", { value: undefined }); });
await deaf.goto(base);
await deaf.waitForTimeout(500);
check(/can.t hear you/.test(await deaf.textContent("main")), "unsupported browsers get a clear message");

await browser.close();
console.log(fails.length ? `\n${fails.length} FAILED:\n` + fails.join("\n") : "\nALL PASSED");
process.exit(fails.length ? 1 : 0);
