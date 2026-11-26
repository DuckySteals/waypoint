import { createMemo, createSignal, For, Show } from "solid-js";
import { type Debt, type Deduction, FREQS, type Income, PAY_KINDS, SCRA_STATUSES, uid } from "../domain/data";
import { shortDate, today } from "../domain/dates";
import { debtTotals, monthsToPayOff, payoffOrder, scraBadge, type PayoffMethod } from "../domain/debt";
import { paycheckPlan, ratioReport } from "../domain/plan";
import { money } from "../domain/money";
import { estimateTaxes, incomeMath, isTaxLine, payMath } from "../domain/pay";
import { data, removeFrom, setData, updateIn } from "../store";
import { Bar, Card, openForm, Stat } from "../ui";

const DEBT_TYPES = ["Credit card", "Car loan", "Student loan", "Personal loan", "Installment / store", "Other"];

function incomeForm(i?: Income) {
  openForm<Omit<Income, "id" | "deductions">>({
    title: i ? i.name : "Add income",
    fields: {
      name: { label: "Name", type: "text", value: i?.name, required: true, placeholder: "Target, Guard drill pay…" },
      kind: { label: "Type", type: "select", value: i?.kind ?? "job", options: PAY_KINDS },
      freq: { label: "How often you get paid", type: "select", value: i?.freq ?? "every 2 weeks", options: FREQS },
      hourly: { label: "Paid by the hour", type: "checkbox", value: i?.hourly ?? true },
      rate: { label: "Hourly wage", type: "number", value: i?.rate },
      hours: { label: "Hours per week", type: "number", value: i?.hours ?? 30 },
      gross: { label: "Or: gross pay per paycheck (if not hourly)", type: "number", value: i?.gross },
    },
    onSave: (v) =>
      setData((d) => {
        if (i) updateIn(d.incomes, i.id, (x) => Object.assign(x, v));
        else d.incomes.push({ id: uid(), deductions: [], ...v });
      }),
    onDelete: i && (() => setData((d) => removeFrom(d.incomes, i.id))),
  });
}

function deductionForm(i: Income, x?: Deduction) {
  openForm<Omit<Deduction, "id">>({
    title: x ? x.name : "Add deduction",
    fields: {
      name: { label: "Name", type: "text", value: x?.name, required: true, placeholder: "401(k), health insurance, TSP…" },
      amount: { label: "Amount per paycheck (from your paystub)", type: "number", value: x?.amount },
    },
    onSave: (v) =>
      setData((d) =>
        updateIn(d.incomes, i.id, (inc) => {
          if (x) updateIn(inc.deductions, x.id, (y) => Object.assign(y, v));
          else inc.deductions.push({ id: uid(), ...v });
        }),
      ),
    onDelete: x && (() => setData((d) => updateIn(d.incomes, i.id, (inc) => removeFrom(inc.deductions, x.id)))),
  });
}

// Replaces the tax lines with fresh estimates and keeps other deductions (401k, insurance…).
function fillTaxes(i: Income) {
  const est = estimateTaxes(i);
  setData((d) =>
    updateIn(d.incomes, i.id, (inc) => {
      inc.deductions = [...est, ...inc.deductions.filter((y) => !isTaxLine(y.name))];
    }),
  );
}

function debtForm(x?: Debt) {
  openForm<Omit<Debt, "id">>({
    title: x ? x.name : "Add debt",
    fields: {
      name: { label: "Lender / card", type: "text", value: x?.name, required: true, placeholder: "Navy Federal Visa" },
      type: { label: "Type", type: "select", value: x?.type ?? "Credit card", options: DEBT_TYPES },
      balance: { label: "Balance owed", type: "number", value: x?.balance, required: true },
      apr: { label: "Interest rate (APR %)", type: "number", value: x?.apr },
      minPayment: { label: "Minimum monthly payment", type: "number", value: x?.minPayment },
      opened: { label: "Date opened", type: "date", value: x?.opened },
      scra: { label: "SCRA letter", type: "select", value: x?.scra ?? "n/a", options: SCRA_STATUSES },
      note: { label: "Note", type: "text", value: x?.note, placeholder: "account # last 4, lender address…" },
    },
    onSave: (v) =>
      setData((d) => {
        if (x) updateIn(d.debts, x.id, (y) => Object.assign(y, v));
        else d.debts.push({ id: uid(), ...v });
      }),
    onDelete: x && (() => setData((d) => removeFrom(d.debts, x.id))),
  });
}

function serviceForm() {
  openForm<{ serviceStart: string }>({
    title: "Date entered active service",
    fields: { serviceStart: { label: "From your enlistment contract", type: "date", value: data.serviceStart } },
    onSave: (v) => setData((d) => void (d.serviceStart = v.serviceStart)),
  });
}

const fmtMonths = (m: number) => (m === Infinity ? "never at minimum" : m >= 12 ? `${Math.floor(m / 12)}y ${m % 12}m` : `${m} mo`);

export default function Plan() {
  const [method, setMethod] = createSignal<PayoffMethod>("avalanche");
  const pay = createMemo(() => payMath(data.incomes));
  const checks = createMemo(() => paycheckPlan(data.bills, pay().net));
  const debts = createMemo(() => payoffOrder(data.debts, method()));
  const totals = createMemo(() => debtTotals(data.debts, data.serviceStart));
  const ratios = createMemo(() => ratioReport(data.categories, data.incomes, data.debts, pay().net));

  return (
    <div class="page">
      <Card title="Income" action={<button class="link" onClick={() => incomeForm()}>+ Add</button>}>
        <div class="row-stats">
          <Stat label="Take-home" value={money(pay().net, false)} tone="gold" sub="per month" />
          <Stat label="Gross" value={money(pay().gross, false)} sub="per month" />
          <Stat label="Taxes & deductions" value={money(pay().deductions, false)} tone={pay().deductions ? "danger" : "muted"} sub="per month" />
        </div>
        <Show when={pay().gross === 0}>
          <p class="callout">
            Tap your job to enter your wage and hours, then hit <b>Estimate taxes</b>. Once you have real paystubs, tap
            each tax line and type in the actual amount.
          </p>
        </Show>
        <For each={data.incomes}>
          {(i) => (
            <div class="income">
              <div class="list-row tap" onClick={() => incomeForm(i)}>
                <div class="grow">
                  <div>
                    <b>{i.name}</b> <span class="pill">{i.kind}</span>
                  </div>
                  <div class="muted small">
                    {i.hourly ? `${money(i.rate)}/hr × ${i.hours} hrs/wk · ` : ""}paid {i.freq}
                  </div>
                </div>
                <div class="right">
                  <b>{money(incomeMath(i).net)}</b>
                  <div class="muted small">take-home / check</div>
                </div>
              </div>
              <table class="ledger">
                <tbody>
                  <tr>
                    <td>Gross per check</td>
                    <td>{money(incomeMath(i).gross)}</td>
                  </tr>
                  <For each={i.deductions}>
                    {(x) => (
                      <tr class="tap" onClick={() => deductionForm(i, x)}>
                        <td>{x.name}</td>
                        <td class="danger">−{money(x.amount)}</td>
                      </tr>
                    )}
                  </For>
                  <tr class="total">
                    <td>Take-home per check</td>
                    <td class="gold">{money(incomeMath(i).net)}</td>
                  </tr>
                  <tr>
                    <td class="muted">Per month</td>
                    <td class="muted">{money(incomeMath(i).monthlyNet)}</td>
                  </tr>
                </tbody>
              </table>
              <div class="btn-row">
                <button class="btn sm" onClick={() => fillTaxes(i)}>Estimate taxes</button>
                <button class="btn sm ghost" onClick={() => deductionForm(i)}>+ Deduction</button>
              </div>
              <Show when={i.kind === "guard"}>
                <p class="muted small">Guard pay (drill, AT, state active duty) isn't taxed by the state, so there's no state tax line.</p>
              </Show>
            </div>
          )}
        </For>
        <p class="muted small">
          Tax estimates use 2026 single-filer rates and treat each income as your only one. Your paystub is the real
          number.
        </p>
      </Card>

      <Card title="Paycheck plan">
        <Show when={data.bills.length} fallback={<p class="muted small">Add monthly bills on the Budget tab and they'll be split between the first and second half of the month here.</p>}>
          <For each={checks()} keyed={(c) => c.label}>
            {(c) => (
              <div>
                <div class="split">
                  <h4>{c().label}</h4>
                  <span class={c().left >= 0 ? "success" : "danger"}>
                    {money(c().left, false)} left
                  </span>
                </div>
                <ul class="list">
                  <For each={c().bills} fallback={<li class="muted small">No bills.</li>}>
                    {(b) => (
                      <li class="list-row">
                        <div class="grow">
                          {b.name} <span class="muted small">· due {b.day}</span>
                        </div>
                        <b>{money(b.amount)}</b>
                      </li>
                    )}
                  </For>
                </ul>
              </div>
            )}
          </For>
        </Show>
      </Card>

      <Card title="Debts" action={<button class="link" onClick={() => debtForm()}>+ Add</button>}>
        <div class="row-stats">
          <Stat label="Total owed" value={money(totals().balance, false)} tone={totals().balance ? "danger" : "muted"} />
          <Stat label="Minimums" value={money(totals().minimums, false)} sub="per month" />
        </div>
        <Show when={totals().scraToSend > 0}>
          <p class="callout">
            <b>{totals().scraToSend} debt(s) qualify for the SCRA 6% cap.</b> Fill in the counselor's SCRA letter with your info,
            the lender, the account number, your service date and the date you opened the account. Sign it, attach your
            enlistment contract, keep a copy, and send it to the lender.
          </p>
        </Show>
        <Show when={data.debts.length > 1}>
          <div class="btn-row">
            <button class={["chip", { on: method() === "avalanche" }]} onClick={() => setMethod("avalanche")}>Avalanche (highest APR first)</button>
            <button class={["chip", { on: method() === "snowball" }]} onClick={() => setMethod("snowball")}>Snowball (smallest first)</button>
          </div>
        </Show>
        <ul class="list">
          <For each={debts()} fallback={<li class="muted small">No debts. Keep it that way.</li>}>
            {(x, i) => (
              <li class="list-row tap" onClick={() => debtForm(x)}>
                <Show when={data.debts.length > 1}>
                  <div class="date-chip">
                    <b>{i() + 1}</b>
                    <span>pay</span>
                  </div>
                </Show>
                <div class="grow">
                  <div>
                    {x.name}
                    <Show when={scraBadge(x, data.serviceStart)}>
                      {(badge) => <span class={["pill", x.scra === "applied" ? "approved" : "warn"]}>SCRA: {badge()}</span>}
                    </Show>
                  </div>
                  <div class="muted small">
                    {x.type} · {x.apr}% APR · {money(x.minPayment, false)}/mo · paid off in {fmtMonths(monthsToPayOff(x))}
                  </div>
                </div>
                <b>{money(x.balance, false)}</b>
              </li>
            )}
          </For>
        </ul>
        <button class="link" onClick={serviceForm}>
          Active service date: {data.serviceStart ? shortDate(data.serviceStart, today()) : "set it (needed for SCRA)"}
        </button>
      </Card>

      <Card title="Spending ratios">
        <Show when={pay().net > 0} fallback={<p class="muted small">Fill in your pay above to compare your budget with the recommended ratios.</p>}>
          <p class="muted small">Your monthly category budgets plus debt minimums, as a share of take-home pay.</p>
          <For each={ratios().rows} keyed={(r) => r.bucket}>
            {(r) => (
              <div>
                <div class="split small">
                  <span>{r().label}</span>
                  <span class={r().ok || r().floor ? "" : "danger"}>
                    {money(r().amount, false)} · {Math.round(r().pct * 100)}% <span class="muted">/ {r().floor ? "at least" : "max"} {Math.round(r().max * 100)}%</span>
                  </span>
                </div>
                <Bar value={r().pct} max={r().max} tone={r().floor ? (r().ok ? "success" : "gold") : r().ok ? "gold" : "danger"} />
              </div>
            )}
          </For>
          <p class={["callout", { danger: ratios().surplus < 0 }]}>
            {ratios().surplus >= 0 ? "Surplus" : "Deficit"}: <b>{money(Math.abs(ratios().surplus), false)}/month</b> after your budget and debt
            payments.
          </p>
        </Show>
      </Card>
    </div>
  );
}
