import { describe, expect, it } from "vitest";
import { type LaunchEnv, launch, MESSAGES } from "./launch";
import type { Pairing } from "./domain/pc-copy";
import { newKey } from "./domain/restore-link";

const TABS = ["home", "budget", "settings", "amelie"];

function fakeBrowser(hash: string, opts: { answer?: boolean; pcCopy?: Pairing; amelie?: string; restoreFails?: boolean } = {}) {
  const log = { hashes: [] as string[], asked: [] as string[], alerts: [] as string[], restored: 0 };
  let pcCopy = opts.pcCopy ?? null;
  let amelie = opts.amelie ?? null;
  const env: LaunchEnv = {
    hash,
    replaceHash: (h) => void log.hashes.push(h),
    confirm: (q) => {
      log.asked.push(q);
      return opts.answer ?? true;
    },
    alert: (m) => void log.alerts.push(m),
    isTab: (id) => TABS.includes(id),
    pcCopy: { pairing: () => pcCopy, pair: (p) => void (pcCopy = p) },
    amelie: { get: () => amelie, save: (k) => void (amelie = k) },
    restore: () => {
      log.restored++;
      return opts.restoreFails ? Promise.reject(new Error("gone")) : Promise.resolve();
    },
  };
  return { env, log, pcCopy: () => pcCopy, amelie: () => amelie };
}

const p = { token: newKey(), key: newKey() };
const k = newKey();
const flushPromises = () => new Promise((r) => setTimeout(r, 0));

describe("launch", () => {
  it("opens a plain tab, and Home for anything unknown", () => {
    expect(launch(fakeBrowser("#budget").env)).toBe("budget");
    expect(launch(fakeBrowser("#nope").env)).toBe("home");
    expect(launch(fakeBrowser("").env)).toBe("home");
  });

  it("PC copy link: takes the key out of the address first, asks, pairs, and opens on Settings", () => {
    const b = fakeBrowser(`#pair=${p.token}.${p.key}`);
    expect(launch(b.env)).toBe("settings");
    expect(b.log.hashes).toEqual(["#home", "#settings"]);
    expect(b.log.asked).toEqual([MESSAGES.pcCopyAsk]);
    expect(b.pcCopy()).toEqual(p);
  });

  it("Amelie link: pairs and opens straight on the Amelie tab", () => {
    const b = fakeBrowser(`#amelie=${k}`);
    expect(launch(b.env)).toBe("amelie");
    expect(b.amelie()).toBe(k);
    expect(b.log.hashes.every((h) => !h.includes(k))).toBe(true);
  });

  it("Cancel saves nothing and opens on Home with the key gone", () => {
    const b = fakeBrowser(`#amelie=${k}`, { answer: false });
    expect(launch(b.env)).toBe("home");
    expect(b.amelie()).toBeNull();
    expect(b.log.hashes.at(-1)).toBe("#home");
  });

  it("warns before replacing a pairing, and doesn't ask again for the same one", () => {
    const other = { token: newKey(), key: newKey() };
    const replacing = fakeBrowser(`#pair=${p.token}.${p.key}`, { pcCopy: other });
    launch(replacing.env);
    expect(replacing.log.asked).toEqual([MESSAGES.pcCopyAsk + MESSAGES.replaces]);

    const same = fakeBrowser(`#amelie=${k}`, { amelie: k });
    expect(launch(same.env)).toBe("amelie");
    expect(same.log.asked).toEqual([]);
    expect(same.log.alerts).toEqual([MESSAGES.amelieAlready]);
  });

  it("says a cut-off pairing link is incomplete", () => {
    const b = fakeBrowser(`#pair=${p.token}.${p.key.slice(0, 10)}`);
    expect(launch(b.env)).toBe("home");
    expect(b.log.alerts).toEqual([MESSAGES.incomplete]);
    expect(b.log.hashes).toEqual(["#home", "#home"]);
  });

  it("Restore link: opens on Home, loads in the background, and reports an expired link", async () => {
    const ok = fakeBrowser(`#restore=abc.${k}`);
    expect(launch(ok.env)).toBe("home");
    expect(ok.log.restored).toBe(1);

    const gone = fakeBrowser(`#restore=abc.${k}`, { restoreFails: true });
    launch(gone.env);
    await flushPromises();
    expect(gone.log.alerts).toEqual([MESSAGES.restoreFailed]);
  });
});
