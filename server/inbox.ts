// The PC copy inbox (ADR 0006). Runs on the Aware server behind Tailscale Funnel at /waypoint.
// It keeps the latest encrypted copy the phone sent, plus a few older ones, and hands the latest to
// whoever holds the token. It can't read any of it: the key never leaves the phone and the PC.
//
//   PUT /inbox   body: the encrypted file (base64url text)   Authorization: Bearer <token>
//   GET /inbox   the latest file, with X-Saved-At            Authorization: Bearer <token>
//
// And the other way, for Tasks made from email on the PC (ADR 0007), each one encrypted on the PC:
//   PUT    /to-phone/<id>   one item                           (the PC)
//   GET    /to-phone        [{ id, file }] waiting items       (the phone)
//   DELETE /to-phone/<id>   the phone has added it             (the phone)
//
// Only sha256(token) is stored on the server. Browsers may call it only from Waypoint's origin.
import { createHash, timingSafeEqual } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";

export interface InboxOptions {
  dir: string; // where copies are kept
  origin: string; // the one browser origin allowed to call it
  tokenHashes: () => string[]; // sha256 hex of each accepted token, read on every request
  keep?: number; // older copies kept besides the latest
  maxBytes?: number;
  maxPutsPerHour?: number;
  now?: () => Date;
}

const FILE = /^[\w-]{40,}$/;
const LATEST = "latest.bin";
const ITEM_ID = /^[\w-]{1,80}$/;
const MAX_WAITING = 200;

export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

function authorized(req: IncomingMessage, hashes: string[]): boolean {
  const m = /^Bearer ([\w-]+)$/.exec(req.headers.authorization ?? "");
  if (!m?.[1]) return false;
  const got = Buffer.from(tokenHash(m[1]), "hex");
  return hashes.some((h) => {
    const want = Buffer.from(h, "hex");
    return want.length === got.length && timingSafeEqual(want, got);
  });
}

async function readBody(req: IncomingMessage, max: number): Promise<string | null> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const b = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
    size += b.length;
    if (size > max) return null;
    chunks.push(b);
  }
  return Buffer.concat(chunks).toString("utf8");
}

export function inboxHandler(o: InboxOptions) {
  const keep = o.keep ?? 20;
  const maxBytes = o.maxBytes ?? 4 * 1024 * 1024;
  const maxPuts = o.maxPutsPerHour ?? 240;
  const now = o.now ?? (() => new Date());
  const puts: number[] = [];
  const toPhone = join(o.dir, "to-phone");
  mkdirSync(toPhone, { recursive: true, mode: 0o700 });
  const waiting = () => readdirSync(toPhone).filter((f) => f.endsWith(".bin"));

  function prune() {
    const old = readdirSync(o.dir)
      .filter((f) => f.endsWith(".bin") && f !== LATEST)
      .sort();
    for (const f of old.slice(0, Math.max(0, old.length - keep))) rmSync(join(o.dir, f));
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<true> => {
    const path = (req.url ?? "").split("?")[0]?.replace(/^\/waypoint/, "") ?? "";
    const fromWaypoint = req.headers.origin === o.origin;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Vary", "Origin");
    if (fromWaypoint) res.setHeader("Access-Control-Allow-Origin", o.origin);
    // Returns true so each branch can `return send(...)`.
    const send = (status: number, body = ""): true => {
      res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(body);
      return true;
    };

    const item = /^\/to-phone(?:\/(.+))?$/.exec(path);
    if (path !== "/inbox" && !item) return send(404);
    if (req.method === "OPTIONS") {
      if (!fromWaypoint) return send(403);
      res.setHeader("Access-Control-Allow-Methods", "PUT, GET, DELETE");
      res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
      res.setHeader("Access-Control-Max-Age", "86400");
      return send(204);
    }
    if (req.headers.origin !== undefined && !fromWaypoint) return send(403);
    if (!authorized(req, o.tokenHashes())) return send(401);
    if (item) return toPhoneRoute(item[1]);

    if (req.method === "PUT") {
      const t = now().getTime();
      while (puts.length > 0 && (puts[0] ?? 0) < t - 3_600_000) puts.shift();
      if (puts.length >= maxPuts) return send(429);
      puts.push(t);
      const body = await readBody(req, maxBytes);
      if (body === null) return send(413);
      if (!FILE.test(body)) return send(400, "not an encrypted Waypoint file");
      const tmp = join(o.dir, `.incoming-${String(t)}`);
      writeFileSync(tmp, body, { mode: 0o600 });
      renameSync(tmp, join(o.dir, LATEST));
      writeFileSync(join(o.dir, `${now().toISOString().replace(/[:.]/g, "-")}.bin`), body, { mode: 0o600 });
      prune();
      return send(204);
    }
    if (req.method === "GET") {
      try {
        const latest = join(o.dir, LATEST);
        const savedAt = statSync(latest).mtime.toISOString();
        res.setHeader("X-Saved-At", savedAt);
        return send(200, readFileSync(latest, "utf8"));
      } catch {
        return send(404, "nothing sent yet");
      }
    }
    return send(405);

    async function toPhoneRoute(itemId: string | undefined): Promise<true> {
      if (itemId === undefined) {
        if (req.method !== "GET") return send(405);
        const items = waiting().map((f) => ({ id: f.slice(0, -4), file: readFileSync(join(toPhone, f), "utf8") }));
        res.setHeader("Content-Type", "application/json");
        res.writeHead(200);
        res.end(JSON.stringify(items));
        return true;
      }
      if (!ITEM_ID.test(itemId)) return send(400, "bad item id");
      const file = join(toPhone, `${itemId}.bin`);
      if (req.method === "DELETE") {
        rmSync(file, { force: true });
        return send(204);
      }
      if (req.method !== "PUT") return send(405);
      if (waiting().length >= MAX_WAITING) return send(507, "too many items waiting for the phone");
      const body = await readBody(req, 64 * 1024);
      if (body === null) return send(413);
      if (!FILE.test(body)) return send(400, "not an encrypted Waypoint file");
      writeFileSync(file, body, { mode: 0o600 });
      return send(204);
    }
  };
}
