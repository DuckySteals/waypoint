import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { inboxHandler, tokenHash } from "./inbox.ts";

const ORIGIN = "https://waypoint.example";
const TOKEN = "t".repeat(43);
const FILE = "A".repeat(64);

let server: Server | undefined;
let dir = "";

async function start(opts: { keep?: number; maxBytes?: number; maxPutsPerHour?: number } = {}) {
  dir = mkdtempSync(join(tmpdir(), "inbox-"));
  let clock = Date.parse("2026-11-24T12:00:00Z");
  const handler = inboxHandler({ dir, origin: ORIGIN, tokenHashes: () => [tokenHash(TOKEN)], now: () => new Date((clock += 1000)), ...opts });
  const s = createServer((req, res) => void handler(req, res));
  server = s;
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address() as AddressInfo; // eslint-disable-line @typescript-eslint/no-unsafe-type-assertion -- listen() on a TCP port gives an AddressInfo
  return `http://127.0.0.1:${String(port)}/waypoint/inbox`;
}

const auth = (token = TOKEN) => ({ Authorization: `Bearer ${token}` });
const put = (url: string, body: string, headers: Record<string, string> = auth()) => fetch(url, { method: "PUT", body, headers });

afterEach(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("PC copy inbox", () => {
  it("keeps what the phone sent and gives it back to the token holder", async () => {
    const url = await start();
    expect((await put(url, FILE)).status).toBe(204);
    const res = await fetch(url, { headers: auth() });
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(FILE);
    expect(res.headers.get("x-saved-at")).toMatch(/^\d{4}-\d\d-\d\dT/);
  });

  it("turns away a wrong or missing token", async () => {
    const url = await start();
    expect((await put(url, FILE, auth("x".repeat(43)))).status).toBe(401);
    expect((await put(url, FILE, {})).status).toBe(401);
    expect((await fetch(url)).status).toBe(401);
  });

  it("says nothing was sent yet", async () => {
    const url = await start();
    expect((await fetch(url, { headers: auth() })).status).toBe(404);
  });

  it("only takes encrypted files, and not huge ones", async () => {
    const url = await start({ maxBytes: 100 });
    expect((await put(url, '{"plain":"json"}')).status).toBe(400);
    expect((await put(url, "A".repeat(200))).status).toBe(413);
  });

  it("lets browsers call it only from Waypoint", async () => {
    const url = await start();
    const preflight = await fetch(url, { method: "OPTIONS", headers: { Origin: ORIGIN } });
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    expect(preflight.headers.get("access-control-allow-headers")).toContain("Authorization");
    expect((await fetch(url, { method: "OPTIONS", headers: { Origin: "https://evil.example" } })).status).toBe(403);
    expect((await put(url, FILE, { ...auth(), Origin: "https://evil.example" })).status).toBe(403);
  });

  it("keeps a few older copies and drops the oldest", async () => {
    const url = await start({ keep: 2 });
    for (let i = 0; i < 4; i++) await put(url, FILE + String(i));
    const files = readdirSync(dir).sort();
    expect(files.filter((f) => f.endsWith(".bin") && f !== "latest.bin")).toHaveLength(2);
    expect(await (await fetch(url, { headers: auth() })).text()).toBe(FILE + "3");
  });

  it("slows down a flood of uploads", async () => {
    const url = await start({ maxPutsPerHour: 2 });
    await put(url, FILE);
    await put(url, FILE);
    expect((await put(url, FILE)).status).toBe(429);
  });

  it("answers 404 for anything else", async () => {
    const url = await start();
    expect((await fetch(url.replace("/inbox", "/other"), { headers: auth() })).status).toBe(404);
  });
});

describe("to the phone", () => {
  it("holds items from the PC until the phone has added them", async () => {
    const url = (await start()).replace("/inbox", "/to-phone");
    expect((await fetch(`${url}/email-1`, { method: "PUT", body: FILE, headers: auth() })).status).toBe(204);
    expect((await fetch(`${url}/email-1`, { method: "PUT", body: FILE, headers: auth() })).status).toBe(204); // same id again: still one
    const waiting: unknown = await (await fetch(url, { headers: auth() })).json();
    expect(waiting).toEqual([{ id: "email-1", file: FILE }]);
    expect((await fetch(`${url}/email-1`, { method: "DELETE", headers: auth() })).status).toBe(204);
    expect(await (await fetch(url, { headers: auth() })).json()).toEqual([]);
  });

  it("needs the token and an encrypted body", async () => {
    const url = (await start()).replace("/inbox", "/to-phone");
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(`${url}/x`, { method: "PUT", body: '{"title":"plain"}', headers: auth() })).status).toBe(400);
    expect((await fetch(`${url}/bad id!`, { method: "PUT", body: FILE, headers: auth() })).status).toBe(400);
  });

  it("lets Waypoint's page fetch and delete items", async () => {
    const url = (await start()).replace("/inbox", "/to-phone");
    const preflight = await fetch(url, { method: "OPTIONS", headers: { Origin: ORIGIN } });
    expect(preflight.headers.get("access-control-allow-methods")).toContain("DELETE");
  });
});
