import { createMemo, createSignal, For, Show } from "solid-js";
import { type Bill, BUCKETS, type Category, type Goal, type Subscription, SUBSCRIPTION_PERIODS, type Txn, uid, type Wish } from "../domain/data";
import { monthlyPace, monthOf, shortDate, today } from "../domain/dates";
import { money } from "../domain/money";
import { monthSummary, renameCategory } from "../domain/month";
import { nextCharge, subscriptionSummary, yearlyCost } from "../domain/subscriptions";
import { WAIT_FROM, WAIT_HOURS, wishlistSummary, wishState } from "../domain/wishlist";
import { data, removeFrom, setData, updateIn } from "../store";
import { Bar, Card, openForm, Stat } from "../ui";

const shift = (m: string, n: number) => {
  const y = Number(m.slice(0, 4));
  const mo = Number(m.slice(5, 7));
  return new Date(y, mo - 1 + n, 1).toLocaleDateString("en-CA").slice(0, 7);
};
const monthName = (m: string) => new Date(`${m}-01T00:00`).toLocaleDateString("en-US", { month: "long", year: "numeric" });
const ordinal = (n: number) => {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
};

// Savings transfers go to Categories in the savings Bucket (the Starter data has one called Savings).
const savingsCategories = () => {
  const names = data.categories.filter((c) => c.bucket === "savings").map((c) => c.name);
  return names.length > 0 ? names : ["Savings"];
};

const ENTRY_SIGNS: Record<Txn["kind"], string> = { out: "−", in: "+", save: "→ " };

const ENTRY_TITLES: Record<Txn["kind"], [add: string, edit: string]> = {
  out: ["Add expense", "Edit expense"],
  in: ["Add extra income", "Edit extra income"],
  save: ["Move to savings", "Edit savings transfer"],
};

// prefill: starting values for a new Entry; onAdded runs once it's saved (a Wish marked bought becomes an Expense).
export function txnForm(t?: Txn, kind: Txn["kind"] = "out", prefill: Partial<Pick<Txn, "amount" | "category" | "note">> = {}, onAdded?: () => void) {
  const k = t?.kind ?? kind;
  const cats = k === "in" ? data.incomeCategories : k === "save" ? savingsCategories() : data.categories.map((c) => c.name);
  openForm<Pick<Txn, "amount" | "category" | "date" | "note">>({
    title: ENTRY_TITLES[k][t ? 1 : 0],
    fields: {
      amount: { label: "Amount", type: "number", value: t?.amount ?? prefill.amount, required: true },
      category: { label: "Category", type: "select", value: t?.category ?? prefill.category ?? cats[0], options: cats },
      date: { label: "Date", type: "date", value: t?.date ?? today(), required: true },
      note: { label: "Note", type: "text", value: t?.note ?? prefill.note, placeholder: "optional" },
    },
    onSave: (v) => {
      setData((d) => {
        if (t) updateIn(d.txns, t.id, (x) => Object.assign(x, v));
        else d.txns.push({ id: uid(), kind: k, ...v });
      });
      if (!t) onAdded?.();
    },
    onDelete: t && (() => setData((d) => removeFrom(d.txns, t.id))),
  });
}

function categoryForm(c?: Category) {
  openForm<Pick<Category, "name" | "limit" | "bucket">>({
    title: c ? "Edit category" : "New category",
    fields: {
      name: { label: "Name", type: "text", value: c?.name, required: true },
      limit: { label: "Monthly budget", type: "number", value: c?.limit },
      bucket: { label: "Counts toward (for ratios)", type: "select", value: c?.bucket ?? "other", options: BUCKETS },
    },
    onSave: (v) =>
      setData((d) => {
        if (c) {
          // Renaming a category moves its expenses along with it.
          renameCategory(d.txns, c.name, v.name);
          updateIn(d.categories, c.id, (x) => Object.assign(x, v));
        } else d.categories.push({ id: uid(), ...v });
      }),
    onDelete: c && (() => setData((d) => removeFrom(d.categories, c.id))),
  });
}

function billForm(b?: Bill) {
  openForm<Pick<Bill, "name" | "amount" | "day">>({
    title: b ? "Edit bill" : "New monthly bill",
    fields: {
      name: { label: "Name", type: "text", value: b?.name, required: true, placeholder: "Car insurance" },
      amount: { label: "Amount", type: "number", value: b?.amount, required: true },
      day: { label: "Due day of month", type: "number", value: b?.day ?? 1, step: "1" },
    },
    onSave: (v) =>
      setData((d) => {
        if (b) updateIn(d.bills, b.id, (x) => Object.assign(x, v));
        else d.bills.push({ id: uid(), ...v });
      }),
    onDelete: b && (() => setData((d) => removeFrom(d.bills, b.id))),
  });
}

function goalForm(g?: Goal) {
  openForm<Pick<Goal, "name" | "target" | "saved" | "due">>({
    title: g ? "Edit goal" : "New savings goal",
    fields: {
      name: { label: "Name", type: "text", value: g?.name, required: true },
      target: { label: "Target", type: "number", value: g?.target, required: true },
      saved: { label: "Saved so far", type: "number", value: g?.saved },
      due: { label: "Target date (optional)", type: "date", value: g?.due },
    },
    onSave: (v) =>
      setData((d) => {
        if (g) updateIn(d.goals, g.id, (x) => Object.assign(x, v));
        else d.goals.push({ id: uid(), ...v });
      }),
    onDelete: g && (() => setData((d) => removeFrom(d.goals, g.id))),
  });
}

function subscriptionForm(sub?: Subscription) {
  openForm<Omit<Subscription, "id">>({
    title: sub ? "Edit subscription" : "New subscription",
    fields: {
      name: { label: "Name", type: "text", value: sub?.name, required: true, placeholder: "Gym, music app…" },
      amount: { label: "Amount per charge", type: "number", value: sub?.amount, required: true },
      every: { label: "Charged every", type: "select", value: sub?.every ?? "month", options: SUBSCRIPTION_PERIODS },
      next: { label: "Next charge (or the last one)", type: "date", value: sub?.next },
      note: { label: "Note", type: "text", value: sub?.note, placeholder: "how to cancel, account…" },
    },
    onSave: (v) =>
      setData((d) => {
        if (sub) updateIn(d.subscriptions, sub.id, (x) => Object.assign(x, v));
        else d.subscriptions.push({ id: uid(), ...v });
      }),
    onDelete: sub && (() => setData((d) => removeFrom(d.subscriptions, sub.id))),
  });
}

function wishForm(w?: Wish) {
  openForm<Pick<Wish, "name" | "price" | "link">>({
    title: w ? "Edit wish" : "Add to wishlist",
    fields: {
      name: { label: "What is it?", type: "text", value: w?.name, required: true },
      price: { label: "Price", type: "number", value: w?.price, required: true },
      link: { label: "Link (optional)", type: "text", value: w?.link },
    },
    onSave: (v) =>
      setData((d) => {
        if (w) updateIn(d.wishes, w.id, (x) => Object.assign(x, v));
        else d.wishes.push({ id: uid(), ...v, addedAt: new Date().toISOString(), status: "waiting", decidedOn: "" });
      }),
    onDelete: w && (() => setData((d) => removeFrom(d.wishes, w.id))),
  });
}

function markDecided(w: Wish, status: "bought" | "skipped") {
  setData((d) =>
    updateIn(d.wishes, w.id, (x) => {
      x.status = status;
      x.decidedOn = today();
    }),
  );
}

// Bought opens a prefilled Expense; the Wish is marked bought only once that Expense is saved.
function buy(w: Wish) {
  const shopping = data.categories.find((c) => /shop/i.test(c.name))?.name;
  txnForm(undefined, "out", { amount: w.price, note: w.name, ...(shopping === undefined ? {} : { category: shopping }) }, () =>
    markDecided(w, "bought"),
  );
}

// "31h left" while a Wish is still inside its 48 hours, else null (time to decide).
function waitLabel(w: Wish) {
  const st = wishState(w, new Date());
  return st.kind === "waiting" ? `${String(st.hoursLeft)}h left` : null;
}

export default function Budget() {
  const [month, setMonth] = createSignal(monthOf(today()));
  const txns = createMemo(() =>
    data.txns.filter((t) => monthOf(t.date) === month()).sort((a, b) => b.date.localeCompare(a.date)),
  );
  const totals = createMemo(() => monthSummary(data.incomes, data.txns, data.categories, month()));
  const billsTotal = createMemo(() => data.bills.reduce((a, b) => a + b.amount, 0));
  const subs = createMemo(() => subscriptionSummary(data.subscriptions));
  const wishes = createMemo(() => wishlistSummary(data.wishes));

  return (
    <div class="page">
      <div class="month-nav">
        <button class="icon-btn" onClick={() => setMonth((m) => shift(m, -1))} aria-label="Previous month">‹</button>
        <h2>{monthName(month())}</h2>
        <button class="icon-btn" onClick={() => setMonth((m) => shift(m, 1))} aria-label="Next month">›</button>
      </div>

      <Card>
        <div class="row-stats">
          <Stat
            label="Income"
            value={money(totals().income, false)}
            tone="success"
            sub={totals().extra ? `pay + ${money(totals().extra, false)} extra` : "take-home from Plan"}
          />
          <Stat label="Spent" value={money(totals().spent, false)} tone="danger" />
          <Show when={totals().saved > 0}>
            <Stat label="Saved" value={money(totals().saved, false)} tone="success" />
          </Show>
          <Stat label="Left" value={money(totals().left, false)} tone={totals().left >= 0 ? "gold" : "danger"} />
        </div>
        <div class="btn-row">
          <button class="btn primary" onClick={() => txnForm(undefined, "out")}>− Expense</button>
          <button class="btn" onClick={() => txnForm(undefined, "in")}>+ Extra income</button>
          <button class="btn" onClick={() => txnForm(undefined, "save")}>→{"\u00a0"}Savings</button>
        </div>
      </Card>

      <Card title="Wishlist · 48-hour rule" action={<button class="link" onClick={() => wishForm()}>+ Add</button>}>
        <Show when={wishes().open.length > 0} fallback={<p class="muted small">Want something {money(WAIT_FROM, false)} or more? Add it here first and wait {WAIT_HOURS} hours before buying.</p>}>
          <ul class="list">
            <For each={wishes().open}>
              {(w) => (
                <li class="list-row">
                  <div class="grow tap" onClick={() => wishForm(w)}>
                    <div>{w.name}</div>
                    <div class="muted small">{money(w.price)}</div>
                  </div>
                  <Show
                    when={waitLabel(w)}
                    fallback={
                      <>
                        <button class="btn sm ghost" onClick={() => markDecided(w, "skipped")}>Skip</button>
                        <button class="btn sm" onClick={() => buy(w)}>Bought</button>
                      </>
                    }
                  >
                    {(label) => <span class="pill warn">{label()}</span>}
                  </Show>
                </li>
              )}
            </For>
          </ul>
        </Show>
        <Show when={wishes().kept > 0}>
          <p class="callout">Skipped so far: <b>{money(wishes().kept, false)}</b> you kept.</p>
        </Show>
        <Show when={wishes().decided.length > 0}>
          <ul class="list">
            <For each={wishes().decided.slice(0, 5)}>
              {(w) => (
                <li class="list-row tap done" onClick={() => wishForm(w)}>
                  <div class="grow muted small">{w.name} · {shortDate(w.decidedOn, today())}</div>
                  <span class={["pill", w.status === "skipped" ? "approved" : ""]}>{w.status}</span>
                  <span class="muted small">{money(w.price, false)}</span>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Card>

      <Card title="Categories" action={<button class="link" onClick={() => categoryForm()}>+ Add</button>}>
        <Show when={totals().expected === 0}>
          <p class="callout">Add your job and drill pay on the Plan tab and your take-home shows up here as income.</p>
        </Show>
        <Show when={totals().expected > 0}>
          <p class={["small", totals().unassigned < 0 ? "danger" : "muted"]}>
            Budgeted {money(totals().budgeted, false)} of {money(totals().income, false)} ·{" "}
            {totals().unassigned >= 0
              ? `${money(totals().unassigned, false)} not assigned yet`
              : `over by ${money(-totals().unassigned, false)}`}
          </p>
        </Show>
        <Show when={totals().budgeted === 0}>
          <p class="muted small">Tap a category to give it a monthly budget.</p>
        </Show>
        <ul class="list">
          <For each={data.categories}>
            {(c) => (
              <li class="list-row tap" onClick={() => categoryForm(c)}>
                <div class="grow">
                  <div class="split">
                    <span>{c.name}</span>
                    <span class={{ danger: c.limit > 0 && (totals().byCategory[c.name] ?? 0) > c.limit }}>
                      {money(totals().byCategory[c.name] ?? 0, false)}
                      <Show when={c.limit > 0}>
                        <span class="muted"> / {money(c.limit, false)}</span>
                      </Show>
                    </span>
                  </div>
                  <Show when={c.limit > 0}>
                    <Bar value={totals().byCategory[c.name] ?? 0} max={c.limit} tone={(totals().byCategory[c.name] ?? 0) > c.limit ? "danger" : "gold"} />
                  </Show>
                </div>
              </li>
            )}
          </For>
        </ul>
      </Card>

      <Card title="Entries">
        <Show when={txns().length} fallback={<p class="muted">No entries this month.</p>}>
          <ul class="list">
            <For each={txns()}>
              {(t) => (
                <li class="list-row tap" onClick={() => txnForm(t)}>
                  <div class="grow">
                    <div>{t.note || t.category}</div>
                    <div class="muted small">
                      {shortDate(t.date, today())} · {t.category}
                    </div>
                  </div>
                  <b class={{ success: t.kind === "in", gold: t.kind === "save" }}>
                    {ENTRY_SIGNS[t.kind]}
                    {money(t.amount)}
                  </b>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Card>

      <Card title={`Monthly bills · ${money(billsTotal(), false)}`} action={<button class="link" onClick={() => billForm()}>+ Add</button>}>
        <Show when={data.bills.length} fallback={<p class="muted">Add rent, phone, insurance, subscriptions…</p>}>
          <ul class="list">
            <For each={[...data.bills].sort((a, b) => a.day - b.day)}>
              {(b) => (
                <li class="list-row tap" onClick={() => billForm(b)}>
                  <div class="grow">
                    <div>{b.name}</div>
                    <div class="muted small">due on the {ordinal(b.day)}</div>
                  </div>
                  <b>{money(b.amount)}</b>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Card>

      <Card title={`Subscriptions · ${money(subs().yearly, false)}/yr`} action={<button class="link" onClick={() => subscriptionForm()}>+ Add</button>}>
        <Show when={subs().rows.length > 0} fallback={<p class="muted">Gym, apps, streaming… Each one shows what it really costs in a year.</p>}>
          <p class="muted small">About {money(subs().monthly, false)} a month. Cancel the ones you don't use.</p>
          <ul class="list">
            <For each={subs().rows}>
              {(sub) => (
                <li class="list-row tap" onClick={() => subscriptionForm(sub)}>
                  <div class="grow">
                    <div>{sub.name}</div>
                    <div class="muted small">
                      {money(sub.amount)} every {sub.every}
                      <Show when={nextCharge(sub, today())}>{(next) => <> · next {shortDate(next(), today())}</>}</Show>
                    </div>
                  </div>
                  <b>{money(yearlyCost(sub), false)}/yr</b>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Card>

      <Card title="Savings goals" action={<button class="link" onClick={() => goalForm()}>+ Add</button>}>
        <ul class="list">
          <For each={data.goals}>
            {(g) => (
              <li class="list-row tap" onClick={() => goalForm(g)}>
                <div class="grow">
                  <div class="split">
                    <span>{g.name}</span>
                    <span>
                      {money(g.saved, false)} <span class="muted">/ {money(g.target, false)}</span>
                    </span>
                  </div>
                  <Bar value={g.saved} max={g.target} tone={g.saved >= g.target ? "success" : "gold"} />
                  <Show when={g.due && g.saved < g.target}>
                    <div class="muted small">
                      {money(monthlyPace(g.target - g.saved, g.due, today()), false)}/mo to hit it by {shortDate(g.due, today())}
                    </div>
                  </Show>
                </div>
              </li>
            )}
          </For>
        </ul>
      </Card>
    </div>
  );
}
