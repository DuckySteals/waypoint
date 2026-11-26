// Subscriptions: what each one costs a year, and when it charges next.
import type { Subscription } from "./data";
import { dayOfMonth, daysBetween } from "./dates";

const PER_YEAR: Record<Subscription["every"], number> = { week: 52, "2 weeks": 26, month: 12, year: 1 };

export const yearlyCost = (s: Subscription) => s.amount * PER_YEAR[s.every];

function addPeriods(date: string, every: Subscription["every"], n: number) {
  const [y, m, d] = [Number(date.slice(0, 4)), Number(date.slice(5, 7)), Number(date.slice(8, 10))];
  if (every === "week" || every === "2 weeks") {
    const t = new Date(y, m - 1, d + n * (every === "week" ? 7 : 14));
    return t.toLocaleDateString("en-CA");
  }
  // Months and years keep the original day, moved to the last day in shorter months.
  const months = (m - 1) + n * (every === "month" ? 1 : 12);
  return dayOfMonth(y + Math.floor(months / 12), (months % 12) + 1, d);
}

// The next charge on or after today, counting forward from the saved charge date. Empty when unknown.
export function nextCharge(s: Subscription, today: string): string {
  if (s.next === "" || s.next >= today) return s.next;
  const step = s.every === "week" ? 7 : s.every === "2 weeks" ? 14 : s.every === "month" ? 28 : 365;
  // Jump close first so a long-forgotten date doesn't loop for years, then step to the first date on or after today.
  let n = Math.max(0, Math.floor(daysBetween(s.next, today) / step) - 1);
  let date = addPeriods(s.next, s.every, n);
  while (date < today) date = addPeriods(s.next, s.every, ++n);
  return date;
}

// Most expensive per year first, with the totals the card shows.
export function subscriptionSummary(subscriptions: Subscription[]) {
  const rows = [...subscriptions].sort((a, b) => yearlyCost(b) - yearlyCost(a));
  const yearly = rows.reduce((a, s) => a + yearlyCost(s), 0);
  return { rows, yearly, monthly: yearly / 12 };
}
