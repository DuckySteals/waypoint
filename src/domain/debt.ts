// Debt payoff and the SCRA cap.
import type { Debt } from "./data";

// SCRA caps interest at 6% on debts taken on before entering active service.
export const scraEligible = (d: Debt, serviceStart: string) => d.apr > 6 && d.opened !== "" && serviceStart !== "" && d.opened < serviceStart;

// Months to pay off at a fixed payment (Infinity if the payment doesn't cover interest).
export function payoffMonths(balance: number, apr: number, payment: number) {
  if (balance <= 0) return 0;
  const r = apr / 1200;
  if (r === 0) return payment > 0 ? Math.ceil(balance / payment) : Infinity;
  if (payment <= balance * r) return Infinity;
  return Math.ceil(-Math.log(1 - (r * balance) / payment) / Math.log(1 + r));
}

// The APR a Debt actually charges: capped at 6% once the SCRA letter has been applied.
export const effectiveApr = (d: Debt) => (d.scra === "applied" ? Math.min(d.apr, 6) : d.apr);

export const monthsToPayOff = (d: Debt) => payoffMonths(d.balance, effectiveApr(d), d.minPayment);

// Avalanche pays the highest APR first; snowball pays the smallest balance first.
export type PayoffMethod = "avalanche" | "snowball";
export const payoffOrder = (debts: Debt[], method: PayoffMethod) =>
  [...debts].sort((a, b) => (method === "avalanche" ? b.apr - a.apr : a.balance - b.balance));

export function debtTotals(debts: Debt[], serviceStart: string) {
  return {
    balance: debts.reduce((a, d) => a + d.balance, 0),
    minimums: debts.reduce((a, d) => a + d.minPayment, 0),
    // Eligible for the SCRA cap but not applied yet.
    scraToSend: debts.filter((d) => scraEligible(d, serviceStart) && d.scra !== "applied").length,
  };
}

// The SCRA badge for a Debt, or null when SCRA doesn't come into it.
export function scraBadge(d: Debt, serviceStart: string): string | null {
  if (d.scra !== "n/a") return d.scra;
  return scraEligible(d, serviceStart) ? "send letter" : null;
}
