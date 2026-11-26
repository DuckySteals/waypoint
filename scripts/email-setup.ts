// npm run email:setup — run it in your own terminal, not through an agent, so the app password stays
// with you. Asks for the forwarding Gmail address and its app password (typed hidden), checks that it
// can log in, and saves both to ~/.config/waypoint-email/config.json (readable only by you).
// It also asks which senders may make Tasks; edit "senders" in that file to change them later.
import { mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { ImapFlow } from "imapflow";

const dir = join(homedir(), ".config", "waypoint-email");

if (!process.stdin.isTTY) throw new Error("run this in a terminal: it needs to read the app password without showing it");

async function hidden(prompt: string): Promise<string> {
  process.stdout.write(prompt);
  process.stdin.setRawMode(true);
  process.stdin.resume();
  let text = "";
  return new Promise((resolve, reject) => {
    const onData = (buf: Buffer) => {
      for (const ch of buf.toString("utf8")) {
        if (ch === "\r" || ch === "\n") {
          process.stdin.setRawMode(false);
          process.stdin.pause();
          process.stdin.off("data", onData);
          process.stdout.write("\n");
          resolve(text);
          return;
        }
        if (ch === "\u0003") {
          process.stdin.setRawMode(false);
          reject(new Error("cancelled"));
          return;
        }
        if (ch === "\u007f") text = text.slice(0, -1);
        else text += ch;
      }
    };
    process.stdin.on("data", onData);
  });
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const address = (await rl.question("Forwarding Gmail address: ")).trim();
const senders = (await rl.question("Allowed senders, comma-separated (domains like school.edu, or whole addresses): "))
  .split(",")
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);
rl.close();
const appPassword = (await hidden("App password (hidden): ")).replace(/\s+/g, "");

const client = new ImapFlow({ host: "imap.gmail.com", port: 993, secure: true, auth: { user: address, pass: appPassword }, logger: false });
try {
  await client.connect();
  await client.logout();
} catch {
  console.error("Couldn't log in. Check the address and the app password (Google Account → Security → App passwords) and run this again.");
  process.exit(1);
}

mkdirSync(dir, { recursive: true, mode: 0o700 });
writeFileSync(join(dir, "config.json"), JSON.stringify({ address, appPassword, senders }, null, 1) + "\n", { mode: 0o600 });
console.log(`Saved. Allowed senders: ${senders.join(", ") || "none yet"}. Change them in "senders" in ${join(dir, "config.json")}.`);
