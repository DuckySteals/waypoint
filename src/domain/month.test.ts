import { describe, expect, it } from "vitest";
import type { Category, Income, Txn } from "./data";
import { monthSummary, renameCategory } from "./month";

// Made-up figures only (ADR 0002).
// A $2,000/month Pay source: monthly, $2,000 gross, no deductions.
const pay: Income[] = [{ id: "p", name: "Job", kind: "job", freq: "monthly", hourly: false, rate: 0, hours: 0, gross: 2000, deductions: [] }];
const categories: Category[] = [
  { id: "c1", name: "Food", limit: 400, bucket: "other" },
  { id: "c2", name: "Savings", limit: 300, bucket: "savings" },
];
let n = 0;
const entry = (kind: Txn["kind"], amount: number, category: string, date = "2026-11-10"): Txn => ({ id: String(n++), date, kind, amount, category, note: "" });

describe("monthSummary", () => {
  it("ticket 02: Savings transfers lower Left but aren't Spent", () => {
    const entries = [entry("out", 500, "Food"), entry("out", 300, "Food"), entry("save", 200, "Savings")];
    expect(monthSummary(pay, entries, categories, "2026-11")).toMatchObject({ income: 2000, spent: 800, saved: 200, left: 1000 });
  });

  it("adds Extra income from the same month only", () => {
    const entries = [entry("in", 75, "Gift"), entry("in", 999, "Gift", "2026-10-31"), entry("out", 50, "Food", "2026-12-01")];
    expect(monthSummary(pay, entries, categories, "2026-11")).toMatchObject({ expected: 2000, extra: 75, income: 2075, spent: 0, left: 2075 });
  });

  it("totals Expenses and Savings transfers per Category, not Extra income", () => {
    const entries = [entry("out", 20, "Food"), entry("out", 5, "Food"), entry("save", 100, "Savings"), entry("in", 50, "Food")];
    expect(monthSummary(pay, entries, categories, "2026-11").byCategory).toEqual({ Food: 25, Savings: 100 });
  });

  it("reports what's budgeted and what isn't assigned yet", () => {
    expect(monthSummary(pay, [], categories, "2026-11")).toMatchObject({ budgeted: 700, unassigned: 1300 });
    expect(monthSummary([], [], categories, "2026-11")).toMatchObject({ income: 0, unassigned: -700 });
  });

  it("goes negative when more goes out than comes in", () => {
    expect(monthSummary([], [entry("out", 40, "Food")], categories, "2026-11").left).toBe(-40);
  });
});

describe("renameCategory", () => {
  it("moves Expenses and Savings transfers along, but not Extra income", () => {
    const entries = [entry("out", 1, "Savings"), entry("save", 2, "Savings"), entry("in", 3, "Savings"), entry("out", 4, "Food")];
    renameCategory(entries, "Savings", "Rainy day");
    expect(entries.map((t) => t.category)).toEqual(["Rainy day", "Rainy day", "Savings", "Food"]);
  });
});
