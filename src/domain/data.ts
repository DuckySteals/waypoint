// The shape of all Waypoint data, its Starter data, and how untrusted JSON becomes Data.
// The schemas are the source of truth for the types. Saved data, Backups and Restore links are all
// untrusted JSON, so everything that comes in goes through parseData: a missing or mistyped field falls
// back to its default and a broken list item is dropped, instead of one bad value losing everything.
// Importing this module has no side effects.
import * as v from "valibot";

// crypto.randomUUID only exists in secure contexts (https, localhost); the dev server over a LAN IP isn't one.
export const uid = (): string =>
  "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

const str = (d = "") => v.fallback(v.string(), d);
const num = (d = 0) => v.fallback(v.pipe(v.number(), v.finite()), d);
const bool = (d = false) => v.fallback(v.boolean(), d);
const id = () => v.fallback(v.pipe(v.string(), v.nonEmpty()), uid);
const pick = <const T extends readonly [string, ...string[]]>(options: T, d: T[number]) => v.fallback(v.picklist(options), d);
const strings = (d: () => string[]) => v.fallback(v.array(v.string()), d);

// Keeps the items that parse and drops the ones that don't.
function list<S extends v.GenericSchema>(item: S) {
  return v.fallback(
    v.pipe(
      v.array(v.unknown()),
      v.transform((xs) =>
        xs.flatMap((x) => {
          const r = v.safeParse(item, x);
          return r.success ? [r.output] : [];
        }),
      ),
    ),
    (): v.InferOutput<S>[] => [],
  );
}

export const THEMES = ["system", "light", "dark"] as const;
// An Entry is an Expense ("out"), Extra income ("in") or a Savings transfer ("save").
export const ENTRY_KINDS = ["out", "in", "save"] as const;
export const BUCKETS = ["housing", "transport", "savings", "debt", "other"] as const;
export const FREQS = ["weekly", "every 2 weeks", "twice a month", "monthly"] as const;
export const PAY_KINDS = ["job", "guard", "other"] as const;
export const SCRA_STATUSES = ["n/a", "send letter", "sent", "applied"] as const;
export const FUND_STATUSES = ["planned", "applied", "approved", "received"] as const;
// Aid pays the school before tuition is due; a reimbursement pays you back after you've paid.
export const FUND_KINDS = ["aid", "reimbursement"] as const;
// Only planned and registered classes count toward credits and tuition;
// waitlist and backup classes are tracked but not counted.
export const CLASS_STATUSES = ["planned", "registered", "waitlist", "backup", "dropped"] as const;
export const TRIP_STATUSES = ["planned", "on TDY", "voucher filed", "paid"] as const;
export const PAID_WITH = ["gtc", "personal"] as const;
// Where a Task came from: typed in the app, or made from a forwarded email (ADR 0007).
export const TASK_SOURCES = ["typed", "email"] as const;
export const SUBSCRIPTION_PERIODS = ["week", "2 weeks", "month", "year"] as const;
export const WISH_STATUSES = ["waiting", "bought", "skipped"] as const;

// Regular pay comes from the Plan tab's income sources; logged income is only extra money on top.
const EXTRA_INCOME = ["TDY reimbursement", "Annual Training", "Overtime / bonus", "Financial aid", "Gift", "Other income"];

const TxnSchema = v.object({ id: id(), date: str(), kind: pick(ENTRY_KINDS, "out"), amount: num(), category: str(), note: str() });
const CategorySchema = v.object({ id: id(), name: str(), limit: num(), bucket: pick(BUCKETS, "other") });
const DeductionSchema = v.object({ id: id(), name: str(), amount: num() }); // per paycheck
const IncomeSchema = v.object({
  id: id(),
  name: str(),
  kind: pick(PAY_KINDS, "other"),
  freq: pick(FREQS, "every 2 weeks"),
  hourly: bool(),
  rate: num(), // hourly wage
  hours: num(), // per week
  gross: num(), // per paycheck, when not hourly
  deductions: list(DeductionSchema),
});
const DebtSchema = v.object({
  id: id(),
  name: str(),
  type: str("Other"),
  balance: num(),
  apr: num(),
  minPayment: num(),
  opened: str(),
  scra: pick(SCRA_STATUSES, "n/a"),
  note: str(),
});
const BillSchema = v.object({ id: id(), name: str(), amount: num(), day: num(1) });
const GoalSchema = v.object({ id: id(), name: str(), target: num(), saved: num(), due: str() });

function guessFundKind(name: string): FundKind {
  return /reimburs|GI Bill|1606/i.test(name) ? "reimbursement" : "aid";
}
// Funding saved before kinds existed gets one guessed from its name.
const FundingSchema = v.pipe(
  v.object({
    id: id(),
    name: str(),
    amount: num(),
    status: pick(FUND_STATUSES, "planned"),
    kind: v.fallback(v.optional(v.picklist(FUND_KINDS)), undefined),
  }),
  v.transform((f) => ({ ...f, kind: f.kind ?? guessFundKind(f.name) })),
);
const ClassSchema = v.object({
  id: id(),
  code: str(),
  title: str(),
  credits: num(),
  school: str(),
  section: str(),
  when: str(),
  rate: num(),
  status: pick(CLASS_STATUSES, "planned"),
});
const SemesterSchema = v.object({
  id: id(),
  name: str(),
  start: str(),
  due: str(),
  credits: num(),
  perCredit: num(),
  feePerCredit: num(),
  flatFees: num(),
  books: num(),
  saved: num(),
  funding: list(FundingSchema),
  classes: list(ClassSchema),
});
const TaskSchema = v.object({ id: id(), title: str(), due: str(), done: bool(), note: str(), from: pick(TASK_SOURCES, "typed") });
const ExpenseSchema = v.object({
  id: id(),
  date: str(),
  category: str("Other"),
  amount: num(),
  paidWith: pick(PAID_WITH, "personal"),
  receipt: bool(),
  note: str(),
});
const TripSchema = v.object({
  id: id(),
  name: str(),
  location: str(),
  start: str(),
  end: str(),
  lodgingRate: num(),
  mieRate: num(),
  advance: num(),
  status: pick(TRIP_STATUSES, "planned"),
  expenses: list(ExpenseSchema),
});
// A Subscription: a charge for a service you can cancel, with its own period and next charge date.
const SubscriptionSchema = v.object({
  id: id(),
  name: str(),
  amount: num(),
  every: pick(SUBSCRIPTION_PERIODS, "month"),
  next: str(),
  note: str(),
});
// A Wish: something to buy that waits out the 48-hour rule. addedAt is an ISO timestamp.
const WishSchema = v.object({
  id: id(),
  name: str(),
  price: num(),
  addedAt: str(),
  link: str(),
  status: pick(WISH_STATUSES, "waiting"),
  decidedOn: str(),
});
const ProgramSchema = v.object({ name: str(), school: str(), totalCredits: num(60), creditsDone: num() });
const DataSchema = v.object({
  v: v.fallback(v.literal(1), 1),
  theme: pick(THEMES, "system"),
  categories: list(CategorySchema),
  incomeCategories: strings(() => [...EXTRA_INCOME]),
  txns: list(TxnSchema),
  incomes: list(IncomeSchema),
  debts: list(DebtSchema),
  serviceStart: str(),
  bills: list(BillSchema),
  goals: list(GoalSchema),
  program: v.fallback(ProgramSchema, () => ({ name: "Your program", school: "Your school", totalCredits: 60, creditsDone: 0 })),
  semesters: list(SemesterSchema),
  tasks: list(TaskSchema),
  trips: list(TripSchema),
  subscriptions: list(SubscriptionSchema),
  wishes: list(WishSchema),
  applied: strings(() => []),
});

export type Theme = (typeof THEMES)[number];
export type Bucket = (typeof BUCKETS)[number];
export type Freq = (typeof FREQS)[number];
export type ScraStatus = (typeof SCRA_STATUSES)[number];
export type FundKind = (typeof FUND_KINDS)[number];
export type ClassStatus = (typeof CLASS_STATUSES)[number];
export type TripStatus = (typeof TRIP_STATUSES)[number];
export type Txn = v.InferOutput<typeof TxnSchema>;
export type Category = v.InferOutput<typeof CategorySchema>;
export type Deduction = v.InferOutput<typeof DeductionSchema>;
export type Income = v.InferOutput<typeof IncomeSchema>;
export type Debt = v.InferOutput<typeof DebtSchema>;
export type Bill = v.InferOutput<typeof BillSchema>;
export type Goal = v.InferOutput<typeof GoalSchema>;
export type Funding = v.InferOutput<typeof FundingSchema>;
export type Class = v.InferOutput<typeof ClassSchema>;
export type Semester = v.InferOutput<typeof SemesterSchema>;
export type Task = v.InferOutput<typeof TaskSchema>;
export type Expense = v.InferOutput<typeof ExpenseSchema>;
export type Trip = v.InferOutput<typeof TripSchema>;
export type Subscription = v.InferOutput<typeof SubscriptionSchema>;
export type Wish = v.InferOutput<typeof WishSchema>;
export type Data = v.InferOutput<typeof DataSchema>;

// Starter data for a new install. Everything is editable in the app.
export function starterData(): Data {
  const cat = (name: string, bucket: Bucket = "other"): Category => ({ id: uid(), name, limit: 0, bucket });
  const task = (title: string, note = ""): Task => ({ id: uid(), title, due: "", done: false, note, from: "typed" });
  return {
    v: 1,
    theme: "system",
    incomes: [
      { id: uid(), name: "Job", kind: "job", freq: "every 2 weeks", hourly: true, rate: 0, hours: 30, gross: 0, deductions: [] },
      { id: uid(), name: "Guard drill pay", kind: "guard", freq: "monthly", hourly: false, rate: 0, hours: 0, gross: 0, deductions: [] },
    ],
    debts: [],
    serviceStart: "",
    categories: [
      cat("Housing", "housing"),
      cat("Food"),
      cat("Gas & transport", "transport"),
      cat("Phone & internet"),
      cat("Insurance"),
      cat("School"),
      cat("Uniforms & gear"),
      cat("Fun"),
      cat("Savings", "savings"),
      cat("Other"),
    ],
    incomeCategories: [...EXTRA_INCOME],
    txns: [],
    bills: [],
    goals: [{ id: uid(), name: "Emergency fund", target: 1000, saved: 0, due: "" }],
    program: { name: "Your program", school: "Your school", totalCredits: 60, creditsDone: 0 },
    semesters: [],
    tasks: [
      task("File the FAFSA", "Do it early; some aid is first come, first served."),
      task("Ask your unit education office about tuition benefits"),
      task("Register for classes"),
      task("Pay tuition or set up a payment plan"),
    ],
    trips: [],
    subscriptions: [],
    wishes: [],
    applied: [],
  };
}

// Turns any parsed JSON into Data. Top-level fields that are missing take the starter values.
// Returns null when it isn't an object at all.
export function parseData(raw: unknown): Data | null {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return null;
  return v.parse(DataSchema, { ...starterData(), ...raw });
}

// A backup or restore file must at least look like Waypoint data before it may replace everything.
// A Task that arrived from the PC (ADR 0007), or null when it isn't one.
export function parseTask(raw: unknown): Task | null {
  const r = v.safeParse(TaskSchema, raw);
  return r.success ? r.output : null;
}

export function parseBackup(json: string): Data | null {
  const raw: unknown = JSON.parse(json);
  return v.is(v.looseObject({ v: v.literal(1), txns: v.array(v.unknown()) }), raw) ? parseData(raw) : null;
}
