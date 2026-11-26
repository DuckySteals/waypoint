import { describe, expect, it } from "vitest";
import type { Bill, Category, Debt, Income } from "./data";
import { debtTotals, effectiveApr, monthsToPayOff, payoffOrder, scraBadge } from "./debt";
import { paycheckPlan, ratioReport } from "./plan";

// Made-up figures only (ADR 0002).
const bill = (day: number, amount: number): Bill => ({ id: String(day), name: `B${String(day)}`, amount, day });
const debt = (over: Partial<Debt>): Debt => ({ id: "d", name: "Card", type: "Credit card", balance: 1000, apr: 20, minPayment: 50, opened: "2024-01-01", scra: "n/a", note: "", ...over });

describe("paycheckPlan", () => {
  it("splits Bills at the 15th and shows what's left of each half", () => {
    const [first, second] = paycheckPlan([bill(15, 500), bill(14, 100), bill(1, 50)], 2000);
    expect(first).toMatchObject({ total: 150, left: 850 });
    expect(first?.bills.map((b) => b.day)).toEqual([1, 14]);
    expect(second).toMatchObject({ total: 500, left: 500 });
  });
});

describe("ratioReport", () => {
  const categories: Category[] = [
    { id: "1", name: "Rent", limit: 700, bucket: "housing" },
    { id: "2", name: "Gas", limit: 100, bucket: "transport" },
    { id: "3", name: "Savings", limit: 100, bucket: "savings" },
  ];
  const tsp: Income = {
    id: "j", name: "Job", kind: "job", freq: "every 2 weeks", hourly: false, rate: 0, hours: 0, gross: 1000,
    deductions: [{ id: "t", name: "TSP 5%", amount: 50 }, { id: "f", name: "Federal tax", amount: 80 }],
  };

  it("adds Debt minimums to debt and retirement deductions to savings", () => {
    const { rows } = ratioReport(categories, [tsp], [debt({ minPayment: 60 })], 2000);
    const row = (b: string) => rows.find((r) => r.bucket === b);
    expect(row("debt")?.amount).toBe(60);
    expect(row("savings")?.amount).toBeCloseTo(100 + (50 * 26) / 12);
  });

  it("treats savings as a floor and the rest as ceilings", () => {
    const { rows } = ratioReport(categories, [], [], 2000);
    const row = (b: string) => rows.find((r) => r.bucket === b);
    expect(row("housing")).toMatchObject({ pct: 0.35, ok: true }); // exactly at the 35% max
    expect(row("savings")).toMatchObject({ pct: 0.05, floor: true, ok: false }); // under the 10% minimum
    const overRent: Category = { id: "1", name: "Rent", limit: 701, bucket: "housing" };
    expect(ratioReport([overRent], [], [], 2000).rows[0]?.ok).toBe(false);
  });

  it("reports the surplus or deficit after the plan", () => {
    expect(ratioReport(categories, [], [debt({ minPayment: 100 })], 2000)).toMatchObject({ planned: 1000, surplus: 1000 });
    expect(ratioReport(categories, [], [], 800).surplus).toBe(-100);
  });
});

describe("debts", () => {
  it("caps the APR at 6% only once the SCRA letter is applied", () => {
    expect(effectiveApr(debt({ apr: 20, scra: "sent" }))).toBe(20);
    expect(effectiveApr(debt({ apr: 20, scra: "applied" }))).toBe(6);
    expect(effectiveApr(debt({ apr: 4, scra: "applied" }))).toBe(4);
    expect(monthsToPayOff(debt({ apr: 20, scra: "applied", balance: 1200, minPayment: 100 }))).toBe(13);
  });

  it("orders avalanche by APR and snowball by balance", () => {
    const debts = [debt({ id: "a", apr: 10, balance: 300 }), debt({ id: "b", apr: 25, balance: 900 })];
    expect(payoffOrder(debts, "avalanche").map((d) => d.id)).toEqual(["b", "a"]);
    expect(payoffOrder(debts, "snowball").map((d) => d.id)).toEqual(["a", "b"]);
  });

  it("counts SCRA letters still to send and labels each Debt", () => {
    const debts = [debt({ opened: "2024-01-01" }), debt({ opened: "2024-01-01", scra: "applied" }), debt({ opened: "2026-01-01" })];
    expect(debtTotals(debts, "2025-01-01")).toEqual({ balance: 3000, minimums: 150, scraToSend: 1 });
    expect(debts.map((d) => scraBadge(d, "2025-01-01"))).toEqual(["send letter", "applied", null]);
  });
});
