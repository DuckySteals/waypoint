// Amelie (ADR 0008): the paired key, calls to the Code Watch gateway on the PC, and the phone's own
// speech recognition and voice. Nothing here touches the user's Waypoint data.
import { createRoot, createSignal } from "solid-js";
import { parseAgents, parseCommits, parseAmelieKey, parseReply, parseSessions } from "./domain/amelie";
import { savedPairing } from "./saved-pairing";
import { storage } from "./store";

// The gateway address comes from VITE_AMELIE_GATEWAY in .env.local (kept out of the repo).
const GATEWAY_URL = import.meta.env.VITE_AMELIE_GATEWAY ?? "";

export const amelie = savedPairing<string>({
  storage,
  fetch: (url, init) => fetch(url, init),
  key: "waypoint-amelie",
  parse: parseAmelieKey,
  serialize: (k) => k,
  token: (k) => k,
  unreachable: "Can't reach your PC. Is it on?",
});

const getJson = async (path: string): Promise<unknown> => (await amelie.request(GATEWAY_URL + path)).json();
const postJson = async (path: string, body: unknown, signal?: AbortSignal): Promise<unknown> =>
  (await amelie.request(GATEWAY_URL + path, { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" }, ...(signal ? { signal } : {}) })).json();

export async function codeWatch() {
  const [sessions, agents, commits] = await Promise.all([getJson("/api/sessions"), getJson("/api/live"), getJson("/api/feed?days=2")]);
  return { sessions: parseSessions(sessions), agents: parseAgents(agents), commits: parseCommits(commits) };
}

let asking: AbortController | null = null;

export async function askAmelie(text: string, fresh: boolean): Promise<{ answer: string } | { error: string }> {
  asking = new AbortController();
  try {
    return parseReply(await postJson("/api/amelie", { text, new: fresh }, asking.signal));
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return { error: "Stopped." };
    return { error: e instanceof Error ? e.message : String(e) };
  } finally {
    asking = null;
  }
}

// Stops the question in progress: the phone stops waiting and the PC stops working on it.
export function stopAmelie() {
  asking?.abort();
  void postJson("/api/amelie/stop", {}).catch(() => undefined);
}

// Speech recognition is Chrome's prefixed API and isn't in TypeScript's DOM types.
interface Recognition {
  lang: string;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  for (const name of ["SpeechRecognition", "webkitSpeechRecognition"]) {
    const c: unknown = Reflect.get(window, name);
    if (typeof c === "function") return c as RecognitionCtor; // eslint-disable-line @typescript-eslint/no-unsafe-type-assertion -- the browser's constructor, checked to exist
  }
  return null;
}
export const canListen = () => recognitionCtor() !== null;

let hearing: Recognition | null = null;

// Listens once and hands back what was said; onText gets the words as they come in.
// stopListening() ends it early and keeps what was heard so far.
export function listen(onText: (text: string) => void): Promise<string> {
  const Ctor = recognitionCtor();
  if (!Ctor) return Promise.reject(new Error("this browser can't do speech"));
  const r = new Ctor();
  hearing = r;
  r.lang = "en-US";
  r.interimResults = true;
  return new Promise((resolve, reject) => {
    let text = "";
    r.onresult = (e) => {
      text = Array.from(e.results, (res) => res[0]?.transcript ?? "").join("");
      onText(text);
    };
    r.onerror = (e) => {
      reject(new Error(e.error === "not-allowed" ? "the microphone is blocked for Waypoint" : e.error));
    };
    r.onend = () => {
      hearing = null;
      resolve(text.trim());
    };
    r.start();
  });
}

export const stopListening = () => hearing?.stop();

const [speakingNow, setSpeaking] = createRoot(() => createSignal(false));
export const speaking = speakingNow;

export function speak(text: string) {
  if (!("speechSynthesis" in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/[*_#`]/g, ""));
  u.onend = () => setSpeaking(false);
  u.onerror = () => setSpeaking(false);
  setSpeaking(true);
  speechSynthesis.speak(u);
}
export const stopSpeaking = () => {
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  setSpeaking(false);
};
