// Email Tasks (ADR 0007): fixed rules that turn one forwarded school or Guard email into one Task.
// No AI and no guessing: an email from a sender not on the list, or one Gmail couldn't confirm came
// from that sender's domain (DKIM), makes no Task. Pure: "today" is passed in.
// Imports use .ts so Node scripts can run it directly. The inbox client checks each Task with parseTask
// before sending it, and the phone checks again when it arrives.
import type { Task } from "./data.ts";

export interface EmailFacts {
  from: string; // sender address
  fromName: string;
  subject: string;
  text: string; // plain-text body
  receivedOn: string; // YYYY-MM-DD
}

export const NO_DATE_WAIT_DAYS = 7;
const MAX_AHEAD_DAYS = 400; // later dates are footers and boilerplate, not deadlines

const domainOf = (address: string) => address.trim().toLowerCase().split("@").pop() ?? "";
// The registrable part, e.g. my.example.edu and example.edu are the same sender.
const orgOf = (domain: string) => domain.split(".").slice(-2).join(".");

// `allowed` holds whole addresses (someone@x.edu) or domains (x.edu, which also covers mail.x.edu).
export function senderAllowed(address: string, allowed: readonly string[]): boolean {
  const a = address.trim().toLowerCase();
  const d = domainOf(a);
  return allowed.some((rule) => {
    const r = rule.trim().toLowerCase();
    return r.includes("@") ? r === a : d === r || d.endsWith("." + r);
  });
}

// True when the receiving Gmail's Authentication-Results says a DKIM signature from the sender's own
// organization passed. Pass only the header Gmail itself added (the topmost one): lower ones can be forged.
export function dkimVerified(authenticationResults: string, fromAddress: string): boolean {
  const org = orgOf(domainOf(fromAddress));
  if (org === "") return false;
  for (const m of authenticationResults.matchAll(/dkim=pass\b[^;]*?header\.(?:i|d)=@?([\w.-]+)/gi)) {
    if (orgOf((m[1] ?? "").toLowerCase()) === org) return true;
  }
  return false;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const pad = (n: number) => String(n).padStart(2, "0");

function realDate(y: number, m: number, d: number): string | null {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? `${String(y)}-${pad(m)}-${pad(d)}` : null;
}

// A date written without a year means its next occurrence on or after the day the email arrived.
function withYear(m: number, d: number, year: number | null, receivedOn: string): string | null {
  if (year !== null) return realDate(year < 100 ? 2000 + year : year, m, d);
  const y = Number(receivedOn.slice(0, 4));
  const same = realDate(y, m, d);
  return same !== null && same >= receivedOn ? same : realDate(y + 1, m, d);
}

const daysAfter = (date: string, n: number) => {
  const t = new Date(`${date}T00:00:00Z`);
  t.setUTCDate(t.getUTCDate() + n);
  return t.toISOString().slice(0, 10);
};

// Every date written in the text: "December 17", "Dec. 17, 2026", "12/17/2026", "12/17", "2026-12-17".
export function datesIn(text: string, receivedOn: string): string[] {
  const found: string[] = [];
  const named = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:,?\s+(\d{4}))?/gi;
  for (const m of text.matchAll(named)) {
    const d = withYear(MONTHS.indexOf((m[1] ?? "").toLowerCase()) + 1, Number(m[2]), m[3] ? Number(m[3]) : null, receivedOn);
    if (d) found.push(d);
  }
  for (const m of text.matchAll(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?\b/g)) {
    const d = withYear(Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : null, receivedOn);
    if (d) found.push(d);
  }
  for (const m of text.matchAll(/\b(\d{4})-(\d{2})-(\d{2})\b/g)) {
    const d = realDate(Number(m[1]), Number(m[2]), Number(m[3]));
    if (d) found.push(d);
  }
  return found;
}

// The Deadline: the earliest date in the email from today on (and not absurdly far out);
// with none, NO_DATE_WAIT_DAYS after it arrived.
export function deadlineFor(email: Pick<EmailFacts, "subject" | "text" | "receivedOn">, today: string): string {
  const latest = daysAfter(today, MAX_AHEAD_DAYS);
  const ahead = datesIn(`${email.subject}\n${email.text}`, email.receivedOn)
    .filter((d) => d >= today && d <= latest)
    .sort();
  return ahead[0] ?? daysAfter(email.receivedOn, NO_DATE_WAIT_DAYS);
}

const cleanSubject = (s: string) =>
  s
    .replace(/^\s*((re|fwd?|fw)\s*:\s*)+/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "Email with no subject";

// `id` comes from the email's Message-ID, so the same email always makes the same Task.
export function emailTask(email: EmailFacts, id: string, today: string): Task {
  return {
    id,
    title: cleanSubject(email.subject),
    due: deadlineFor(email, today),
    done: false,
    note: `From ${email.fromName.trim() || email.from} · arrived ${email.receivedOn}`,
    from: "email",
  };
}
