// The inbox client: the one place that knows how to talk to the PC copy inbox on the Aware server
// (ADR 0006, 0007; the server side is server/inbox.ts). Used by the phone (src/pc-copy.ts) and by the
// PC's scripts (pc-copy-pull, pc-copy-pair, email-tasks), so the URLs, the token, the encryption, the
// waiting-Task list and what each status means live here and nowhere else.
// Imports use .ts so Node scripts can run it directly.
import { parseTask, type Task } from "./data.ts";
import type { Pairing } from "./pc-copy.ts";
import { decryptBackup, encryptWith } from "./restore-link.ts";

export const NOT_PAIRED = "This phone isn't paired anymore. Scan the code on your PC again.";
export const UNREACHABLE = "Offline, or the inbox is down.";

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** A Task waiting for the phone; `task` is null when it can't be opened or isn't a Task. */
export interface Waiting {
  id: string;
  task: Task | null;
}

export interface Inbox {
  /** Phone → PC: the phone's data, encrypted. */
  sendCopy(json: string): Promise<void>;
  /** The latest copy the phone sent, decrypted, or null when it hasn't sent one yet. */
  latestCopy(): Promise<{ json: string; savedAt: Date } | null>;
  /** PC → phone: one Task. Throws when it isn't a valid Task, so a bad one never reaches the phone. */
  sendTask(task: Task): Promise<void>;
  waitingTasks(): Promise<Waiting[]>;
  /** The phone has added it (or can never use it). */
  removeTask(id: string): Promise<void>;
}

/**
 * Every method throws Error(UNREACHABLE) when the network fails, Error(NOT_PAIRED) when the inbox
 * refuses the token, and Error("The inbox answered <status>.") for anything else unexpected.
 */
/** `base` is the inbox address, from VITE_INBOX_BASE in .env.local (kept out of the repo). */
export function inbox(pairing: Pairing, opts: { fetch?: Fetch; base: string }): Inbox {
  const doFetch: Fetch = opts.fetch ?? ((url, init) => fetch(url, init));
  const { base } = opts;

  async function call(path: string, init: RequestInit = {}, okStatuses: number[] = []): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${pairing.token}`);
    let res: Response;
    try {
      res = await doFetch(base + path, { ...init, headers });
    } catch (e) {
      throw new Error(UNREACHABLE, { cause: e });
    }
    if (res.status === 401) throw new Error(NOT_PAIRED);
    if (!res.ok && !okStatuses.includes(res.status)) throw new Error(`The inbox answered ${String(res.status)}.`);
    return res;
  }
  const put = (path: string, body: string) => call(path, { method: "PUT", body, headers: { "Content-Type": "text/plain" } });

  return {
    async sendCopy(json) {
      await put("/inbox", await encryptWith(json, pairing.key));
    },
    async latestCopy() {
      const res = await call("/inbox", {}, [404]);
      if (res.status === 404) return null;
      return { json: await decryptBackup(await res.text(), pairing.key), savedAt: new Date(res.headers.get("X-Saved-At") ?? "") };
    },
    async sendTask(task) {
      const checked = parseTask(task);
      if (checked?.id !== task.id) throw new Error("that isn't a Task the phone can read");
      await put(`/to-phone/${encodeURIComponent(task.id)}`, await encryptWith(JSON.stringify(checked), pairing.key));
    },
    async waitingTasks() {
      const raw: unknown = await (await call("/to-phone")).json();
      if (!Array.isArray(raw)) return [];
      const list: readonly unknown[] = raw;
      const out: Waiting[] = [];
      for (const item of list) {
        if (typeof item !== "object" || item === null || !("id" in item) || !("file" in item)) continue;
        const { id, file } = item;
        if (typeof id !== "string" || typeof file !== "string") continue;
        let task: Task | null = null;
        try {
          task = parseTask(JSON.parse(await decryptBackup(file, pairing.key)));
        } catch {
          // wrong key or damaged: stays null
        }
        out.push({ id, task });
      }
      return out;
    },
    async removeTask(id) {
      await call(`/to-phone/${encodeURIComponent(id)}`, { method: "DELETE" });
    },
  };
}
