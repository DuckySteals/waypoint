// Run by .githooks/pre-push: the GitHub repo is public, so nothing personal may be in a pushed commit's
// files or messages. The patterns are themselves personal, so they live outside the repo in
// ~/.config/waypoint-public/denylist (one Perl regex per line, case-insensitive, # for comments).
// Without that file it warns and lets the push through, so a fresh clone can still push.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DENYLIST = join(homedir(), ".config", "waypoint-public", "denylist");
const NO_COMMIT = /^0+$/;

if (!existsSync(DENYLIST)) {
  console.warn(`privacy check skipped: no ${DENYLIST}`);
  process.exit(0);
}
const patterns = readFileSync(DENYLIST, "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l !== "" && !l.startsWith("#"));
// A leading (?-i) makes a pattern case-sensitive (for short acronyms); git grep -P understands it natively.
const matchers = patterns.map((p) => (p.startsWith("(?-i)") ? new RegExp(p.slice(5)) : new RegExp(p, "i")));

// git passes "<local ref> <local sha> <remote ref> <remote sha>" per ref being pushed.
const refs = readFileSync(0, "utf8")
  .split("\n")
  .map((l) => l.split(" "))
  .filter((parts) => parts.length === 4 && !NO_COMMIT.test(parts[1] ?? "0"));

const git = (...args: string[]) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const problems: string[] = [];
for (const [, local, , remote] of refs) {
  if (local === undefined || remote === undefined) continue;
  const range = NO_COMMIT.test(remote) ? [local] : [`${remote}..${local}`];
  const commits = git("rev-list", ...range).split("\n").filter(Boolean);
  for (const c of commits) {
    if (matchers.some((m) => m.test(git("log", "-1", "--format=%an %ae %B", c)))) problems.push(`commit ${c.slice(0, 7)}: message or author`);
    try {
      const hits = git("grep", "-P", "-i", "-I", "-l", ...patterns.flatMap((p) => ["-e", p]), c, "--");
      for (const h of hits.split("\n").filter(Boolean)) problems.push(`commit ${c.slice(0, 7)}: ${h.slice(c.length + 1)}`);
    } catch {
      // git grep exits 1 when nothing matches
    }
  }
}
if (problems.length > 0) {
  // Name the files, never the matched text: this output may end up somewhere public too.
  console.error(`Push blocked: personal details found (patterns in ${DENYLIST}):\n  ${[...new Set(problems)].join("\n  ")}`);
  process.exit(1);
}
