// View snapshot: loads scripts/snapshot/fixture.json (made-up data) into the app on a dev server,
// with the clock set to FROZEN_NOW, and writes every view's text to scripts/snapshot/views.txt.
// After a refactor, `npm run snapshot && git diff scripts/snapshot/views.txt` shows what changed on screen.
// Needs Chromium: set CHROME_PATH if it isn't at /usr/bin/chromium.
import { readFileSync, writeFileSync } from "node:fs";
import puppeteer, { type Page } from "puppeteer-core";
import { createServer } from "vite";

const FROZEN_NOW = "2026-11-20T12:00:00";
const DIR = new URL("snapshot/", import.meta.url);
const TABS = ["Home", "Budget", "Plan", "School", "TDY", "Settings"];

// Runs in the page before the app: the clock starts at FROZEN_NOW and keeps ticking from there
// (a clock that never moves hangs the page). Views only show days, so the output is stable.
function shiftClock(iso: string) {
  const Real = Date;
  const offset = new Real(iso).getTime() - Real.now();
  class Shifted extends Real {
    constructor(...args: [] | [string | number | Date] | [number, number, number?, number?, number?, number?, number?]) {
      if (args.length === 0) super(Real.now() + offset);
      else if (args.length === 1) super(args[0]);
      else super(...args);
    }
    static override now() {
      return Real.now() + offset;
    }
  }
  globalThis.Date = Shifted as DateConstructor; // eslint-disable-line @typescript-eslint/no-unsafe-type-assertion -- Shifted only narrows the constructor arguments the app uses
}

const mainText = (p: Page) => p.$eval("main", (m) => m.innerText);
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

const server = await createServer({ logLevel: "error", server: { port: 4199, strictPort: false, host: "127.0.0.1" } });
await server.listen();
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("vite didn't report a URL");

const browser = await puppeteer.launch({ executablePath: process.env["CHROME_PATH"] ?? "/usr/bin/chromium", args: ["--no-sandbox"] });
try {
  const p = await browser.newPage();
  await p.setViewport({ width: 400, height: 900, isMobile: true });
  await p.emulateTimezone("America/Chicago");
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.evaluateOnNewDocument(shiftClock, FROZEN_NOW);

  await p.evaluateOnNewDocument((json) => {
    localStorage.setItem("waypoint-data", json);
  }, readFileSync(new URL("fixture.json", DIR), "utf8"));
  await p.goto(url, { waitUntil: "load" });
  await p.waitForSelector("nav.tabs");

  let text = `Snapshot at ${FROZEN_NOW}\n`;
  for (const tab of TABS) {
    await p.click(`nav.tabs ::-p-text(${tab})`);
    await pause(150);
    text += `\n===== ${tab}\n${await mainText(p)}\n`;
    if (tab === "Budget") {
      await p.click('[aria-label="Previous month"]');
      await pause(150);
      text += `\n===== Budget (previous month)\n${await mainText(p)}\n`;
    }
    if (tab === "TDY") {
      await p.click("section.card.tap");
      await pause(150);
      text += `\n===== TDY trip\n${await mainText(p)}\n`;
    }
  }
  writeFileSync(new URL("views.txt", DIR), text);
  if (errors.length > 0) throw new Error(`page errors:\n${errors.join("\n")}`);
  console.log(`wrote scripts/snapshot/views.txt (${String(text.split("\n").length)} lines)`);
} finally {
  await browser.close();
  await server.close();
}
