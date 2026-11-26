// The Plan tab's money plan: Bills split across the two halves of the month, and the counselor's
// Bucket ratios against Take-home.
import type { Bill, Bucket, Category, Debt, Deduction, Income } from "./data";
import { checksPerMonth } from "./pay";

// Recommended share of take-home pay, from the personal financial counselor's worksheets.
export const RATIOS: { bucket: Bucket; label: string; max: number }[] = [
  { bucket: "housing", label: "Housing", max: 0.35 },
  { bucket: "transport", label: "Transportation", max: 0.2 },
  { bucket: "other", label: "Everything else", max: 0.2 },
  { bucket: "savings", label: "Savings & TSP", max: 0.1 },
  { bucket: "debt", label: "Debt payments", max: 0.15 },
];

// Bills due 1st–14th are paid from the first half of the month's Take-home, the rest from the second half.
export function paycheckPlan(bills: Bill[], takeHome: number) {
  const half = takeHome / 2;
  const sorted = [...bills].sort((a, b) => a.day - b.day);
  return [
    { label: "1st–14th", bills: sorted.filter((b) => b.day < 15) },
    { label: "15th–end of month", bills: sorted.filter((b) => b.day >= 15) },
  ].map((p) => {
    const total = p.bills.reduce((a, b) => a + b.amount, 0);
    return { ...p, total, left: half - total };
  });
}

// Retirement deductions come out before Take-home but still count as saving.
const isRetirement = (d: Deduction) => /TSP|401|IRA/i.test(d.name);

// Each Bucket's monthly amount (Category budgets, plus Debt minimums for debt and retirement deductions for
// savings) as a share of Take-home. Savings is a floor ("at least"); every other Bucket is a ceiling.
export function ratioReport(categories: Category[], incomes: Income[], debts: Debt[], takeHome: number) {
  const minimums = debts.reduce((a, d) => a + d.minPayment, 0);
  const retirement = incomes.reduce(
    (a, i) => a + i.deductions.filter(isRetirement).reduce((x, d) => x + d.amount, 0) * checksPerMonth(i.freq),
    0,
  );
  const rows = RATIOS.map((r) => {
    let amount = categories.filter((c) => c.bucket === r.bucket).reduce((a, c) => a + c.limit, 0);
    if (r.bucket === "debt") amount += minimums;
    if (r.bucket === "savings") amount += retirement;
    const pct = takeHome > 0 ? amount / takeHome : 0;
    const floor = r.bucket === "savings";
    return { ...r, amount, pct, floor, ok: floor ? pct >= r.max : pct <= r.max };
  });
  const planned = rows.reduce((a, r) => a + r.amount, 0);
  return { rows, planned, surplus: takeHome - planned };
}
