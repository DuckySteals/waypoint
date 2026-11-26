// Date helpers. Dates are plain "YYYY-MM-DD" strings in local time. Nothing here reads the clock
// except today(), which pages call and pass in: that keeps every calculation testable.

// The one place the app reads the clock.
export const today = () => new Date().toLocaleDateString("en-CA");

export const monthOf = (date: string) => date.slice(0, 7);

const DAY_MS = 86400000;
const midnight = (date: string) => new Date(`${date}T00:00`).getTime();

// Whole days from `from` to `to` (negative when `to` is earlier). Rounded, so DST changes don't matter.
export const daysBetween = (from: string, to: string) => Math.round((midnight(to) - midnight(from)) / DAY_MS);

// Days from `now` until `date`; Infinity when there's no date.
export const daysUntil = (date: string, now: string) => (date === "" ? Infinity : daysBetween(now, date));

// "Dec 17", with the year added when it isn't this year.
export const shortDate = (date: string, now: string) =>
  date === ""
    ? ""
    : new Date(`${date}T00:00`).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: date.slice(0, 4) === now.slice(0, 4) ? undefined : "numeric",
      });

const AVG_DAYS_PER_MONTH = 30.44;

// How much to put aside each month to have `amount` by `date`. At least one month, so a near or past
// date asks for the whole amount now.
export const monthlyPace = (amount: number, date: string, now: string) =>
  amount / Math.max(1, daysUntil(date, now) / AVG_DAYS_PER_MONTH);

const pad = (n: number) => String(n).padStart(2, "0");

// Day `day` of a month, moved to the month's last day when the month is shorter (the 31st in April is the 30th).
export function dayOfMonth(year: number, month: number, day: number) {
  const last = new Date(year, month, 0).getDate(); // month is 1-based; day 0 of the next month is this month's last
  return `${String(year)}-${pad(month)}-${pad(Math.min(day, last))}`;
}
