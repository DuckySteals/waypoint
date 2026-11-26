# Amelie: a key-locked gateway on the PC, behind Funnel

The user runs several Claude Code sessions and Paperclip agents on the PC and wanted to check on them from the phone by voice: "update on the Orate agents", "what were the results of the Aware test?". Code Watch (a dashboard on the PC) already knows all of that, and the Amelie agent answers questions about it. Waypoint is already installed on the phone and is HTTPS, which the browser's microphone needs, so it gets a Amelie tab.

- **Gateway:** `~/Projects/code-watch/gateway.py` (systemd --user `code-watch-gateway`, 127.0.0.1:3211, 128 MB cap), published with `tailscale funnel --https=10000`. It answers only requests carrying the paired key, and browsers only from Waypoint's origin. It passes on three read routes (sessions, Paperclip agents, commits; diffs left out) and questions for Amelie. Code Watch itself stays tailnet-only.
- **Pairing:** `code-watch-pair` on the PC makes a random key, keeps only its sha256, and shows `#amelie=<key>` as a QR code. The fragment never reaches a server ([0003](./0003-restore-links-are-encrypted.md)). Pairing again unpairs the old phone. Settings → Amelie → Disconnect forgets it on the phone.
- **The tab only shows on a paired phone**, so nobody else sees it in the public bundle.
- **Waypoint data never goes to the PC this way.** Only the question text does. Speech recognition is the browser's own (Chrome sends the audio to Google to turn it into text); answers are read out with the phone's built-in voice.

**Considered:**
- **Code Watch's tailnet address (http://100.x).** Plain HTTP: an HTTPS page can't call it, and the microphone needs HTTPS. The phone can't resolve private `*.ts.net` names because of CleanBrowsing ([0006](./0006-pc-copy-through-the-aware-server.md)); Funnel names are public.
- **The friend's server as a relay.** Amelie only works while the PC is on anyway, and it would put Code Watch's data on someone else's box.
- **Links that open Code Watch in a new tab.** No microphone and no single view.

**Consequences:**
- Whoever holds the key can read session summaries and ask Amelie things, and Amelie can post to the Paperclip board when asked. Run `code-watch-pair` again to change the key.
- **Reopens [0005](./0005-only-our-own-code-runs.md):** `connect-src` adds the gateway's origin (a place to send questions, not code; `script-src` is still `'self'`), and `Permissions-Policy` allows `microphone=(self)`.
- **To undo:** revert the Amelie commit and deploy; on the PC run `systemctl --user disable --now code-watch-gateway` and `tailscale funnel --https=10000 off`.

**2026-11-26:**
- **Stop:** the phone stops waiting, and `POST /api/amelie/stop` ends the question on the PC.
- **Logs:** tapping a session or Paperclip agent shows its last 15 log lines. They come from Code Watch directly, so they cost no tokens.
- **Each question carries a snapshot** of the agents, sessions and board, and Amelie runs without MCP connectors or skills. That takes about 12k tokens and 3–4 s per question, down from about 95k tokens and 15 s.
