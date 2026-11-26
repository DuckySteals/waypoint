# Only Waypoint's own code runs in the page

Waypoint is static files and nothing else: no server, no database, no third-party scripts, styles, fonts, analytics, ads or widgets. `public/_headers` sends a Content-Security-Policy that lets the browser run only files from Waypoint's own origin, so even an injected `<script src>` to somewhere else is refused.

**Why:** the big web attacks of 2026-11 (Optimizely serving malware to 178 sites, the Java Base64 RCE, the nginx HTTP/2 RCE) all needed either a vendor's script in the page or a server to break into, and AI now turns a disclosed bug into a working exploit within hours. Waypoint holds someone's whole money picture in localStorage, so any foreign script would read all of it. A static, self-only site has nothing for those attacks to hit; what's left to protect is the accounts that can deploy (Cloudflare, the email behind it) and the npm packages that run at build time.

**Considered:** analytics or error reporting from a hosted service (would put a vendor's code next to the data); a CDN for libraries (same, and bundling is free with Vite).

**Consequences:** a feature that needs outside code or a network service has to reopen this ADR first. Adding an origin to the policy is that decision, not a config tweak. Check new npm packages for install scripts and avoid releases less than a week old. After a deploy, the live files are checked against the build (`site-watch`).

**2026-11-24:** `connect-src` also allows the PC copy inbox's origin ([0006](./0006-pc-copy-through-the-aware-server.md)). It's a place to send data, not code: `script-src` is still `'self'` only.

**2026-11-26:** `connect-src` also allows the Amelie gateway on the PC, and `Permissions-Policy` allows the microphone for Waypoint itself ([0008](./0008-amelie-through-a-gateway-on-the-pc.md)). Still no outside code.

**2026-11-26:** the repo went public, so those origins aren't written in it: `public/_headers` holds a `__CONNECT_SRC__` placeholder, and the build fills it from `.env.local` (gitignored). Same policy, addresses kept private.
