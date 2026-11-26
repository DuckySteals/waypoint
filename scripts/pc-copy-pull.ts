// npm run pc-copy:pull — fetches the phone's latest copy from the inbox and decrypts it to
// ~/.local/share/waypoint-pc-copy/latest.json (readable only by you; outside every repo, ADR 0002).
// Prints when the phone sent it, never what's in it.
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { inbox } from "../src/domain/inbox.ts";
import { inboxBase } from "./local-env.ts";
import { readPairing } from "./pc-copy-pairing.ts";

const pairing = readPairing();
if (!pairing) throw new Error("not paired yet: run npm run pc-copy:pair");

const copy = await inbox(pairing, { base: inboxBase() }).latestCopy();
if (!copy) throw new Error("the phone hasn't sent a copy yet");
const { json } = copy;
JSON.parse(json); // throws if it isn't JSON

const out = join(homedir(), ".local", "share", "waypoint-pc-copy");
mkdirSync(out, { recursive: true, mode: 0o700 });
writeFileSync(join(out, "latest.json"), json, { mode: 0o600 });
console.log(`Saved ${join(out, "latest.json")} (sent by the phone ${copy.savedAt.toLocaleString("en-US")}).`);
