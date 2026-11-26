import { describe, expect, it } from "vitest";
import type { Wish } from "./data";
import { wishlistSummary, wishState } from "./wishlist";

// Made-up figures only (ADR 0002).
const ADDED = "2026-11-20T10:00:00.000Z";
const wish = (price: number, over: Partial<Wish> = {}): Wish => ({ id: String(price), name: "Thing", price, addedAt: ADDED, link: "", status: "waiting", decidedOn: "", ...over });
const at = (hours: number) => new Date(new Date(ADDED).getTime() + hours * 3600000);

describe("wishState", () => {
  it("makes $50 or more wait 48 hours", () => {
    expect(wishState(wish(50), at(0))).toEqual({ kind: "waiting", hoursLeft: 48 });
    expect(wishState(wish(300), at(30.5))).toEqual({ kind: "waiting", hoursLeft: 18 });
    expect(wishState(wish(300), at(47.9))).toEqual({ kind: "waiting", hoursLeft: 1 });
    expect(wishState(wish(300), at(48))).toEqual({ kind: "ready" });
  });

  it("doesn't make anything under $50 wait", () => {
    expect(wishState(wish(49.99), at(0))).toEqual({ kind: "ready" });
  });

  it("treats a missing or broken timestamp as ready, never stuck", () => {
    expect(wishState(wish(300, { addedAt: "" }), at(0))).toEqual({ kind: "ready" });
  });

  it("reports decided Wishes as they are", () => {
    expect(wishState(wish(300, { status: "bought" }), at(0))).toEqual({ kind: "bought" });
    expect(wishState(wish(300, { status: "skipped" }), at(0))).toEqual({ kind: "skipped" });
  });
});

describe("wishlistSummary", () => {
  it("splits open and decided Wishes and adds up what skipping kept", () => {
    const s = wishlistSummary([
      wish(100, { id: "old", addedAt: "2026-11-01T00:00:00Z" }),
      wish(200, { id: "new", addedAt: "2026-11-19T00:00:00Z" }),
      wish(300, { id: "skip1", status: "skipped", decidedOn: "2026-11-10" }),
      wish(50, { id: "skip2", status: "skipped", decidedOn: "2026-11-15" }),
      wish(900, { id: "bought", status: "bought", decidedOn: "2026-11-12" }),
    ]);
    expect(s.open.map((w) => w.id)).toEqual(["new", "old"]);
    expect(s.decided.map((w) => w.id)).toEqual(["skip2", "bought", "skip1"]);
    expect(s.kept).toBe(350);
  });
});
