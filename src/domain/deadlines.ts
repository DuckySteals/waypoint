// Deadlines: every dated thing on Home's Coming up list, and the Checklist's order.
import type { Bill, Semester, Subscription, Task, Trip } from "./data";
import { dayOfMonth, daysUntil } from "./dates";
import { money } from "./money";
import { nextCharge } from "./subscriptions";

export interface Deadline {
  date: string;
  title: string;
  tag: "Task" | "Tuition" | "School" | "Bill" | "Subscription" | "TDY";
}

// A Bill's next due date on or after today. A day the month doesn't have becomes its last day.
export function nextBillDate(day: number, today: string) {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  const thisMonth = dayOfMonth(year, month, day);
  if (thisMonth >= today) return thisMonth;
  return month === 12 ? dayOfMonth(year + 1, 1, day) : dayOfMonth(year, month + 1, day);
}

interface DeadlineSources {
  tasks: Task[];
  semesters: Semester[];
  bills: Bill[];
  subscriptions: Subscription[];
  trips: Trip[];
}

// What's coming up from today on, soonest first: open dated Tasks, Tuition due dates, class starts,
// each Bill's next due date, each Subscription's next charge, and TDYs that haven't started yet.
export function upcomingDeadlines(from: DeadlineSources, today: string, limit = 7): Deadline[] {
  const list: Deadline[] = [];
  for (const t of from.tasks) if (!t.done && t.due !== "") list.push({ date: t.due, title: t.title, tag: "Task" });
  for (const s of from.semesters) {
    if (s.due !== "") list.push({ date: s.due, title: `${s.name} tuition due`, tag: "Tuition" });
    if (s.start !== "") list.push({ date: s.start, title: `${s.name} classes start`, tag: "School" });
  }
  for (const b of from.bills) list.push({ date: nextBillDate(b.day, today), title: `${b.name} · ${money(b.amount)}`, tag: "Bill" });
  for (const sub of from.subscriptions) {
    const date = nextCharge(sub, today);
    if (date !== "") list.push({ date, title: `${sub.name} · ${money(sub.amount)}`, tag: "Subscription" });
  }
  for (const t of from.trips) if (t.status === "planned" && t.start !== "") list.push({ date: t.start, title: `TDY: ${t.name}`, tag: "TDY" });
  return list
    .filter((x) => daysUntil(x.date, today) >= 0)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, limit);
}

// Checklist order: open Tasks before done ones, soonest due first, undated last.
export function checklistOrder(tasks: Task[]): Task[] {
  const due = (t: Task) => (t.due === "" ? "9999-99-99" : t.due);
  return [...tasks].sort((a, b) => Number(a.done) - Number(b.done) || due(a).localeCompare(due(b)));
}
