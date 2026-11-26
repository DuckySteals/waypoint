// The Wishlist and its 48-hour rule: anything $50 or more waits two days before you decide.
import type { Wish } from "./data";

export const WAIT_HOURS = 48;
export const WAIT_FROM = 50;
const HOUR_MS = 3600000;

export type WishState = { kind: "waiting"; hoursLeft: number } | { kind: "ready" } | { kind: "bought" } | { kind: "skipped" };

export function wishState(w: Wish, now: Date): WishState {
  if (w.status !== "waiting") return { kind: w.status };
  const added = new Date(w.addedAt).getTime();
  if (w.price < WAIT_FROM || Number.isNaN(added)) return { kind: "ready" };
  const hoursLeft = Math.ceil((added + WAIT_HOURS * HOUR_MS - now.getTime()) / HOUR_MS);
  return hoursLeft > 0 ? { kind: "waiting", hoursLeft } : { kind: "ready" };
}

// Open Wishes (newest first) and decided ones (most recently decided first), plus the money kept by skipping.
export function wishlistSummary(wishes: Wish[]) {
  const open = wishes.filter((w) => w.status === "waiting").sort((a, b) => b.addedAt.localeCompare(a.addedAt));
  const decided = wishes.filter((w) => w.status !== "waiting").sort((a, b) => b.decidedOn.localeCompare(a.decidedOn));
  const kept = decided.filter((w) => w.status === "skipped").reduce((a, w) => a + w.price, 0);
  return { open, decided, kept };
}
