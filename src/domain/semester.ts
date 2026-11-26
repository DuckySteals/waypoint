// A Semester's summary: what it costs, what Funding covers, and what's Still needed by the Tuition due date.
import type { Class, FundKind, Semester } from "./data";
import { daysUntil, monthlyPace } from "./dates";

export const FULL_TIME_CREDITS = 12;

// Only planned and registered Classes count toward credits and cost; waitlist, backup and dropped cost nothing.
export const counts = (c: Class) => c.status === "planned" || c.status === "registered";

// With no Classes listed yet, the Semester's own credit count stands in.
const semesterCredits = (s: Semester) =>
  s.classes.length > 0 ? s.classes.filter(counts).reduce((a, c) => a + c.credits, 0) : s.credits;

export const plannedCredits = (semesters: Semester[]) => semesters.reduce((a, s) => a + semesterCredits(s), 0);

// The Semester Home features: the first one that started no more than ~4 months ago, else the first listed.
export const currentSemester = (semesters: Semester[], today: string) =>
  semesters.find((s) => daysUntil(s.start, today) >= -120) ?? semesters[0];

export function semesterSummary(s: Semester, today: string) {
  // With no classes listed yet, the semester's own credit count and default rate stand in.
  const listed = s.classes.length > 0;
  const credits = semesterCredits(s);
  const tuition = listed ? s.classes.filter(counts).reduce((a, c) => a + c.credits * c.rate, 0) : s.credits * s.perCredit;
  const fees = credits * s.feePerCredit + s.flatFees;
  const total = tuition + fees + s.books;
  const sum = (kind: FundKind, confirmed: boolean) =>
    s.funding
      .filter((f) => f.kind === kind && (f.status === "approved" || f.status === "received") === confirmed)
      .reduce((a, f) => a + f.amount, 0);
  const aid = sum("aid", true);
  const pendingAid = sum("aid", false);
  const reimbursed = sum("reimbursement", true);
  const pendingReimbursed = sum("reimbursement", false);
  // Still need: cash due by the tuition date. Reimbursements come back later, so they don't lower it.
  const stillNeed = Math.max(0, total - aid - s.saved);
  const stillNeedIfPending = Math.max(0, total - aid - pendingAid - s.saved);
  // Net cost: what the semester costs you once confirmed aid and reimbursements are in.
  const netCost = Math.max(0, total - aid - reimbursed);
  const days = daysUntil(s.due, today);
  return {
    credits,
    fullTime: credits >= FULL_TIME_CREDITS,
    tuition,
    fees,
    total,
    aid,
    pendingAid,
    reimbursed,
    pendingReimbursed,
    // Every Reimbursement, confirmed or not: money that comes back only after you've paid.
    reimbursementsExpected: reimbursed + pendingReimbursed,
    // Cash already in hand toward the bill: money set aside plus confirmed Aid.
    covered: s.saved + aid,
    stillNeed,
    stillNeedIfPending,
    netCost,
    days,
    // Within a month of the Tuition due date there's no time to save up: you need the money now.
    dueSoon: days <= 31,
    urgent: days < 21,
    perMonth: monthlyPace(stillNeed, s.due, today),
  };
}
