import { createMemo, createSignal, For, Show } from "solid-js";
import { type Expense, PAID_WITH, type Trip, TRIP_STATUSES, uid } from "../domain/data";
import { shortDate, today } from "../domain/dates";
import { money } from "../domain/money";
import { data, removeFrom, setData, updateIn } from "../store";
import { defaultExpenseDate, EXPENSE_CATEGORIES, LODGING, missingReceipt, RECEIPT_AT, tripMath } from "../domain/tdy";
import { Card, openForm, Stat } from "../ui";

function tripForm(t?: Trip, onNew?: (id: string) => void) {
  openForm<Omit<Trip, "id" | "expenses">>({
    title: t ? "Edit TDY" : "New TDY",
    fields: {
      name: { label: "Name", type: "text", value: t?.name, required: true, placeholder: "Annual training" },
      location: { label: "Location", type: "text", value: t?.location, placeholder: "Fort McCoy, WI" },
      start: { label: "Start (travel day)", type: "date", value: t?.start, required: true },
      end: { label: "End (travel day)", type: "date", value: t?.end, required: true },
      lodgingRate: { label: "Lodging rate / night (max)", type: "number", value: t?.lodgingRate },
      mieRate: { label: "M&IE rate / day", type: "number", value: t?.mieRate },
      advance: { label: "Advance received", type: "number", value: t?.advance ?? 0 },
      status: { label: "Status", type: "select", value: t?.status ?? "planned", options: TRIP_STATUSES },
    },
    onSave: (v) => {
      if (t) {
        setData((d) => updateIn(d.trips, t.id, (x) => Object.assign(x, v)));
        return;
      }
      const id = uid();
      setData((d) => void d.trips.unshift({ id, expenses: [], ...v }));
      onNew?.(id);
    },
    onDelete: t && (() => setData((d) => removeFrom(d.trips, t.id))),
  });
}

function expenseForm(t: Trip, e?: Expense) {
  openForm<Omit<Expense, "id">>({
    title: e ? "Edit expense" : "Add expense",
    fields: {
      category: { label: "Type", type: "select", value: e?.category ?? LODGING, options: EXPENSE_CATEGORIES },
      amount: { label: "Amount", type: "number", value: e?.amount, required: true },
      date: { label: "Date", type: "date", value: e?.date ?? defaultExpenseDate(t, today()) },
      paidWith: { label: "Paid with", type: "select", value: e?.paidWith ?? "gtc", options: PAID_WITH },
      receipt: { label: "I have the receipt", type: "checkbox", value: e?.receipt ?? false },
      note: { label: "Note", type: "text", value: e?.note, placeholder: "e.g. 312 mi round trip" },
    },
    onSave: (v) =>
      setData((d) =>
        updateIn(d.trips, t.id, (trip) => {
          if (e) updateIn(trip.expenses, e.id, (x) => Object.assign(x, v));
          else trip.expenses.push({ id: uid(), ...v });
        }),
      ),
    onDelete: e && (() => setData((d) => updateIn(d.trips, t.id, (trip) => removeFrom(trip.expenses, e.id)))),
  });
}

export default function Tdy() {
  const [openId, setOpenId] = createSignal<string | null>(null);
  const trip = createMemo(() => data.trips.find((t) => t.id === openId()));

  return (
    <div class="page">
      <Show
        when={trip()}
        fallback={
          <>
            <button class="btn primary block" onClick={() => tripForm(undefined, (id) => setOpenId(id))}>+ New TDY</button>
            <Show when={data.trips.length} fallback={<p class="muted center">No TDYs yet. Add one to track per diem, receipts and your GTC.</p>}>
              <For each={data.trips}>
                {(t) => (
                  <section class="card tap" onClick={() => setOpenId(t.id)}>
                    <div class="split">
                      <h3>{t.name}</h3>
                      <span class={["pill", t.status.replace(" ", "-")]}>{t.status}</span>
                    </div>
                    <div class="muted small">
                      {t.location} · {shortDate(t.start, today())} – {shortDate(t.end, today())} · {tripMath(t).days} days
                    </div>
                    <div class="row-stats">
                      <Stat label="Entitled" value={money(tripMath(t).entitlement, false)} />
                      <Stat label="To your bank" value={money(tripMath(t).toBank, false)} tone="gold" />
                      <Stat label="On GTC" value={money(tripMath(t).gtc, false)} tone={tripMath(t).gtc ? "danger" : "muted"} />
                    </div>
                  </section>
                )}
              </For>
            </Show>
            <p class="muted small fine">
              Look up lodging and M&IE rates for your duty location at travel.dod.mil (Per Diem Rates). First and last travel
              days pay 75% M&IE. Keep receipts for lodging and anything ${RECEIPT_AT} or more.
            </p>
          </>
        }
      >
        {(t) => (
          <>
            <div class="month-nav">
              <button class="icon-btn" onClick={() => setOpenId(null)} aria-label="Back">‹</button>
              <h2>{t().name}</h2>
              <button class="link" onClick={() => tripForm(t())}>Edit</button>
            </div>
            <Card>
              <div class="muted small">
                {t().location} · {shortDate(t().start, today())} – {shortDate(t().end, today())} · {tripMath(t()).days} days / {tripMath(t()).nights} nights
              </div>
              <div class="row-stats">
                <Stat label="Reimbursement" value={money(tripMath(t()).net)} tone={tripMath(t()).net >= 0 ? "gold" : "danger"} sub={tripMath(t()).net < 0 ? "advance exceeds entitlement" : "after advance"} />
                <Stat label="Split to GTC" value={money(tripMath(t()).gtc)} tone={tripMath(t()).gtc ? "danger" : "muted"} sub="pays off the card" />
                <Stat label="To your bank" value={money(tripMath(t()).toBank)} tone={tripMath(t()).toBank >= 0 ? "success" : "danger"} sub={tripMath(t()).toBank < 0 ? "you'll owe the GTC the rest" : "after GTC split"} />
              </div>
              <table class="ledger">
                <tbody>
                  <tr>
                    <td>M&IE ({money(t().mieRate)}/day, 75% first & last)</td>
                    <td>{money(tripMath(t()).mie)}</td>
                  </tr>
                  <tr>
                    <td>Lodging (cap {money(tripMath(t()).lodgingCap)})</td>
                    <td>{money(tripMath(t()).lodging)}</td>
                  </tr>
                  <tr>
                    <td>Other reimbursable</td>
                    <td>{money(tripMath(t()).other)}</td>
                  </tr>
                  <tr class="total">
                    <td>Entitlement</td>
                    <td>{money(tripMath(t()).entitlement)}</td>
                  </tr>
                  <tr>
                    <td>Advance</td>
                    <td>−{money(t().advance)}</td>
                  </tr>
                  <tr>
                    <td>You paid out of pocket</td>
                    <td>{money(tripMath(t()).personal)}</td>
                  </tr>
                </tbody>
              </table>
              <Show when={tripMath(t()).overCap > 0}>
                <p class="callout danger">Lodging is {money(tripMath(t()).overCap)} over the cap. That part won't be reimbursed unless you get actual-expense approval.</p>
              </Show>
              <Show when={tripMath(t()).missingReceipts > 0}>
                <p class="callout">{tripMath(t()).missingReceipts} expense(s) need a receipt (lodging or ${RECEIPT_AT}+).</p>
              </Show>
              <div class="btn-row">
                <For each={TRIP_STATUSES}>
                  {(s) => (
                    <button
                      class={["chip", { on: t().status === s }]}
                      onClick={() => setData((d) => updateIn(d.trips, t().id, (x) => (x.status = s)))}
                    >
                      {s}
                    </button>
                  )}
                </For>
              </div>
            </Card>

            <Card title="Expenses" action={<button class="link" onClick={() => expenseForm(t())}>+ Add</button>}>
              <Show when={t().expenses.length} fallback={<p class="muted">Log lodging, airfare, rental, mileage…</p>}>
                <ul class="list">
                  <For each={[...t().expenses].sort((a, b) => a.date.localeCompare(b.date))}>
                    {(e) => (
                      <li class="list-row tap" onClick={() => expenseForm(t(), e)}>
                        <div class="grow">
                          <div>
                            {e.category}
                            <Show when={missingReceipt(e)}>
                              <span class="pill warn">receipt</span>
                            </Show>
                          </div>
                          <div class="muted small">
                            {shortDate(e.date, today())} · {e.paidWith === "gtc" ? "GTC" : "Personal"}
                            {e.note ? ` · ${e.note}` : ""}
                          </div>
                        </div>
                        <b>{money(e.amount)}</b>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </Card>
          </>
        )}
      </Show>
    </div>
  );
}
