// Checks the Claude-artifact dictation path with a fake runtime.
import { chromium } from "playwright-core";
const base = process.argv[2] || "http://localhost:3100";
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox"] });
const page = await browser.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.addInitScript(() => {
  delete window.webkitSpeechRecognition;
  const cbs = { p: [], f: [], s: [] };
  const d = {
    start() {
      setTimeout(() => {
        const line = document.querySelector('[data-testid="line"]').textContent.replace(/[“”]/g, "");
        cbs.p.forEach((c) => c({ text: line.slice(0, 10) }));
        cbs.f.forEach((c) => c({ text: line }));
      }, 100);
      return Promise.resolve();
    },
    stop() { return Promise.resolve(); },
    onPartial(c) { cbs.p.push(c); }, onFinal(c) { cbs.f.push(c); }, onState(c) { cbs.s.push(c); },
  };
  window.claude = { use: (n) => Promise.resolve(n === "dictation" ? d : null) };
});
await page.goto(base + "/?speed=6");
await page.click('[data-testid="start"]');
await page.waitForSelector('[data-testid="mic"]:not([disabled])');
await page.click('[data-testid="mic"]');
await page.waitForFunction(() => document.querySelector('[data-testid="verdict"]')?.textContent?.includes("Nailed"), null, { timeout: 10000 });
console.log(errs.length ? "FAIL " + errs.join(";") : "PASS dictation path judges and passes the guest");
await browser.close();
