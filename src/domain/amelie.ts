// Amelie (ADR 0008): the phone talks to Code Watch and the Amelie agent on the user's PC through a
// key-locked gateway behind Tailscale Funnel. The phone gets the key once, from the pairing link
// #amelie=<key> made by `code-watch-pair`; the PC keeps only the key's hash.
// Everything the gateway sends back is untrusted JSON, so it goes through these schemas.
// Importing this module has no side effects.
import * as v from "valibot";

const KEY = /^[\w-]{43}$/; // 32 random bytes in base64url
const FRAGMENT = /^#amelie=([\w-]+)$/;

export function parseAmelieFragment(hash: string): string | null {
  const [, key] = FRAGMENT.exec(hash) ?? [];
  return key !== undefined && KEY.test(key) ? key : null;
}

export const parseAmelieKey = (text: string | null): string | null => (text !== null && KEY.test(text) ? text : null);

const str = v.fallback(v.string(), "");
const optStr = v.fallback(v.nullable(v.string()), null);
const LogLine = v.object({ kind: str, text: str });
const log = v.fallback(v.array(LogLine), []);

const SessionSchema = v.object({ id: str, name: optStr, title: optStr, topic: str, repo: optStr, updated: v.fallback(v.number(), 0), changes: str, log });
const AgentSchema = v.object({ agent: str, status: str, issue: optStr, title: optStr, changes: v.fallback(v.string(), ""), log });
const CommitSchema = v.object({ repo: str, short: str, subject: str, at: v.fallback(v.number(), 0), who: v.fallback(v.string(), "") }); // at: Unix seconds

export type Session = v.InferOutput<typeof SessionSchema>;
export type Agent = v.InferOutput<typeof AgentSchema>;
export type Commit = v.InferOutput<typeof CommitSchema>;

// Keeps the items that parse and drops the rest; anything that isn't a list becomes an empty one.
function listOf<S extends v.GenericSchema>(item: S, raw: unknown): v.InferOutput<S>[] {
  if (!Array.isArray(raw)) return [];
  const xs: readonly unknown[] = raw;
  return xs.flatMap((x) => {
    const r = v.safeParse(item, x);
    return r.success ? [r.output] : [];
  });
}

export const parseSessions = (raw: unknown): Session[] => listOf(SessionSchema, raw);
export const parseAgents = (raw: unknown): Agent[] => listOf(AgentSchema, raw);
export const parseCommits = (raw: unknown): Commit[] => listOf(CommitSchema, raw);

const ReplySchema = v.object({ answer: v.fallback(v.string(), ""), error: v.fallback(v.union([v.string(), v.boolean(), v.null()]), null) });

// Amelie's reply: the answer, or the error text when there's no answer.
export function parseReply(raw: unknown): { answer: string } | { error: string } {
  const r = v.safeParse(ReplySchema, raw);
  if (!r.success) return { error: "Amelie sent something unreadable" };
  if (typeof r.output.error === "string" && r.output.error) return { error: r.output.error };
  return r.output.answer ? { answer: r.output.answer } : { error: "Amelie didn't answer" };
}
