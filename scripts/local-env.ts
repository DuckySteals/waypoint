// Settings for this PC's machines, from .env.local at the repo root (gitignored; see .env.example).
// The same file feeds the app build, so the phone and the PC scripts always use the same inbox.
import { existsSync } from "node:fs";
import { join } from "node:path";

const file = join(import.meta.dirname, "..", ".env.local");
if (existsSync(file)) process.loadEnvFile(file);

function setting(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} isn't set: copy .env.example to .env.local and fill it in`);
  return value;
}

/** The PC copy inbox address, like https://<server>/waypoint. */
export const inboxBase = () => setting("VITE_INBOX_BASE");
/** The ssh login for the server that runs the inbox, like user@host. */
export const inboxServer = () => setting("WAYPOINT_INBOX_SSH");
