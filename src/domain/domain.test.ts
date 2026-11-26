// The domain modules must load with no browser: no window, no localStorage, no store.
import { describe, expect, it } from "vitest";
import { parseBackup, starterData, uid } from "./data";
import { daysBetween, daysUntil, shortDate } from "./dates";
import { payoffMonths, scraEligible } from "./debt";
import { money } from "./money";
import { monthSummary } from "./month";
import { incomeMath } from "./pay";
import { semesterSummary } from "./semester";
import { tripMath } from "./tdy";

describe("domain modules", () => {
  it("load and run without a browser", () => {
    expect(typeof globalThis.window).toBe("undefined");
    expect(typeof globalThis.localStorage).toBe("undefined");
    const d = starterData();
    expect(uid()).not.toBe(uid());
    expect(parseBackup(JSON.stringify(d))?.categories).toHaveLength(d.categories.length);
    expect(money(1234.5)).toBe("$1,234.50");
    for (const i of d.incomes) expect(incomeMath(i).net).toBe(0);
    expect(monthSummary(d.incomes, d.txns, d.categories, "2026-11").income).toBe(0);
    expect(payoffMonths(0, 10, 50)).toBe(0);
    expect(scraEligible({ id: "x", name: "", type: "", balance: 1, apr: 10, minPayment: 1, opened: "2024-01-01", scra: "n/a", note: "" }, "2025-01-01")).toBe(true);
  });

  it("take today as an argument instead of reading the clock", () => {
    expect(daysBetween("2026-03-07", "2026-03-10")).toBe(3); // spans the US DST change
    expect(daysUntil("2026-12-17", "2026-11-20")).toBe(27);
    expect(daysUntil("", "2026-11-20")).toBe(Infinity);
    expect(shortDate("2026-12-17", "2026-11-20")).toBe("Dec 17");
    expect(shortDate("2027-01-11", "2026-11-20")).toBe("Jan 11, 2027");
    const s = { id: "s", name: "", start: "", due: "2027-03-20", credits: 10, perCredit: 100, feePerCredit: 0, flatFees: 0, books: 0, saved: 0, funding: [], classes: [] };
    expect(semesterSummary(s, "2026-11-20").days).toBe(120);
    expect(tripMath({ id: "t", name: "", location: "", start: "2026-12-01", end: "2026-12-05", lodgingRate: 0, mieRate: 0, advance: 0, status: "planned", expenses: [] }).days).toBe(5);
  });
});
