import { createMemo, For, Show } from "solid-js";
import { daysUntil, monthOf, shortDate, today } from "../domain/dates";
import { upcomingDeadlines } from "../domain/deadlines";
import { money } from "../domain/money";
import { monthSummary } from "../domain/month";
import { currentSemester, semesterSummary } from "../domain/semester";
import { data } from "../store";
import { openTdyTotals } from "../domain/tdy";
import { Bar, Card, Stat } from "../ui";

export default function Home(props: { go: (tab: string) => void }) {
  const hero = createMemo(() => {
    const s = currentSemester(data.semesters, today());
    return s ? { s, m: semesterSummary(s, today()) } : undefined;
  });

  const month = createMemo(() => monthSummary(data.incomes, data.txns, data.categories, monthOf(today())));
  // Budget use counts Savings transfers too: the Savings Category has a budget of its own.
  const used = () => month().spent + month().saved;

  const tdy = createMemo(() => openTdyTotals(data.trips));

  const deadlines = createMemo(() => upcomingDeadlines(data, today()));

  return (
    <div class="page">
      <Show when={hero()}>
        {(h) => (
          <section class="hero">
            <div class="hero-top">
              <span class="eyebrow">{data.program.school}</span>
              <span class="eyebrow">{data.program.name}</span>
            </div>
            <div class="hero-count">
              <span class="big">{Math.max(0, daysUntil(h().s.start, today()))}</span>
              <span class="hero-label">days until {h().s.name} classes start · {shortDate(h().s.start, today())}</span>
            </div>
            <div class="hero-row">
              <Stat label="Tuition due" value={shortDate(h().s.due, today())} sub={`${Math.max(0, h().m.days)} days`} tone={h().m.urgent ? "danger" : "gold"} />
              <Stat label="Net cost" value={money(h().m.netCost, false)} sub="after aid & reimbursements" />
              <Stat
                label="Still need"
                value={money(h().m.stillNeed, false)}
                tone={h().m.stillNeed > 0 ? "danger" : "success"}
                sub={h().m.stillNeed === 0 ? "covered" : h().m.dueSoon ? `due in ${Math.max(0, h().m.days)} days` : `${money(h().m.perMonth, false)}/mo to make it`}
              />
            </div>
            <Bar value={h().m.covered} max={h().m.total} tone={h().m.stillNeed > 0 ? "gold" : "success"} />
            <button class="link" onClick={() => props.go("school")}>Open school plan →</button>
          </section>
        )}
      </Show>

      <div class="grid2">
        <Card title="This month">
          <div class="row-stats">
            <Stat label="In" value={money(month().income, false)} tone="success" />
            <Stat label="Spent" value={money(month().spent, false)} tone="danger" />
            <Stat label="Left" value={money(month().left, false)} tone={month().left >= 0 ? "gold" : "danger"} />
          </div>
          <Show when={month().budgeted > 0}>
            <p class="muted small">
              {money(used(), false)} of {money(month().budgeted, false)} budgeted
            </p>
            <Bar value={used()} max={month().budgeted} tone={used() > month().budgeted ? "danger" : "gold"} />
          </Show>
          <button class="link" onClick={() => props.go("budget")}>Budget →</button>
        </Card>

        <Card title="TDY money">
          <div class="row-stats">
            <Stat label="Open trips" value={String(tdy().count)} />
            <Stat label="To your bank" value={money(tdy().toBank, false)} tone="gold" />
            <Stat label="On GTC" value={money(tdy().gtc, false)} tone={tdy().gtc > 0 ? "danger" : "muted"} />
          </div>
          <button class="link" onClick={() => props.go("tdy")}>TDY tracker →</button>
        </Card>
      </div>

      <Card title="Coming up">
        <Show when={deadlines().length} fallback={<p class="muted">Nothing scheduled.</p>}>
          <ul class="list">
            <For each={deadlines()}>
              {(d) => (
                <li class="list-row">
                  <div class={["date-chip", { soon: daysUntil(d.date, today()) <= 7 }]}>
                    <b>{new Date(d.date + "T00:00").getDate()}</b>
                    <span>{new Date(d.date + "T00:00").toLocaleDateString("en-US", { month: "short" })}</span>
                  </div>
                  <div class="grow">
                    <div>{d.title}</div>
                    <div class="muted small">
                      {d.tag} · {daysUntil(d.date, today()) === 0 ? "today" : `in ${daysUntil(d.date, today())} days`}
                    </div>
                  </div>
                </li>
              )}
            </For>
          </ul>
        </Show>
      </Card>
    </div>
  );
}
