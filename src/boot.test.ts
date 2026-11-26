import { describe, expect, it } from "vitest";
import { type BootEnv, startBackgroundServices, UPDATE_CHECK_MS } from "./boot";

function fakeBrowser(opts: { prod: boolean; controller?: unknown }) {
  const log = { registered: [] as string[], persisted: 0, reloads: 0, updates: 0, intervals: [] as number[] };
  let onControllerChange: () => void = () => undefined;
  let onVisible: () => void = () => undefined;
  const env: BootEnv = {
    prod: opts.prod,
    serviceWorker: {
      controller: opts.controller ?? null,
      addEventListener: (_type, listener) => {
        onControllerChange = listener;
      },
      register: (url) => {
        log.registered.push(url);
        return Promise.resolve({
          update: () => {
            log.updates++;
            return Promise.resolve();
          },
        });
      },
    },
    storage: {
      persist: () => {
        log.persisted++;
        return Promise.resolve(true);
      },
    },
    reload: () => {
      log.reloads++;
    },
    onVisible: (check) => {
      onVisible = check;
    },
    every: (ms) => {
      log.intervals.push(ms);
    },
  };
  return { env, log, takeOver: () => onControllerChange(), becomeVisible: () => onVisible() };
}

describe("startBackgroundServices", () => {
  it("registers the service worker and asks to keep storage in production", async () => {
    const b = fakeBrowser({ prod: true });
    await startBackgroundServices(b.env);
    expect(b.log.registered).toEqual(["/sw.js"]);
    expect(b.log.persisted).toBe(1);
    expect(b.log.intervals).toEqual([UPDATE_CHECK_MS]);
  });

  it("skips the service worker in development but still asks to keep storage", async () => {
    const b = fakeBrowser({ prod: false });
    await startBackgroundServices(b.env);
    expect(b.log.registered).toEqual([]);
    expect(b.log.persisted).toBe(1);
  });

  it("checks for an update when the app becomes visible", async () => {
    const b = fakeBrowser({ prod: true });
    await startBackgroundServices(b.env);
    b.becomeVisible();
    expect(b.log.updates).toBe(1);
  });

  it("reloads when a new worker takes over an existing one", async () => {
    const b = fakeBrowser({ prod: true, controller: {} });
    await startBackgroundServices(b.env);
    b.takeOver();
    expect(b.log.reloads).toBe(1);
  });

  it("doesn't reload when the first worker installs", async () => {
    const b = fakeBrowser({ prod: true });
    await startBackgroundServices(b.env);
    b.takeOver();
    expect(b.log.reloads).toBe(0);
  });

  it("still starts when the browser has no service worker or storage API", async () => {
    await expect(startBackgroundServices({ prod: true, reload: () => undefined, onVisible: () => undefined, every: () => undefined })).resolves.toBeUndefined();
  });
});

// d130b89 deleted the startup calls from main.tsx while editing nearby code, and nothing failed.
it("main.tsx starts the background services", async () => {
  const { readFile } = await import("node:fs/promises");
  const main = await readFile(new URL("main.tsx", import.meta.url), "utf8");
  expect(main).toMatch(/^void startBackgroundServices\(\{$/m);
});
