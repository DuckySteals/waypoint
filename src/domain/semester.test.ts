import { describe, expect, it } from "vitest";
import type { Class, Funding, Semester } from "./data";
import { currentSemester, plannedCredits, semesterSummary } from "./semester";

const TODAY = "2026-11-20";

// Made-up figures only (ADR 0002).
const semester = (over: Partial<Semester> = {}): Semester => ({
  id: "s",
  name: "Spring",
  start: "2027-01-11",
  due: "2027-03-20", // 120 days after TODAY
  credits: 10,
  perCredit: 100,
  feePerCredit: 0,
  flatFees: 0,
  books: 0,
  saved: 0,
  funding: [],
  classes: [],
  ...over,
});
const fund = (kind: Funding["kind"], amount: number, status: Funding["status"] = "approved"): Funding => ({ id: `${kind}${String(amount)}`, name: "", amount, status, kind });
const cls = (credits: number, status: Class["status"], rate = 100): Class => ({ id: `${status}${String(credits)}`, code: "", title: "", credits, school: "", section: "", when: "", rate, status });

describe("semesterSummary", () => {
  it("costs tuition from the Semester's own credits when no Classes are listed", () => {
    const m = semesterSummary(semester({ credits: 10, perCredit: 150, feePerCredit: 2, flatFees: 50, books: 300 }), TODAY);
    expect(m).toMatchObject({ credits: 10, tuition: 1500, fees: 70, total: 1870 });
  });

  it("charges only planned and registered Classes", () => {
    const m = semesterSummary(semester({ classes: [cls(4, "registered", 200), cls(3, "planned", 200), cls(3, "waitlist"), cls(3, "backup"), cls(3, "dropped")] }), TODAY);
    expect(m).toMatchObject({ credits: 7, tuition: 1400 });
  });

  // The rule this module exists for: Reimbursements come back after you pay, so they never lower Still need.
  it.each([
    { name: "Reimbursement", funding: [fund("reimbursement", 1500)], stillNeed: 1500, netCost: 500 },
    { name: "Aid", funding: [fund("aid", 1500)], stillNeed: 0, netCost: 500 },
    { name: "both", funding: [fund("aid", 500), fund("reimbursement", 1000)], stillNeed: 1000, netCost: 500 },
  ])("Still need and Net cost with confirmed $name", ({ funding, stillNeed, netCost }) => {
    // $2,000 Semester with $500 saved.
    const m = semesterSummary(semester({ credits: 20, saved: 500, funding }), TODAY);
    expect(m.total).toBe(2000);
    expect(m).toMatchObject({ stillNeed, netCost });
  });

  it("counts only approved or received Funding as confirmed", () => {
    const m = semesterSummary(semester({ funding: [fund("aid", 300, "planned"), fund("aid", 200, "applied"), fund("aid", 100, "received")] }), TODAY);
    expect(m).toMatchObject({ aid: 100, pendingAid: 500, stillNeed: 900, stillNeedIfPending: 400 });
  });

  it("totals every Reimbursement, confirmed or not", () => {
    const m = semesterSummary(semester({ funding: [fund("reimbursement", 300), fund("reimbursement", 200, "planned")] }), TODAY);
    expect(m).toMatchObject({ reimbursed: 300, pendingReimbursed: 200, reimbursementsExpected: 500, stillNeed: 1000 });
  });

  it("never goes below zero", () => {
    const m = semesterSummary(semester({ saved: 5000, funding: [fund("aid", 5000)] }), TODAY);
    expect(m).toMatchObject({ stillNeed: 0, netCost: 0 });
  });

  it("counts covered as money saved plus confirmed Aid", () => {
    expect(semesterSummary(semester({ saved: 250, funding: [fund("aid", 100), fund("reimbursement", 999)] }), TODAY).covered).toBe(350);
  });

  it("is full time from 12 credits", () => {
    expect(semesterSummary(semester({ credits: 11 }), TODAY).fullTime).toBe(false);
    expect(semesterSummary(semester({ credits: 12 }), TODAY).fullTime).toBe(true);
  });

  it("spreads Still need over the months left, at least one", () => {
    expect(semesterSummary(semester({ credits: 12 }), TODAY).perMonth).toBeCloseTo(1200 / (120 / 30.44));
    expect(semesterSummary(semester({ credits: 12, due: "2026-11-25" }), TODAY).perMonth).toBe(1200);
  });

  it.each([
    { due: "2026-12-21", days: 31, dueSoon: true, urgent: false },
    { due: "2026-12-22", days: 32, dueSoon: false, urgent: false },
    { due: "2026-12-10", days: 20, dueSoon: true, urgent: true },
    { due: "2026-12-11", days: 21, dueSoon: true, urgent: false },
  ])("due $due ($days days out): dueSoon $dueSoon, urgent $urgent", ({ due, days, dueSoon, urgent }) => {
    expect(semesterSummary(semester({ due }), TODAY)).toMatchObject({ days, dueSoon, urgent });
  });
});

describe("currentSemester", () => {
  const fall = semester({ id: "fall", start: "2026-08-24" }); // 88 days ago
  const spring = semester({ id: "spring", start: "2027-01-11" });

  it("keeps a Semester that started within about four months", () => {
    expect(currentSemester([fall, spring], TODAY)?.id).toBe("fall");
  });

  it("moves on once it started longer ago", () => {
    expect(currentSemester([fall, spring], "2027-01-01")?.id).toBe("spring");
  });

  it("falls back to the first Semester, or none", () => {
    expect(currentSemester([fall], "2030-01-01")?.id).toBe("fall");
    expect(currentSemester([], TODAY)).toBeUndefined();
  });
});

describe("plannedCredits", () => {
  it("adds up counted credits across Semesters", () => {
    expect(plannedCredits([semester({ credits: 12 }), semester({ classes: [cls(4, "registered"), cls(3, "waitlist")] })])).toBe(16);
  });
});
