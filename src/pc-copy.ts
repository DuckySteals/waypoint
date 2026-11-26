// PC copy (ADR 0006): once paired, the app encrypts its data and sends it to the inbox a few seconds
// after each change, and again when it comes back online or into view after a failed send.
// The other way, only new Tasks come back (Tasks from email, ADR 0007): the phone picks them up when it
// opens or comes into view, adds the ones it doesn't have, and deletes them from the server.
// The phone's own copy stays the real one.
// createPcCopy takes the browser and the data as an env so tests can drive it; pcCopy is the live one.
import { createEffect, createRoot, createSignal, deep, snapshot, type Accessor } from "solid-js";
import type { Task } from "./domain/data";
import { inbox, UNREACHABLE } from "./domain/inbox";
import { type Pairing, parsePairing } from "./domain/pc-copy";
import { type Fetch, type PairingStorage, savedPairing } from "./saved-pairing";
import { data, setData, storage } from "./store";

export const WAIT_MS = 4000;
const SENT_KEY = "waypoint-pc-copy-sent";

export interface PcCopyStatus {
  paired: boolean;
  sentAt: string; // ISO time of the last good send, or ""
  error: string;
  sending: boolean;
}

export interface PcCopyEnv {
  /** The inbox address (VITE_INBOX_BASE). */
  inboxBase: string;
  storage: PairingStorage;
  fetch: Fetch;
  /** All the app's data as JSON text. */
  dataJson(): string;
  /** Calls back after each change to the data. */
  onChange(callback: () => void): void;
  hasTask(id: string): boolean;
  addTask(task: Task): void;
  onOnline(callback: () => void): void;
  onVisible(callback: () => void): void;
  now(): Date;
}

export interface PcCopy {
  status: Accessor<PcCopyStatus>;
  /** The saved pairing, or null. */
  pairing(): Pairing | null;
  /** Saves the pairing, sends a copy and picks up waiting Tasks. */
  pair(p: Pairing): void;
  unpair(): void;
  sendNow(): Promise<void>;
  collect(): Promise<void>;
  /** Starts watching for changes, coming online and coming into view. Call once. */
  start(): void;
}

export function createPcCopy(env: PcCopyEnv): PcCopy {
  const saved = savedPairing<Pairing>({
    storage: env.storage,
    fetch: env.fetch,
    key: "waypoint-pc-copy",
    parse: parsePairing,
    serialize: (p) => JSON.stringify(p),
    token: (p) => p.token,
    unreachable: UNREACHABLE,
  });
  const readSent = () => {
    try {
      return env.storage.getItem(SENT_KEY) ?? "";
    } catch {
      return "";
    }
  };
  const writeSent = (v: string | null) => {
    try {
      if (v === null) env.storage.removeItem(SENT_KEY);
      else env.storage.setItem(SENT_KEY, v);
    } catch {
      // storage blocked
    }
  };

  const [status, setStatus] = createRoot(() =>
    createSignal<PcCopyStatus>({ paired: saved.get() !== null, sentAt: readSent(), error: "", sending: false }),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  let failed = false;
  let collecting = false;

  async function sendNow() {
    clearTimeout(timer);
    const p = saved.get();
    if (!p) return;
    setStatus((s) => ({ ...s, sending: true }));
    try {
      await inbox(p, { fetch: env.fetch, base: env.inboxBase }).sendCopy(env.dataJson());
      const sentAt = env.now().toISOString();
      writeSent(sentAt);
      failed = false;
      setStatus((s) => ({ ...s, sentAt, error: "", sending: false }));
    } catch (e) {
      failed = true;
      setStatus((s) => ({ ...s, error: e instanceof Error ? e.message : String(e), sending: false }));
    }
  }

  // Adds the Tasks the PC left for this phone. One that can't be opened or read is left on the server
  // rather than deleted, so nothing is lost; the PC side notices it never gets picked up.
  async function collect() {
    const p = saved.get();
    if (!p || collecting) return;
    collecting = true;
    try {
      const box = inbox(p, { fetch: env.fetch, base: env.inboxBase });
      for (const { id, task } of await box.waitingTasks()) {
        if (!task) continue;
        if (!env.hasTask(task.id)) env.addTask(task);
        await box.removeTask(id);
      }
    } catch {
      // offline, the server is down or not paired: try again next time the app opens
    } finally {
      collecting = false;
    }
  }

  const schedule = () => {
    if (!saved.get()) return;
    clearTimeout(timer);
    timer = setTimeout(() => void sendNow(), WAIT_MS);
  };

  return {
    status,
    pairing: () => saved.get(),
    pair(p) {
      saved.save(p);
      setStatus((s) => ({ ...s, paired: true, error: "" }));
      void sendNow();
      void collect();
    },
    unpair() {
      clearTimeout(timer);
      saved.forget();
      writeSent(null);
      setStatus({ paired: false, sentAt: "", error: "", sending: false });
    },
    sendNow,
    collect,
    start() {
      env.onChange(schedule);
      void collect();
      env.onOnline(() => {
        if (failed) schedule();
        void collect();
      });
      env.onVisible(() => {
        if (failed) schedule();
        void collect();
      });
    },
  };
}

export const pcCopy = createPcCopy({
  inboxBase: import.meta.env.VITE_INBOX_BASE ?? "",
  storage,
  fetch: (url, init) => fetch(url, init),
  dataJson: () => JSON.stringify(snapshot(data)),
  onChange: (callback) => {
    createRoot(() => {
      createEffect(
        () => snapshot(deep(data)),
        () => {
          callback();
        },
      );
    });
  },
  hasTask: (id) => data.tasks.some((t) => t.id === id),
  addTask: (task) => setData((d) => void d.tasks.push(task)),
  onOnline: (callback) => addEventListener("online", callback),
  onVisible: (callback) =>
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") callback();
    }),
  now: () => new Date(),
});
