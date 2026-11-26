import { describe, expect, it } from "vitest";
import type { Expense, Trip } from "./data";
import { defaultExpenseDate, missingReceipt, openTdyTotals, tripMath } from "./tdy";

// Made-up figures only (ADR 0002).
let n = 0;
const expense = (category: string, amount: number, paidWith: Expense["paidWith"] = "personal", receipt = false): Expense => ({
  id: String(n++), date: "2026-12-01", category, amount, paidWith, receipt, note: "",
});
const tdy = (over: Partial<Trip> = {}): Trip => ({
  id: String(n++), name: "Course", location: "", start: "2026-12-01", end: "2026-12-05", lodgingRate: 100, mieRate: 60, advance: 0, status: "planned", expenses: [], ...over,
});

describe("tripMath", () => {
  it.each([
    { end: "2026-12-01", days: 1, nights: 0, mie: 45 }, // one day: 75%
    { end: "2026-12-02", days: 2, nights: 1, mie: 90 }, // first and last day at 75%
    { end: "2026-12-05", days: 5, nights: 4, mie: 90 + 180 }, // plus 3 full days
  ])("pays 75% M&IE on travel days ($days days)", ({ end, days, nights, mie }) => {
    expect(tripMath(tdy({ end }))).toMatchObject({ days, nights, mie });
  });

  it("has no days without both dates", () => {
    expect(tripMath(tdy({ end: "" }))).toMatchObject({ days: 0, mie: 0 });
  });

  it("caps lodging at the rate per night and reports the overage", () => {
    const m = tripMath(tdy({ mieRate: 0, expenses: [expense("Lodging", 480)] }));
    expect(m).toMatchObject({ lodgingSpent: 480, lodgingCap: 400, lodging: 400, overCap: 80, entitlement: 400 });
  });

  it("adds other reimbursable costs to the Entitlement", () => {
    const m = tripMath(tdy({ mieRate: 0, expenses: [expense("Lodging", 300), expense("Airfare", 250)] }));
    expect(m).toMatchObject({ lodging: 300, other: 250, entitlement: 550 });
  });

  it("pays the GTC first (Split disbursement) and the rest to the bank, after the Advance", () => {
    const m = tripMath(tdy({ mieRate: 0, advance: 100, expenses: [expense("Lodging", 400, "gtc"), expense("Airfare", 200, "personal")] }));
    expect(m).toMatchObject({ entitlement: 600, net: 500, gtc: 400, personal: 200, toBank: 100 });
  });

  it("goes negative when the Advance plus the GTC split exceed the Entitlement", () => {
    expect(tripMath(tdy({ mieRate: 0, advance: 300, expenses: [expense("Lodging", 200, "gtc")] })).toBank).toBe(-300);
  });

  it("counts missing receipts for lodging and anything $75 or more", () => {
    const expenses = [expense("Lodging", 50), expense("Taxi / rideshare", 75), expense("Parking", 74.99), expense("Airfare", 300, "gtc", true)];
    expect(expenses.map(missingReceipt)).toEqual([true, true, false, false]);
    expect(tripMath(tdy({ expenses })).missingReceipts).toBe(2);
  });
});

describe("openTdyTotals", () => {
  it("counts TDYs until paid and never subtracts a negative bank amount", () => {
    const trips = [
      tdy({ mieRate: 0, expenses: [expense("Airfare", 300, "personal"), expense("Lodging", 100, "gtc")] }), // +300 to bank
      tdy({ mieRate: 0, advance: 500 }), // advance exceeds: -500, counts as 0
      tdy({ status: "paid", mieRate: 0, expenses: [expense("Airfare", 999)] }),
    ];
    expect(openTdyTotals(trips)).toEqual({ count: 2, toBank: 300, gtc: 100 });
  });
});

describe("defaultExpenseDate", () => {
  it("is today during the TDY, else its first day", () => {
    expect(defaultExpenseDate(tdy(), "2026-12-03")).toBe("2026-12-03");
    expect(defaultExpenseDate(tdy(), "2026-11-20")).toBe("2026-12-01");
  });
});
