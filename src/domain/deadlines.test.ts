import { describe, expect, it } from "vitest";
import type { Bill, Semester, Task, Trip } from "./data";
import { dayOfMonth, monthlyPace } from "./dates";
import { checklistOrder, nextBillDate, upcomingDeadlines } from "./deadlines";

// Made-up data only (ADR 0002).
const task = (id: string, due: string, done = false): Task => ({ id, title: id, due, done, note: "", from: "typed" });
const bill = (name: string, day: number): Bill => ({ id: name, name, amount: 10, day });
const semester = (start: string, due: string): Semester => ({
  id: "s", name: "Spring", start, due, credits: 0, perCredit: 0, feePerCredit: 0, flatFees: 0, books: 0, saved: 0, funding: [], classes: [],
});
const trip = (name: string, start: string, status: Trip["status"] = "planned"): Trip => ({
  id: name, name, location: "", start, end: start, lodgingRate: 0, mieRate: 0, advance: 0, status, expenses: [],
});
const none = { tasks: [], semesters: [], bills: [], subscriptions: [], trips: [] };

describe("nextBillDate", () => {
  it.each([
    { day: 25, today: "2026-11-20", next: "2026-11-25", why: "later this month" },
    { day: 20, today: "2026-11-20", next: "2026-11-20", why: "due today" },
    { day: 3, today: "2026-11-20", next: "2026-12-03", why: "already passed this month" },
    { day: 3, today: "2026-12-20", next: "2027-01-03", why: "rolls over the year" },
    { day: 31, today: "2027-02-10", next: "2027-02-28", why: "short month: last day" },
    { day: 31, today: "2028-02-10", next: "2028-02-29", why: "leap year" },
    { day: 31, today: "2026-11-05", next: "2026-11-30", why: "30-day month" },
    { day: 31, today: "2026-12-01", next: "2026-12-31", why: "31-day month keeps the 31st" },
  ])("day $day on $today → $next ($why)", ({ day, today, next }) => {
    expect(nextBillDate(day, today)).toBe(next);
  });
});

describe("upcomingDeadlines", () => {
  const TODAY = "2026-11-20";

  it("includes open dated Tasks only", () => {
    const tasks = [task("open", "2026-11-25"), task("done", "2026-11-26", true), task("undated", "")];
    expect(upcomingDeadlines({ ...none, tasks }, TODAY).map((d) => d.title)).toEqual(["open"]);
  });

  it("includes Tuition due dates and class starts", () => {
    const list = upcomingDeadlines({ ...none, semesters: [semester("2027-01-11", "2026-12-17")] }, TODAY);
    expect(list.map((d) => [d.date, d.tag])).toEqual([["2026-12-17", "Tuition"], ["2027-01-11", "School"]]);
  });

  it("includes only TDYs that haven't started", () => {
    const trips = [trip("next", "2026-12-01"), trip("going", "2026-12-02", "on TDY")];
    expect(upcomingDeadlines({ ...none, trips }, TODAY).map((d) => d.title)).toEqual(["TDY: next"]);
  });

  it("leaves out past dates, keeps today, sorts soonest first and stops at the limit", () => {
    const tasks = ["2026-11-19", "2026-11-20", "2026-12-05", "2026-11-22"].map((due) => task(due, due));
    const list = upcomingDeadlines({ ...none, tasks, bills: [bill("Phone", 21)] }, TODAY, 3);
    expect(list.map((d) => d.date)).toEqual(["2026-11-20", "2026-11-21", "2026-11-22"]);
  });

  it("shows a Bill's amount in its title", () => {
    expect(upcomingDeadlines({ ...none, bills: [bill("Phone", 21)] }, TODAY)[0]).toEqual({ date: "2026-11-21", title: "Phone · $10.00", tag: "Bill" });
  });
});

describe("checklistOrder", () => {
  it("puts open Tasks first, soonest due first, undated last", () => {
    const tasks = [task("done", "2026-11-01", true), task("undated", ""), task("later", "2026-12-01"), task("sooner", "2026-11-21")];
    expect(checklistOrder(tasks).map((t) => t.id)).toEqual(["sooner", "later", "undated", "done"]);
  });
});

describe("date helpers", () => {
  it("monthlyPace spreads an amount over the months left, at least one", () => {
    expect(monthlyPace(600, "2027-05-20", "2026-11-20")).toBeCloseTo(600 / (181 / 30.44));
    expect(monthlyPace(600, "2026-11-25", "2026-11-20")).toBe(600);
  });

  it("dayOfMonth clamps to the month's last day", () => {
    expect(dayOfMonth(2026, 4, 31)).toBe("2026-04-30");
    expect(dayOfMonth(2026, 1, 9)).toBe("2026-01-09");
  });
});
