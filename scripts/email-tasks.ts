// Email Tasks (ADR 0007), run by the waypoint-email timer at 05:00, 09:00, 12:00 and 17:00.
// Reads unread mail in the separate forwarding Gmail account, turns each email from an allowed sender
// that Gmail confirmed by DKIM into a Task (src/domain/email-task.ts), encrypts it with the PC copy
// key and leaves it on the server for the phone. Every email it reads is marked read; each one is
// handled once. Prints counts only, never what an email says.
//
//   node scripts/email-tasks.ts            normal run
//   node scripts/email-tasks.ts --dry-run  show the Tasks it would make; send and mark nothing
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";
import { dkimVerified, emailTask, senderAllowed } from "../src/domain/email-task.ts";
import { inbox } from "../src/domain/inbox.ts";
import { inboxBase } from "./local-env.ts";
import { readPairing } from "./pc-copy-pairing.ts";

const dryRun = process.argv.includes("--dry-run");
const CONFIG = join(homedir(), ".config", "waypoint-email", "config.json");
const STATE_DIR = join(homedir(), ".local", "state", "waypoint-email");
const SEEN = join(STATE_DIR, "seen.json");

interface Config {
  address: string;
  appPassword: string;
  senders: string[];
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function readConfig(): Config | null {
  const c = readJson(CONFIG);
  if (typeof c !== "object" || c === null || !("address" in c) || !("appPassword" in c) || !("senders" in c)) return null;
  const { address, appPassword, senders } = c;
  if (typeof address !== "string" || typeof appPassword !== "string" || !Array.isArray(senders)) return null;
  const list: readonly unknown[] = senders;
  return { address, appPassword, senders: list.filter((s): s is string => typeof s === "string") };
}

function readSeen(): Set<string> {
  const s = readJson(SEEN);
  if (!Array.isArray(s)) return new Set();
  const list: readonly unknown[] = s;
  return new Set(list.filter((x): x is string => typeof x === "string"));
}

function notify(message: string) {
  console.error(message);
  try {
    execFileSync("notify-send", ["-u", "critical", "Waypoint email Tasks", message]);
  } catch {
    // no desktop session: stderr and the exit code still report it
  }
}

const localDate = (d: Date) => d.toLocaleDateString("en-CA");
const taskId = (messageId: string) => "email-" + createHash("sha256").update(messageId).digest("hex").slice(0, 20);

async function main() {
  const config = readConfig();
  if (!config) {
    console.log("Email Tasks aren't set up yet: run npm run email:setup in a terminal.");
    return;
  }
  const pairing = readPairing();
  if (!pairing) throw new Error("the PC copy isn't paired, so there's no key to encrypt Tasks with (npm run pc-copy:pair)");

  const seen = readSeen();
  const counts = { tasks: 0, notAllowed: 0, notVerified: 0, already: 0 };
  const today = localDate(new Date());
  const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: config.address, pass: config.appPassword }, logger: false });
  await client.connect();
  try {
    const lock = await client.getMailboxLock("INBOX");
    try {
      const uids = await client.search({ seen: false }, { uid: true });
      const handled: number[] = [];
      for (const uid of Array.isArray(uids) ? uids : []) {
        const msg = await client.fetchOne(String(uid), { source: true, internalDate: true }, { uid: true });
        if (msg === false || msg.source === undefined) continue;
        const mail = await simpleParser(msg.source);
        const from = mail.from?.value[0]?.address ?? "";
        const id = taskId(mail.messageId ?? `uid-${String(uid)}`);
        // The topmost Authentication-Results is the one this Gmail account added; lower ones could be forged.
        const auth = mail.headerLines.find((h) => h.key === "authentication-results")?.line ?? "";
        handled.push(uid);
        if (seen.has(id)) {
          counts.already++;
          continue;
        }
        if (!senderAllowed(from, config.senders)) {
          counts.notAllowed++;
        } else if (!dkimVerified(auth, from)) {
          counts.notVerified++;
        } else {
          const arrived = msg.internalDate === undefined ? new Date() : new Date(msg.internalDate);
          const task = emailTask(
            { from, fromName: mail.from?.value[0]?.name ?? "", subject: mail.subject ?? "", text: mail.text ?? "", receivedOn: localDate(arrived) },
            id,
            today,
          );
          if (dryRun) {
            console.log(`would add: ${task.title} (due ${task.due})`);
          } else {
            await inbox(pairing, { base: inboxBase() }).sendTask(task);
          }
          counts.tasks++;
        }
        seen.add(id);
      }
      if (!dryRun && handled.length > 0) {
        await client.messageFlagsAdd(handled.join(","), ["\\Seen"], { uid: true });
        mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
        writeFileSync(SEEN, JSON.stringify([...seen]) + "\n", { mode: 0o600 });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout();
  }
  const skipped = counts.notAllowed + counts.notVerified;
  console.log(
    `${dryRun ? "[dry run] " : ""}${String(counts.tasks)} new Task(s); skipped ${String(skipped)} (sender not on the list: ${String(counts.notAllowed)}, not confirmed by DKIM: ${String(counts.notVerified)}); already handled: ${String(counts.already)}.`,
  );
}

main().catch((e: unknown) => {
  notify(`Couldn't check email: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
