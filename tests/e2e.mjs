// End-to-end tests with REAL accented speech fed into Chrome as the microphone.
// Clips in tests/audio are held-out Speech Accent Archive speakers (not used to train the judge).
// The words check uses a fake speech-to-text that returns the right line (or a wrong one), so the
// accent judge is what decides.
// Usage: node tests/e2e.mjs http://localhost:3000 /tmp/shots
import { chromium } from "playwright-core";
import { resolve } from "node:path";

const base = process.argv[2] || "http://localhost:3000";
const shots = process.argv[3] || "/tmp/shots";
const fails = [];
const check = (ok, msg) => { console.log(`${ok ? "PASS" : "FAIL"} ${msg}`); if (!ok) fails.push(msg); };

async function open(voice, guests, viewport = { width: 1280, height: 900 }) {
  const browser = await chromium.launch({
    executablePath: "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${resolve("tests/audio/" + voice + ".wav")}`],
  });
  const page = await browser.newPage({ viewport });
  page.on("pageerror", (e) => fails.push("page error: " + e.message));
  // Accent: judged for real by the server. Words: the clips read a different paragraph, so the test
  // swaps the server's transcript for the guest's line (or a wrong one) to isolate the accent judge.
  page.__mode = "right";
  await page.route("**/api/judge", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch();
    const json = await response.json();
    if (json.ok) {
      page.__heard = json.transcript;
      const line = (await page.textContent('[data-testid="line"]')).replace(/[“”]/g, "");
      json.transcript = page.__mode === "right" ? line : "banana pancakes are my favourite thing";
    }
    await route.fulfill({ response, json });
  });
  await page.goto(`${base}/?speed=4&guests=${guests}`);
  await page.click('[data-testid="start"]');
  return { browser, page };
}

// Speaks once; retries if the recording caught too little speech (no try is lost then).
async function attempt(page) {
  for (let i = 0; i < 4; i++) {
    await page.waitForSelector('[data-testid="mic"]:not([disabled])', { timeout: 60000 });
    await page.click('[data-testid="mic"]');
    const out = await page.waitForFunction(() => {
      const v = document.querySelector('[data-testid="verdict"]')?.textContent;
      if (v) return v;
      const h = document.querySelector('[data-testid="heard"]')?.textContent || "";
      const ready = !document.querySelector('[data-testid="mic"]')?.disabled && document.querySelector('[data-testid="guest"]')?.dataset.phase === "ready";
      return ready && /Didn't catch/.test(h) ? "RETRY" : false;
    }, null, { timeout: 60000 });
    const v = await out.jsonValue();
    if (v !== "RETRY") return v;
  }
  return "no verdict";
}

async function waitNextGuest(page, n) {
  await page.waitForFunction((k) => document.querySelector(".hud span")?.textContent?.includes(`Guest ${k} of`), n, { timeout: 30000 });
}

// 1. A real Indian English speaker: passes Paaji, fails Dolly (Texas).
{
  const { browser, page } = await open("indian", "paaji,dolly");
  const v1 = await attempt(page);
  check(v1.includes("Nailed"), `Indian speaker -> Paaji: ${v1}`);
  check(/stella/i.test(page.__heard || ""), `server Whisper transcribed the real recording: "${(page.__heard || "").slice(0, 60)}…"`);
  await page.screenshot({ path: `${shots}/a-indian-paaji.png` });
  await waitNextGuest(page, 2);
  const v2 = await attempt(page);
  check(!v2.includes("Nailed"), `Indian speaker -> Dolly (should fail): ${v2}`);
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${shots}/b-indian-dolly.png` });
  await browser.close();
}

// 2. A real American speaker: passes Dolly, fails Paaji three times, wrong words fail too, end screen tallies.
{
  const { browser, page } = await open("us", "dolly,paaji");
  page.__mode = "wrong";
  const w = await attempt(page);
  check(w.includes("Wrong words"), `American speaker, wrong words -> Dolly: ${w}`);
  page.__mode = "right";
  const v1 = await attempt(page);
  check(v1.includes("Nailed"), `American speaker -> Dolly: ${v1}`);
  check((await page.textContent('[data-testid="points"]')).startsWith("70"), "second-try pass scores 70");
  await waitNextGuest(page, 2);
  const vs = [];
  for (let t = 0; t < 3; t++) { vs.push(await attempt(page)); await page.waitForTimeout(300); }
  check(vs.every((v) => !v.includes("Nailed")), `American speaker -> Paaji x3 (should all fail): ${vs.join(" | ")}`);
  await page.waitForSelector('[data-testid="end"]', { timeout: 30000 });
  const end = (await page.textContent('[data-testid="end"]')).replace(/\s+/g, " ");
  check(/made 1 of 2/.test(end) && /70 points/.test(end), `end screen: ${end.slice(0, 80)}`);
  await browser.close();
}

// 3. Other accents against their own guest and a wrong one.
for (const [voice, own, other] of [["scotland", "hamish", "mick"], ["australia", "mick", "hamish"], ["african", "ngozi", "dolly"], ["arabic", "khalid", "hamish"]]) {
  const { browser, page } = await open(voice, `${own},${other}`);
  let v1 = await attempt(page);
  for (let t = 1; t < 3 && !v1.includes("Nailed"); t++) { await page.waitForTimeout(300); v1 = await attempt(page); }
  check(v1.includes("Nailed"), `${voice} speaker -> ${own} (3 tries allowed): ${v1}`);
  await waitNextGuest(page, 2);
  const v2 = await attempt(page);
  check(!v2.includes("Nailed"), `${voice} speaker -> ${other} (should fail): ${v2}`);
  await browser.close();
}

// 4. Phone layout
{
  const { browser, page } = await open("us", "dolly", { width: 390, height: 844 });
  await page.waitForSelector('[data-testid="mic"]:not([disabled])');
  await page.screenshot({ path: `${shots}/c-phone.png`, fullPage: true });
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)), "no sideways scroll on a phone");
  await browser.close();
}

console.log(fails.length ? `\n${fails.length} FAILED:\n` + fails.join("\n") : "\nALL PASSED");
process.exit(fails.length ? 1 : 0);
