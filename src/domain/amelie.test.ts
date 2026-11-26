import { describe, expect, it } from "vitest";
import { parseAgents, parseCommits, parseAmelieFragment, parseAmelieKey, parseReply, parseSessions } from "./amelie";
import { newKey } from "./restore-link";

const key = newKey();

describe("Amelie pairing", () => {
  it("reads the key from a pairing link", () => {
    expect(parseAmelieFragment(`#amelie=${key}`)).toBe(key);
  });

  it("ignores other links and cut-short keys", () => {
    expect(parseAmelieFragment(`#pair=${key}.${key}`)).toBeNull();
    expect(parseAmelieFragment(`#amelie=${key.slice(0, 20)}`)).toBeNull();
    expect(parseAmelieFragment("#amelie")).toBeNull();
  });

  it("reads a saved key and rejects damaged ones", () => {
    expect(parseAmelieKey(key)).toBe(key);
    expect(parseAmelieKey(null)).toBeNull();
    expect(parseAmelieKey("short")).toBeNull();
  });
});

describe("Code Watch replies", () => {
  it("keeps good items, fills missing fields and drops broken ones", () => {
    const sessions = parseSessions([{ id: "ab12cd34", name: "Builder", topic: "fix the bar", updated: 5, changes: "", log: [{ kind: "say", text: "done" }] }, "junk"]);
    expect(sessions).toEqual([{ id: "ab12cd34", name: "Builder", title: null, topic: "fix the bar", repo: null, updated: 5, changes: "", log: [{ kind: "say", text: "done" }] }]);
    expect(parseAgents([{ agent: "Alpha", status: "running", log: [] }])[0]).toMatchObject({ agent: "Alpha", status: "running", issue: null, changes: "" });
    expect(parseCommits([{ repo: "App", short: "abc1234", subject: "Add a tab", at: 1767323045, who: "Alpha" }])).toHaveLength(1);
  });

  it("treats anything that isn't a list as empty", () => {
    expect(parseSessions({ error: "not paired" })).toEqual([]);
    expect(parseAgents(null)).toEqual([]);
  });

  it("reads Amelie's answer or the error", () => {
    expect(parseReply({ answer: "All quiet.", error: false })).toEqual({ answer: "All quiet." });
    expect(parseReply({ error: "timed out" })).toEqual({ error: "timed out" });
    expect(parseReply({ answer: "" })).toEqual({ error: "Amelie didn't answer" });
    expect(parseReply("nope")).toEqual({ error: "Amelie sent something unreadable" });
  });
});
