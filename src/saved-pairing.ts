// A Saved pairing: a credential this device got once from a pairing link, kept in storage, plus
// requests made with it. Shared by PC copy (ADR 0006) and Amelie (ADR 0008), so both remember,
// forget and report failures the same way. Storage and fetch are passed in; tests pass fakes.
import { createRoot, createSignal, type Accessor } from "solid-js";
import { NOT_PAIRED } from "./domain/inbox";

export interface PairingStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export type { Fetch } from "./domain/inbox";
import type { Fetch } from "./domain/inbox";
export { NOT_PAIRED };

export interface SavedPairing<T> {
  /** The credential, or null when not paired. */
  get(): T | null;
  /** Reactive: whether this device is paired. */
  paired: Accessor<boolean>;
  save(value: T): void;
  forget(): void;
  /**
   * fetch with `Authorization: Bearer <token>`. Throws Error(unreachable) when the network fails,
   * Error(NOT_PAIRED) on 401, and Error("… answered <status>") on any other failure.
   */
  request(url: string, init?: RequestInit): Promise<Response>;
}

export interface SavedPairingOptions<T> {
  storage: PairingStorage;
  fetch: Fetch;
  /** Storage key. */
  key: string;
  parse(text: string | null): T | null;
  serialize(value: T): string;
  token(value: T): string;
  /** Message when the other end can't be reached, e.g. "Can't reach your PC. Is it on?". */
  unreachable: string;
}

export function savedPairing<T>(o: SavedPairingOptions<T>): SavedPairing<T> {
  // Some browsers throw on touching storage when site data is blocked: then the pairing lasts until the page closes.
  const attempt = (f: () => void) => {
    try {
      f();
    } catch {
      // storage blocked
    }
  };
  let value: T | null = null;
  attempt(() => (value = o.parse(o.storage.getItem(o.key))));
  const [paired, setPaired] = createRoot(() => createSignal(value !== null));

  return {
    get: () => value,
    paired,
    save(v) {
      value = v;
      attempt(() => o.storage.setItem(o.key, o.serialize(v)));
      setPaired(true);
    },
    forget() {
      value = null;
      attempt(() => o.storage.removeItem(o.key));
      setPaired(false);
    },
    async request(url, init) {
      if (value === null) throw new Error(NOT_PAIRED);
      const headers = new Headers(init?.headers);
      headers.set("Authorization", `Bearer ${o.token(value)}`);
      let res: Response;
      try {
        res = await o.fetch(url, { ...init, headers });
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") throw e;
        throw new Error(o.unreachable, { cause: e });
      }
      if (res.status === 401) throw new Error(NOT_PAIRED);
      if (!res.ok) throw new Error(`It answered ${String(res.status)}.`);
      return res;
    },
  };
}
