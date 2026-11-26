import { createCipheriv, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { parseBackup, starterData } from "./data";
import { decryptBackup, encryptBackup, parseRestoreFragment, restoreFragment } from "./restore-link";

// Made-up data only (ADR 0002).
const backup = JSON.stringify({ ...starterData(), txns: [{ id: "t", date: "2026-11-02", kind: "out", amount: 12.5, category: "Food", note: "made up" }] });

describe("restore links", () => {
  it("round-trip a Backup through the link's key", async () => {
    const { link, file } = await encryptBackup(backup);
    const parsed = parseRestoreFragment(restoreFragment(link));
    expect(parsed).toEqual(link);
    expect(await decryptBackup(file, link.key)).toBe(backup);
    expect(parseBackup(await decryptBackup(file, link.key))?.txns[0]?.amount).toBe(12.5);
  });

  it("never contain the Backup's text in the file", async () => {
    const { file } = await encryptBackup(backup);
    expect(file).not.toContain("made up");
    expect(Buffer.from(file, "base64url").toString("latin1")).not.toContain("made up");
  });

  it("use a fresh id and key every time", async () => {
    const [a, b] = await Promise.all([encryptBackup(backup), encryptBackup(backup)]);
    expect(a.link.id).not.toBe(b.link.id);
    expect(a.link.key).not.toBe(b.link.key);
    expect(a.file).not.toBe(b.file);
  });

  it("reject a wrong key", async () => {
    const { file } = await encryptBackup(backup);
    const other = await encryptBackup(backup);
    await expect(decryptBackup(file, other.link.key)).rejects.toThrow();
  });

  it("reject a changed file", async () => {
    const { link, file } = await encryptBackup(backup);
    const bytes = Buffer.from(file, "base64url");
    bytes[20] = (bytes[20] ?? 0) ^ 1;
    await expect(decryptBackup(bytes.toString("base64url"), link.key)).rejects.toThrow();
  });

  it("open files made the way the old script made them (node:crypto)", async () => {
    const key = randomBytes(32);
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", key, iv);
    const file = Buffer.concat([iv, c.update(backup), c.final(), c.getAuthTag()]).toString("base64url");
    expect(await decryptBackup(file, key.toString("base64url"))).toBe(backup);
  });

  it.each(["", "#home", "#restore=abc", "#restore=a.b.c", "#restore=a b.c", "#restore=abc.def&x=1"])("ignore fragment %j", (hash) => {
    expect(parseRestoreFragment(hash)).toBeNull();
  });
});
