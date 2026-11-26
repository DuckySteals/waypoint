import { describe, expect, it } from "vitest";
import type { Subscription } from "./data";
import { upcomingDeadlines } from "./deadlines";
import { nextCharge, subscriptionSummary, yearlyCost } from "./subscriptions";

// Made-up figures only (ADR 0002).
const sub = (name: string, amount: number, every: Subscription["every"], next = ""): Subscription => ({ id: name, name, amount, every, next, note: "" });

describe("yearlyCost", () => {
  it.each([
    { every: "week" as const, cost: 520 },
    { every: "2 weeks" as const, cost: 260 },
    { every: "month" as const, cost: 120 },
    { every: "year" as const, cost: 10 },
  ])("$10 every $every is $$cost a year", ({ every, cost }) => {
    expect(yearlyCost(sub("x", 10, every))).toBe(cost);
  });
});

describe("nextCharge", () => {
  const TODAY = "2026-11-20";
  it.each([
    { every: "month" as const, next: "2026-11-25", expected: "2026-11-25", why: "still ahead" },
    { every: "month" as const, next: "2026-11-20", expected: "2026-11-20", why: "today" },
    { every: "month" as const, next: "2026-10-03", expected: "2026-12-03", why: "rolls past months" },
    { every: "month" as const, next: "2026-01-31", expected: "2026-11-30", why: "keeps the 31st, last day in short months" },
    { every: "2 weeks" as const, next: "2026-11-05", expected: "2026-12-03", why: "every 14 days: Nov 19 has passed" },
    { every: "week" as const, next: "2026-11-13", expected: "2026-11-20", why: "lands on today" },
    { every: "year" as const, next: "2025-02-14", expected: "2027-02-14", why: "yearly" },
    { every: "year" as const, next: "2024-02-29", expected: "2027-02-28", why: "leap day in a non-leap year" },
    { every: "month" as const, next: "", expected: "", why: "unknown date" },
  ])("$every from $next → $expected ($why)", ({ every, next, expected }) => {
    expect(nextCharge(sub("x", 1, every, next), TODAY)).toBe(expected);
  });

  it("handles a date years in the past", () => {
    expect(nextCharge(sub("x", 1, "week", "2020-01-02"), TODAY)).toBe("2026-11-26");
  });
});

describe("subscriptionSummary", () => {
  it("lists the most expensive per year first and totals them", () => {
    const s = subscriptionSummary([sub("app", 99, "year"), sub("gym", 25, "2 weeks"), sub("music", 11, "month")]);
    expect(s.rows.map((r) => r.name)).toEqual(["gym", "music", "app"]);
    expect(s.yearly).toBe(650 + 132 + 99);
    expect(s.monthly).toBeCloseTo(881 / 12);
  });
});

describe("Coming up", () => {
  it("shows each Subscription's next charge", () => {
    const list = upcomingDeadlines({ tasks: [], semesters: [], bills: [], trips: [], subscriptions: [sub("Gym", 25, "month", "2026-10-03"), sub("Unknown", 5, "month")] }, "2026-11-20");
    expect(list).toEqual([{ date: "2026-12-03", title: "Gym · $25.00", tag: "Subscription" }]);
  });
});
