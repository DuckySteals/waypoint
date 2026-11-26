import { createMemo, For, Show } from "solid-js";
import { type Class, CLASS_STATUSES, FUND_KINDS, FUND_STATUSES, type Funding, type Semester, type Task, uid } from "../domain/data";
import { checklistOrder } from "../domain/deadlines";
import { daysUntil, shortDate, today } from "../domain/dates";
import { money } from "../domain/money";
import { counts, plannedCredits, semesterSummary } from "../domain/semester";
import { data, removeFrom, setData, updateIn } from "../store";
import { Bar, Card, openForm, Stat } from "../ui";

function classForm(s: Semester, c?: Class) {
  openForm<Omit<Class, "id">>({
    title: c ? `Edit ${c.code}` : "Add class",
    fields: {
      code: { label: "Course number", type: "text", value: c?.code, required: true, placeholder: "ENGL 1101" },
      title: { label: "Title", type: "text", value: c?.title },
      credits: { label: "Credits", type: "number", value: c?.credits ?? 3, step: "1" },
      school: { label: "School", type: "text", value: c?.school ?? data.program.school },
      section: { label: "Section / ID", type: "text", value: c?.section, placeholder: "#000226" },
      when: { label: "Days, time & format", type: "text", value: c?.when, placeholder: "Thu 1:00–4:50 pm · online" },
      rate: { label: "Tuition per credit", type: "number", value: c?.rate ?? s.perCredit },
      status: { label: "Status (only planned & registered count)", type: "select", value: c?.status ?? "planned", options: CLASS_STATUSES },
    },
    onSave: (v) =>
      setData((d) =>
        updateIn(d.semesters, s.id, (sem) => {
          if (c) updateIn(sem.classes, c.id, (x) => Object.assign(x, v));
          else sem.classes.push({ id: uid(), ...v });
        }),
      ),
    onDelete: c && (() => setData((d) => updateIn(d.semesters, s.id, (sem) => removeFrom(sem.classes, c.id)))),
  });
}

function semesterForm(s?: Semester) {
  openForm<Omit<Semester, "id" | "funding" | "classes">>({
    title: s ? `Edit ${s.name}` : "Add semester",
    fields: {
      name: { label: "Semester", type: "text", value: s?.name, required: true, placeholder: "Fall 2027" },
      start: { label: "Classes start", type: "date", value: s?.start },
      due: { label: "Tuition due", type: "date", value: s?.due },
      credits: { label: "Credits (used only if no classes are listed)", type: "number", value: s?.credits ?? 15, step: "1" },
      perCredit: { label: "Default tuition per credit", type: "number", value: s?.perCredit ?? 186.96 },
      feePerCredit: { label: "Fees per credit", type: "number", value: s?.feePerCredit ?? 0.61 },
      flatFees: { label: "Flat fees (parking, etc.)", type: "number", value: s?.flatFees ?? 0 },
      books: { label: "Books, laptop & supplies", type: "number", value: s?.books ?? 600 },
      saved: { label: "Saved toward this semester", type: "number", value: s?.saved ?? 0 },
    },
    onSave: (v) =>
      setData((d) => {
        if (s) updateIn(d.semesters, s.id, (x) => Object.assign(x, v));
        else d.semesters.push({ id: uid(), funding: [], classes: [], ...v });
      }),
    onDelete: s && (() => setData((d) => removeFrom(d.semesters, s.id))),
  });
}

function fundingForm(s: Semester, f?: Funding) {
  openForm<Omit<Funding, "id">>({
    title: f ? "Edit funding" : "Add funding source",
    fields: {
      name: { label: "Source", type: "text", value: f?.name, required: true, placeholder: "Tuition Assistance" },
      amount: { label: "Amount for this semester", type: "number", value: f?.amount },
      status: { label: "Status", type: "select", value: f?.status ?? "planned", options: FUND_STATUSES },
      kind: {
        label: "Kind: aid pays the school before tuition is due; a reimbursement pays you back after (state tuition reimbursement, GI Bill)",
        type: "select",
        value: f?.kind ?? "aid",
        options: FUND_KINDS,
      },
    },
    onSave: (v) =>
      setData((d) =>
        updateIn(d.semesters, s.id, (sem) => {
          if (f) updateIn(sem.funding, f.id, (x) => Object.assign(x, v));
          else sem.funding.push({ id: uid(), ...v });
        }),
      ),
    onDelete: f && (() => setData((d) => updateIn(d.semesters, s.id, (sem) => removeFrom(sem.funding, f.id)))),
  });
}

function taskForm(t?: Task) {
  openForm<Pick<Task, "title" | "due" | "note">>({
    title: t ? "Edit task" : "New task",
    fields: {
      title: { label: "Task", type: "text", value: t?.title, required: true },
      due: { label: "Due", type: "date", value: t?.due },
      note: { label: "Notes", type: "textarea", value: t?.note },
    },
    onSave: (v) =>
      setData((d) => {
        if (t) updateIn(d.tasks, t.id, (x) => Object.assign(x, v));
        else d.tasks.push({ id: uid(), done: false, from: "typed", ...v });
      }),
    onDelete: t && (() => setData((d) => removeFrom(d.tasks, t.id))),
  });
}

function programForm() {
  const p = data.program;
  openForm<typeof p>({
    title: "Program",
    fields: {
      name: { label: "Program", type: "text", value: p.name },
      school: { label: "School", type: "text", value: p.school },
      totalCredits: { label: "Credits to graduate", type: "number", value: p.totalCredits, step: "1" },
      creditsDone: { label: "Credits completed", type: "number", value: p.creditsDone, step: "1" },
    },
    onSave: (v) => setData((d) => void Object.assign(d.program, v)),
  });
}

export default function School() {
  const planned = () => plannedCredits(data.semesters);
  const tasks = () => checklistOrder(data.tasks);

  return (
    <div class="page">
      <Card title={data.program.name} action={<button class="link" onClick={programForm}>Edit</button>}>
        <p class="muted small">{data.program.school}</p>
        <div class="row-stats">
          <Stat label="Completed" value={`${data.program.creditsDone} cr`} />
          <Stat label="Planned" value={`${planned()} cr`} tone="gold" />
          <Stat label="To go" value={`${Math.max(0, data.program.totalCredits - data.program.creditsDone)} cr`} />
        </div>
        <Bar value={data.program.creditsDone} max={data.program.totalCredits} />
      </Card>

      <For each={data.semesters}>
        {(s) => {
          // One summary per Semester, recomputed only when its data changes.
          const m = createMemo(() => semesterSummary(s, today()));
          return (
          <Card title={s.name} action={<button class="link" onClick={() => semesterForm(s)}>Edit</button>}>
            <div class="muted small">
              Starts {shortDate(s.start, today()) || "—"} · Tuition due {shortDate(s.due, today()) || "—"}
              <Show when={s.due && daysUntil(s.due, today()) >= 0}> ({daysUntil(s.due, today())} days)</Show>
            </div>

            <table class="ledger">
              <tbody>
                <tr><td>Tuition ({m().credits} cr{s.classes.length > 0 ? "" : ` × ${money(s.perCredit)}`})</td><td>{money(m().tuition)}</td></tr>
                <tr><td>Fees</td><td>{money(m().fees)}</td></tr>
                <tr><td>Books, laptop & supplies</td><td>{money(s.books)}</td></tr>
                <tr class="total"><td>Total cost</td><td>{money(m().total)}</td></tr>
                <tr><td>Aid (approved/received)</td><td class="success">−{money(m().aid)}</td></tr>
                <tr><td>Saved</td><td class="success">−{money(s.saved)}</td></tr>
                <tr class="total">
                  <td>Still need by the due date</td>
                  <td class={m().stillNeed > 0 ? "danger" : "success"}>{money(m().stillNeed)}</td>
                </tr>
                <Show when={s.funding.some((f) => f.kind === "reimbursement")}>
                  <tr><td>Reimbursements (approved/received), paid back later</td><td class="success">−{money(m().reimbursed)}</td></tr>
                </Show>
                <tr class="total">
                  <td>Net cost after aid & reimbursements</td>
                  <td>{money(m().netCost)}</td>
                </tr>
              </tbody>
            </table>
            <Show when={m().stillNeed > 0}>
              <p class="callout">
                <Show when={!m().dueSoon} fallback={<>You need <b>{money(m().stillNeed, false)}</b> by the due date, or set up the school's payment plan.</>}>
                  Save <b>{money(m().perMonth, false)}/month</b> to cover it by the due date.
                </Show>
                <Show when={m().pendingAid > 0}>
                  {" "}If pending aid ({money(m().pendingAid, false)}) comes through, that drops to{" "}
                  <b>{money(m().stillNeedIfPending, false)}</b>.
                </Show>
                <Show when={m().reimbursementsExpected > 0}>
                  {" "}Reimbursements ({money(m().reimbursementsExpected, false)}) come back after you pay, so they don't lower this.
                </Show>
              </p>
            </Show>

            <div class="subhead">
              <h4>
                Classes · {m().credits} cr{" "}
                <span class={m().fullTime ? "success" : "danger"}>
                  {m().fullTime ? "full time" : "part time"}
                </span>
              </h4>
              <button class="link" onClick={() => classForm(s)}>+ Add</button>
            </div>
            <ul class="list">
              <For each={s.classes} fallback={<li class="muted small">Add your classes to total credits and tuition per school.</li>}>
                {(c) => (
                  <li class={["list-row tap", { done: c.status === "dropped" }]} onClick={() => classForm(s, c)}>
                    <div class="grow">
                      <div>
                        <b>{c.code}</b> {c.title}
                      </div>
                      <div class="muted small">
                        {c.school} {c.section} · {c.when}
                      </div>
                    </div>
                    <span class={["pill", c.status]}>{c.status}</span>
                    <b class={{ muted: !counts(c) }}>{c.credits} cr</b>
                  </li>
                )}
              </For>
            </ul>

            <div class="subhead">
              <h4>Funding</h4>
              <button class="link" onClick={() => fundingForm(s)}>+ Add</button>
            </div>
            <ul class="list">
              <For each={s.funding}>
                {(f) => (
                  <li class="list-row tap" onClick={() => fundingForm(s, f)}>
                    <div class="grow">
                      <div>{f.name}</div>
                      <div class="muted small">{f.kind === "reimbursement" ? "reimbursement · paid back after" : "aid · pays before the due date"}</div>
                    </div>
                    <span class={["pill", f.status]}>{f.status}</span>
                    <b>{money(f.amount, false)}</b>
                  </li>
                )}
              </For>
            </ul>
          </Card>
          );
        }}
      </For>
      <button class="btn block" onClick={() => semesterForm()}>+ Add semester</button>

      <Card title="Checklist" action={<button class="link" onClick={() => taskForm()}>+ Add</button>}>
        <ul class="list">
          <For each={tasks()}>
            {(t) => (
              <li class={["list-row", { done: t.done }]}>
                <input
                  type="checkbox"
                  class="box"
                  checked={t.done}
                  onChange={(e) => {
                    const done = e.currentTarget.checked;
                    setData((d) => updateIn(d.tasks, t.id, (x) => (x.done = done)));
                  }}
                />
                <div class="grow tap" onClick={() => taskForm(t)}>
                  <div>
                    {t.title}
                    <Show when={t.from === "email"}>
                      {" "}
                      <span class="pill">From email</span>
                    </Show>
                  </div>
                  <Show when={t.due || t.note}>
                    <div class={["small", t.due && !t.done && daysUntil(t.due, today()) <= 7 ? "danger" : "muted"]}>
                      {t.due ? shortDate(t.due, today()) : ""}
                      {t.due && t.note ? " · " : ""}
                      {t.note}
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
