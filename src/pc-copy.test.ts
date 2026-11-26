import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Task } from "./domain/data";
import { encryptWith, newKey } from "./domain/restore-link";
import { memoryStorage } from "./persistence";
import { createPcCopy, type PcCopyEnv, WAIT_MS } from "./pc-copy";
import { NOT_PAIRED } from "./saved-pairing";

const INBOX_BASE = "https://inbox.example/waypoint";
const INBOX_URL = INBOX_BASE + "/inbox";
const TO_PHONE_URL = INBOX_BASE + "/to-phone";
const pairing = { token: newKey(), key: newKey() };
const task = (id: string): Task => ({ id, title: "Pay tuition", due: "2026-12-17", done: false, note: "", from: "email" });

interface Waiting {
  id: string;
  file: string;
}

// A fake browser and inbox. `waiting` is what the inbox holds for the phone; `down` makes the network fail.
function fakeBrowser(opts: { paired?: boolean; waiting?: Waiting[]; status?: number } = {}) {
  const storage = memoryStorage();
  if (opts.paired !== false) storage.setItem("waypoint-pc-copy", JSON.stringify(pairing));
  const net = { down: false, status: opts.status ?? 200, puts: 0, deleted: [] as string[], waiting: opts.waiting ?? [] };
  const tasks: Task[] = [];
  let change: () => void = () => undefined;
  let online: () => void = () => undefined;
  let visible: () => void = () => undefined;
  const env: PcCopyEnv = {
    inboxBase: INBOX_BASE,
    storage,
    fetch: (url, init) => {
      if (net.down) return Promise.reject(new TypeError("Failed to fetch"));
      if (new Headers(init?.headers).get("Authorization") !== `Bearer ${pairing.token}`) return Promise.resolve(new Response("", { status: 401 }));
      if (net.status !== 200) return Promise.resolve(new Response("", { status: net.status }));
      if (url === INBOX_URL && init?.method === "PUT") net.puts++;
      if (url === TO_PHONE_URL) return Promise.resolve(Response.json(net.waiting));
      if (init?.method === "DELETE") net.deleted.push(decodeURIComponent(url.slice(TO_PHONE_URL.length + 1)));
      return Promise.resolve(new Response(""));
    },
    dataJson: () => '{"v":1}',
    onChange: (cb) => void (change = cb),
    hasTask: (id) => tasks.some((t) => t.id === id),
    addTask: (t) => void tasks.push(t),
    onOnline: (cb) => void (online = cb),
    onVisible: (cb) => void (visible = cb),
    now: () => new Date("2026-11-20T12:00:00Z"),
  };
  return { env, storage, net, tasks, change: () => change(), online: () => online(), visible: () => visible() };
}

// Waits until `done()` (a send or pickup finished). Encryption runs on real time (Web Crypto), so wait
// on the real event loop, not the fake clock; a fixed number of turns was too few under a busy test run.
const settle = async (done: () => boolean) => {
  const until = Date.now() + 2000;
  while (!done() && Date.now() < until) await new Promise((r) => setImmediate(r));
};

// Only the 4-second wait is faked; everything else runs for real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
});

describe("PC copy", () => {
  it("sends one copy a few seconds after several quick changes", async () => {
    const b = fakeBrowser();
    createPcCopy(b.env).start();
    b.change();
    b.change();
    await vi.advanceTimersByTimeAsync(WAIT_MS - 1);
    b.change();
    expect(b.net.puts).toBe(0);
    await vi.advanceTimersByTimeAsync(WAIT_MS);
    await settle(() => b.net.puts > 0);
    expect(b.net.puts).toBe(1);
  });

  it("does nothing when not paired", async () => {
    const b = fakeBrowser({ paired: false });
    createPcCopy(b.env).start();
    b.change();
    await vi.advanceTimersByTimeAsync(WAIT_MS * 2);
    expect(b.net.puts).toBe(0);
  });

  it("after a failed send, retries when the phone comes back online or into view", async () => {
    const b = fakeBrowser();
    const pc = createPcCopy(b.env);
    pc.start();
    b.net.down = true;
    await pc.sendNow();
    expect(pc.status().error).toBe("Offline, or the inbox is down.");
    b.net.down = false;
    b.online();
    await vi.advanceTimersByTimeAsync(WAIT_MS);
    await settle(() => pc.status().sentAt !== "");
    expect(b.net.puts).toBe(1);
    expect(pc.status().error).toBe("");
    expect(pc.status().sentAt).toBe("2026-11-20T12:00:00.000Z");
  });

  it("says the phone isn't paired anymore when the inbox refuses the token", async () => {
    const b = fakeBrowser({ status: 401 });
    const pc = createPcCopy(b.env);
    await pc.sendNow();
    expect(pc.status().error).toBe(NOT_PAIRED);
  });

  it("adds waiting Tasks once, and deletes them from the inbox after adding", async () => {
    const t = task("t1");
    const file = await encryptWith(JSON.stringify(t), pairing.key);
    const b = fakeBrowser({ waiting: [{ id: "a", file }, { id: "b", file }] });
    await createPcCopy(b.env).collect();
    expect(b.tasks).toEqual([t]);
    expect(b.net.deleted).toEqual(["a", "b"]); // the duplicate is still cleared from the inbox
  });

  it("leaves a Task it can't open on the inbox", async () => {
    const file = await encryptWith(JSON.stringify(task("t2")), newKey());
    const b = fakeBrowser({ waiting: [{ id: "bad", file }, { id: "junk", file: "not-encrypted" }] });
    await createPcCopy(b.env).collect();
    expect(b.tasks).toEqual([]);
    expect(b.net.deleted).toEqual([]);
  });

  it("unpair stops the waiting send and forgets the pairing", async () => {
    const b = fakeBrowser();
    const pc = createPcCopy(b.env);
    pc.start();
    b.change();
    pc.unpair();
    await vi.advanceTimersByTimeAsync(WAIT_MS * 2);
    expect(b.net.puts).toBe(0);
    expect(pc.pairing()).toBeNull();
    expect(b.storage.getItem("waypoint-pc-copy")).toBeNull();
    expect(pc.status().paired).toBe(false);
  });
});
