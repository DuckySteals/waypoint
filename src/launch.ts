// Launch: what the address the app was opened with asks for. A plain tab (#budget), a PC copy pairing
// link (#pair=, ADR 0006), an Amelie pairing link (#amelie=, ADR 0008) or a Restore link (#restore=, ADR 0003).
// Runs once, before the first render: it takes any key out of the address before anything else, asks,
// acts, and returns the tab to open on. A Restore link loads in the background afterwards.
// The browser is passed in; tests pass fakes.
import { parseAmelieFragment } from "./domain/amelie";
import { type Pairing, parsePairFragment } from "./domain/pc-copy";
import { parseRestoreFragment, type RestoreLink } from "./domain/restore-link";

export interface LaunchEnv {
  hash: string;
  replaceHash(hash: string): void;
  confirm(question: string): boolean;
  alert(message: string): void;
  isTab(id: string): boolean;
  pcCopy: { pairing(): Pairing | null; pair(p: Pairing): void };
  amelie: { get(): string | null; save(key: string): void };
  /** Loads a Restore link; rejects when it has expired or isn't Waypoint data. */
  restore(link: RestoreLink): Promise<void>;
}

export const MESSAGES = {
  pcCopyAsk: "Send an encrypted copy of your Waypoint data to your PC whenever it changes? Your phone keeps the real copy.",
  pcCopyAlready: "This phone is already paired for PC copy.",
  amelieAsk: "Connect Waypoint to Amelie and Code Watch on your PC?",
  amelieAlready: "This phone is already connected to Amelie.",
  replaces: " This replaces your current pairing.",
  incomplete: "That pairing link is incomplete. Scan the code on your PC again.",
  restoreFailed: "That restore link has expired or doesn't work. Ask for a new one.",
};

// Asks before pairing; returns whether this device is paired with `next` afterwards.
function offerPairing(env: LaunchEnv, current: boolean, same: boolean, ask: string, already: string, save: () => void): boolean {
  if (same) {
    env.alert(already);
    return true;
  }
  if (!env.confirm(ask + (current ? MESSAGES.replaces : ""))) return false;
  save();
  return true;
}

function decide(env: LaunchEnv): string {
  const hash = env.hash;
  if (hash.startsWith("#pair=")) {
    const p = parsePairFragment(hash);
    if (!p) return (env.alert(MESSAGES.incomplete), "home");
    const now = env.pcCopy.pairing();
    const same = now !== null && now.token === p.token && now.key === p.key;
    return offerPairing(env, now !== null, same, MESSAGES.pcCopyAsk, MESSAGES.pcCopyAlready, () => env.pcCopy.pair(p)) ? "settings" : "home";
  }
  if (hash.startsWith("#amelie=")) {
    const key = parseAmelieFragment(hash);
    if (!key) return (env.alert(MESSAGES.incomplete), "home");
    const now = env.amelie.get();
    return offerPairing(env, now !== null, now === key, MESSAGES.amelieAsk, MESSAGES.amelieAlready, () => env.amelie.save(key)) ? "amelie" : "home";
  }
  if (hash.startsWith("#restore=")) {
    const link = parseRestoreFragment(hash);
    if (!link) env.alert(MESSAGES.restoreFailed);
    else env.restore(link).catch(() => env.alert(MESSAGES.restoreFailed));
    return "home";
  }
  const tab = hash.slice(1);
  return env.isTab(tab) ? tab : "home";
}

/** Returns the tab to open on. Never leaves a key in the address or history. */
export function launch(env: LaunchEnv): string {
  const secret = /^#(pair|amelie|restore)=/.test(env.hash);
  if (secret) env.replaceHash("#home"); // before any question, so the key never stays on screen or in history
  const tab = decide(env);
  if (secret || tab !== env.hash.slice(1)) env.replaceHash("#" + tab);
  return tab;
}
