// A month's money: Take-home from the Pay sources plus Extra income, what was Spent and moved to savings,
// and what's Left. Every page that shows a month reads it from here.
import type { Category, Income, Txn } from "./data";
import { monthOf } from "./dates";
import { payMath } from "./pay";

export interface MonthSummary {
  // Expected Take-home for a month from the Pay sources.
  expected: number;
  // Extra income logged in the month.
  extra: number;
  income: number;
  // Expenses only.
  spent: number;
  // Savings transfers: not spending, but no longer free to spend.
  saved: number;
  left: number;
  // Expenses and Savings transfers per Category name.
  byCategory: Partial<Record<string, number>>;
  // Sum of the Categories' monthly limits.
  budgeted: number;
  // Income not given to any Category yet (negative when over-budgeted).
  unassigned: number;
}

export function monthSummary(incomes: Income[], entries: Txn[], categories: Category[], month: string): MonthSummary {
  const inMonth = entries.filter((t) => monthOf(t.date) === month);
  const total = (kind: Txn["kind"]) => inMonth.filter((t) => t.kind === kind).reduce((a, t) => a + t.amount, 0);
  const expected = payMath(incomes).net;
  const extra = total("in");
  const income = expected + extra;
  const spent = total("out");
  const saved = total("save");
  const byCategory: Partial<Record<string, number>> = {};
  for (const t of inMonth) if (t.kind !== "in") byCategory[t.category] = (byCategory[t.category] ?? 0) + t.amount;
  const budgeted = categories.reduce((a, c) => a + c.limit, 0);
  return { expected, extra, income, spent, saved, left: income - spent - saved, byCategory, budgeted, unassigned: income - budgeted };
}

// Renaming a Category takes its Expenses and Savings transfers along. Extra income has its own categories.
export function renameCategory(entries: Txn[], from: string, to: string) {
  for (const t of entries) if (t.kind !== "in" && t.category === from) t.category = to;
}
