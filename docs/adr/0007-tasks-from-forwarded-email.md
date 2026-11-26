# Tasks from forwarded email: fixed rules on the PC, added to the phone automatically

The user wanted school and Guard email (the school, VA education, and the state Guard education office) to show up as Tasks without retyping them.

- **Mail path:** a Gmail filter on the main account (and later an Outlook rule on the school's student account) forwards only those senders to a **separate Gmail account**. The PC reads that account over IMAP with an app password the user typed into `npm run email:setup` themselves (`~/.config/waypoint-email/`, mode 600). The most that login can expose is forwarded school mail, never the main inbox.
- **Runs on the PC** at 05:00, 09:00, 12:00 and 17:00 (systemd user timer `waypoint-email`, missed runs catch up). The server never sees an email or a mail login.
- **Fixed rules, no AI** (`src/domain/email-task.ts`): one email makes one Task, titled by its subject. The Deadline is the earliest date written in it from today on; if it has none, 7 days after it arrived. Email is untrusted input, so nothing reads it except these rules.
- **Only real senders:** a Task is made only when the sender is on the list *and* the receiving Gmail's own `Authentication-Results` (the topmost one) shows a passing DKIM signature from the sender's organization. Anything else is skipped and counted.
- **Once per email:** the Task id comes from the Message-ID, and the PC remembers what it handled, so there are no duplicates.
- **Added automatically:** the PC encrypts each Task with the PC copy key and leaves it in `/waypoint/to-phone` on the server. The phone adds it (tagged *From email*) when it opens or comes into view, then deletes it from the server.

**This amends [0006](./0006-pc-copy-through-the-aware-server.md):** the PC can now *add* Tasks to the phone. It still never changes or deletes anything there, so the phone's data stays the real copy.

**Considered:**
- **Suggestions approved on the phone.** Safer against a misread email, but the user chose automatic: a wrong Task is easy to delete.
- **Read-only access to the main Gmail.** Exposes the whole inbox, and Google's approval expires weekly for a personal app.
- **An AI extracting deadlines.** It reads anything, and email is the classic way to slip instructions into an AI.
- **Running it on the server.** That would put a mail login there, undoing the "ciphertext only" property.

**Open:** the school's Outlook account. Forwarding may be blocked by the school, and DKIM may not survive Microsoft's extra hop; test with one real email before relying on it.
