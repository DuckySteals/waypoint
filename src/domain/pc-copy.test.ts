import { describe, expect, it } from "vitest";
import { pairFragment, parsePairFragment, parsePairing } from "./pc-copy";
import { decryptBackup, encryptWith, newKey } from "./restore-link";

const p = { token: newKey(), key: newKey() };

describe("PC copy pairing", () => {
  it("reads back the pairing link it makes", () => {
    expect(parsePairFragment(pairFragment(p))).toEqual(p);
  });

  it("ignores links that aren't pairing links or are cut short", () => {
    expect(parsePairFragment("#restore=abc.def")).toBeNull();
    expect(parsePairFragment(`#pair=${p.token}.${p.key.slice(0, 20)}`)).toBeNull();
    expect(parsePairFragment("#settings")).toBeNull();
  });

  it("reads a saved pairing and rejects damaged ones", () => {
    expect(parsePairing(JSON.stringify(p))).toEqual(p);
    expect(parsePairing(null)).toBeNull();
    expect(parsePairing("{not json")).toBeNull();
    expect(parsePairing(JSON.stringify({ token: p.token }))).toBeNull();
    expect(parsePairing(JSON.stringify({ token: 5, key: p.key }))).toBeNull();
  });

  it("encrypts with the paired key so only that key opens it", async () => {
    const file = await encryptWith('{"v":1}', p.key);
    expect(file).toMatch(/^[\w-]+$/);
    expect(await decryptBackup(file, p.key)).toBe('{"v":1}');
    await expect(decryptBackup(file, newKey())).rejects.toThrow();
  });

  it("never sends the same bytes twice for the same data", async () => {
    expect(await encryptWith("same", p.key)).not.toBe(await encryptWith("same", p.key));
  });
});
