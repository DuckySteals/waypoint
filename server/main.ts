// Entry point on the Aware server: node main.ts (Node 22.18+ runs TypeScript directly).
// Listens on 127.0.0.1 only; Tailscale Funnel forwards the server's public /waypoint path here.
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import { inboxHandler } from "./inbox.ts";

const home = process.env["HOME"] ?? ".";
const tokensFile = join(home, "waypoint-inbox", "tokens");
const port = Number(process.env["PORT"] ?? "3050");

const handler = inboxHandler({
  dir: join(home, "waypoint-inbox", "data"),
  origin: "https://waypoint-9u5.pages.dev",
  tokenHashes: () => (existsSync(tokensFile) ? readFileSync(tokensFile, "utf8").split(/\s+/).filter((l) => /^[0-9a-f]{64}$/.test(l)) : []),
});

createServer((req, res) => {
  handler(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
}).listen(port, "127.0.0.1", () => {
  console.log(`waypoint inbox on 127.0.0.1:${String(port)}`);
});
