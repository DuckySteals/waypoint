// A TDY's Entitlement under the JTR, its Split disbursement and what reaches the bank.
import type { Expense, Trip } from "./data";
import { daysBetween } from "./dates";

// Lodging is the Expense category the lodging cap applies to; the rest are other reimbursable costs.
export const LODGING = "Lodging";
export const EXPENSE_CATEGORIES = [LODGING, "Airfare", "Rental car", "Fuel (rental)", "POV mileage", "Taxi / rideshare", "Parking", "Baggage", "Tolls", "Other"];

// The JTR wants a receipt for lodging and for any expense of $75 or more.
export const RECEIPT_AT = 75;
export const needsReceipt = (e: Expense) => e.category === LODGING || e.amount >= RECEIPT_AT;
export const missingReceipt = (e: Expense) => !e.receipt && needsReceipt(e);

// A TDY stays open until its voucher is paid.
export const isOpen = (t: Trip) => t.status !== "paid";

// JTR: M&IE is 75% on the first and last travel days; lodging is reimbursed up to the
// locality rate per night; lodging and any expense of $75+ needs a receipt.
export function tripMath(t: Trip) {
  const days = t.start !== "" && t.end !== "" ? Math.max(1, daysBetween(t.start, t.end) + 1) : 0;
  const nights = Math.max(0, days - 1);
  const mie = days === 0 ? 0 : days === 1 ? t.mieRate * 0.75 : t.mieRate * 0.75 * 2 + t.mieRate * (days - 2);
  const lodgingSpent = t.expenses.filter((e) => e.category === LODGING).reduce((a, e) => a + e.amount, 0);
  const lodgingCap = t.lodgingRate * nights;
  const lodging = t.lodgingRate > 0 ? Math.min(lodgingSpent, lodgingCap) : lodgingSpent;
  const other = t.expenses.filter((e) => e.category !== LODGING).reduce((a, e) => a + e.amount, 0);
  const entitlement = mie + lodging + other;
  const gtc = t.expenses.filter((e) => e.paidWith === "gtc").reduce((a, e) => a + e.amount, 0);
  const personal = t.expenses.filter((e) => e.paidWith === "personal").reduce((a, e) => a + e.amount, 0);
  const missingReceipts = t.expenses.filter(missingReceipt).length;
  return {
    days,
    nights,
    mie,
    lodgingSpent,
    lodgingCap,
    lodging,
    overCap: Math.max(0, lodgingSpent - lodgingCap),
    other,
    entitlement,
    net: entitlement - t.advance,
    // Split disbursement pays the GTC first; the rest goes to your bank.
    toBank: entitlement - t.advance - gtc,
    gtc,
    personal,
    missingReceipts,
  };
}

// What Home shows for all open TDYs: how many, what's still coming to the bank, what's on the GTC.
// A TDY whose Advance already covers more than it pays adds nothing to the bank total.
export function openTdyTotals(trips: Trip[]) {
  const open = trips.filter(isOpen).map(tripMath);
  return {
    count: open.length,
    toBank: open.reduce((a, m) => a + Math.max(0, m.toBank), 0),
    gtc: open.reduce((a, m) => a + m.gtc, 0),
  };
}

// A new Expense defaults to today while on the TDY, else its first day.
export const defaultExpenseDate = (t: Trip, today: string) => (today >= t.start && today <= t.end ? today : t.start);
