# PC copy goes through an inbox on the Aware server, encrypted on the phone

The user wanted the PC (and the agent working there) to see the phone's current data without sending a Backup by hand. A paired phone now encrypts its data with AES-GCM a few seconds after each change and PUTs it to the inbox (`VITE_INBOX_BASE` + `/inbox`, set in `.env.local`). `npm run pc-copy:pull` on the PC fetches the latest copy and decrypts it outside every repo.

- **Pairing:** `npm run pc-copy:pair` makes a random inbox token and a key, keeps both on the PC, puts only sha256(token) on the server, and shows the link `#pair=<token>.<key>` as a QR code for the phone. The fragment never reaches a server, the same rule as restore links ([0003](./0003-restore-links-are-encrypted.md)). Pairing again replaces the token, which unpairs the old phone.
- **The server** (`server/`, systemd --user `waypoint-inbox` on the friend's box, 128 MB cap) stores ciphertext only: the latest copy plus 20 older ones. It answers only token holders, and browsers only from Waypoint's origin. Whoever runs the box can't read the data.
- **One way only:** nothing comes back to the phone. The phone's data is still the real copy ([0001](./0001-data-lives-only-on-each-device.md)), so there are no conflicts and no way for the PC side to damage it.

**Considered:**
- **A receiver on the PC over Tailscale only.** The phone's Private DNS (CleanBrowsing) can't resolve private `*.ts.net` names, and it only works while the PC is on. Funnel names are public, which is how Aware already reaches the phone.
- **The PC itself behind Funnel.** Same encryption, but it misses copies whenever the PC is off.
- **Two-way sync.** It needs conflict handling and puts the only real copy at risk. Not wanted yet.
- **A cloud drive.** It adds a third party's account and SDK to the page, against [0005](./0005-only-our-own-code-runs.md).

**Consequences:**
- The friend's server and its Funnel are now in the path for the PC copy, but never for the app itself: the app works the same offline or when the server is down, and Settings just shows "Not sent".
- If the PC's pairing file leaks, whoever has it can read the copies, so it lives in `~/.config/waypoint-pc-copy/` (mode 600). Run pair again to change the key.

**Amended 2026-11-24 by [0007](./0007-tasks-from-forwarded-email.md):** the PC can also *add* Tasks made from forwarded email, through `/waypoint/to-phone`. It never changes or deletes anything on the phone.

**2026-11-26:**
- **One inbox client:** `src/domain/inbox.ts` is now the only code that talks to the inbox, from the phone and from the PC scripts alike. It holds the URLs, the token, the encryption, the waiting-Task list and what each status means. The scripts find the pairing file through `scripts/pc-copy-pairing.ts`.
- **Tests:** `server/inbox-client.test.ts` runs the client against the real server handler.
- **Task check:** `sendTask` checks every Task with `parseTask` before sending, so a Task the phone can't read never leaves the PC. An Email Task is now typed as a real `Task`.
