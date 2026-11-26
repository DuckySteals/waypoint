// npm run pc-copy:pair — pairs the phone with this PC (ADR 0006).
// Makes a new inbox token and encryption key, saves them here, puts only the token's hash on the
// server (which also unpairs any earlier phone), and opens a QR code of the pairing link. Scan it with
// the phone. Nothing secret is printed, so this output can be shared or logged.
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inbox } from "../src/domain/inbox.ts";
import { pairFragment } from "../src/domain/pc-copy.ts";
import { newKey } from "../src/domain/restore-link.ts";
import { inboxBase, inboxServer } from "./local-env.ts";
import { PAIRING_DIR, PAIRING_FILE } from "./pc-copy-pairing.ts";

const SERVER = inboxServer();
const APP = "https://waypoint-9u5.pages.dev/";
const dir = PAIRING_DIR;

const pairing = { token: newKey(), key: newKey() };
mkdirSync(dir, { recursive: true, mode: 0o700 });
writeFileSync(PAIRING_FILE, JSON.stringify(pairing) + "\n", { mode: 0o600 });

const hash = createHash("sha256").update(pairing.token).digest("hex");
execFileSync("ssh", ["-o", "BatchMode=yes", SERVER, `umask 077 && mkdir -p ~/waypoint-inbox && echo ${hash} > ~/waypoint-inbox/tokens`], { stdio: "inherit" });

const qr = join(dir, "pair-qr.png");
execFileSync("qrencode", ["-s", "10", "-m", "2", "-o", qr, APP + pairFragment(pairing)]);
const viewer = spawn("xdg-open", [qr], { stdio: "ignore", detached: true });
viewer.unref();
console.log("Scan the QR code with your phone's camera, open the link, and tap OK.");

// Wait for the phone's first copy, then remove the QR image (it holds the key).
const started = Date.now();
try {
  for (;;) {
    if (Date.now() - started > 15 * 60_000) throw new Error("no copy from the phone in 15 minutes; run this again to retry");
    // An older copy from a previous phone won't open with the new key, so it counts as nothing yet.
    const copy = await inbox(pairing, { base: inboxBase() }).latestCopy().catch(() => null);
    if (copy && copy.savedAt.getTime() >= started - 60_000) break;
    await new Promise((r) => setTimeout(r, 5000));
  }
  console.log("Paired: the phone's first copy arrived. Run npm run pc-copy:pull to fetch it.");
} finally {
  rmSync(qr, { force: true });
}
