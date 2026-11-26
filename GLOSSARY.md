# Waypoint

One person's money, school and Guard planning: what comes in, what goes out, what school will cost and what a TDY will pay back.

## Language

### Your data

**Starter data**:
What a new install begins with: generic Categories, Pay sources and Tasks with no personal figures.
_Avoid_: Seed, defaults

**Backup**:
A file holding all your data, exported from Settings and imported to replace everything on a device.
_Avoid_: Export file, snapshot, dump

**Restore link**:
A one-time link that loads an encrypted copy of your data onto a device; the key travels only in the link.
_Avoid_: Snapshot link, sync

**PC copy**:
An encrypted copy of the phone's data, sent to your PC after each change. Read-only: the phone's data stays the real one and nothing comes back from the PC.
_Avoid_: Sync, cloud backup, mirror

**Amelie**:
The assistant on the user's PC that answers questions about their Claude sessions and Paperclip agents; the Amelie tab asks questions by voice or typing. Shown only once paired. Never sees Waypoint data.
_Avoid_: Assistant, bot, AI

**Saved pairing**:
A key this device got once from a pairing link (PC copy or Amelie) and keeps until you disconnect. Each has its own; disconnecting one leaves the other.
_Avoid_: Login, session, sync

**Email Task**:
A Task made automatically from a forwarded school or Guard email, shown with *From email*. It's an ordinary Task once it's on the phone.
_Avoid_: Email import, email sync

### Money in

**Pay source**:
A regular, planned source of pay (civilian job, Guard drill pay) with its own pay frequency and per-check deductions.
_Avoid_: Income, income source, job

**Take-home**:
Pay after taxes and deductions, per check or per month.
_Avoid_: Net, net pay

**Extra income**:
One-off money logged for a specific day, on top of what the Pay sources produce (a TDY reimbursement, Annual Training pay, a refund, a gift).
_Avoid_: Income, deposit

### Money out

**Entry**:
Anything logged for a specific day: an Expense, Extra income or a Savings transfer.
_Avoid_: Transaction, txn

**Expense**:
Money that actually left, logged against a Category. Only Expenses count toward a month's spending.
_Avoid_: Purchase, charge, spending

**Savings transfer**:
Money moved from checking into savings. It reduces what's left to spend in a month but isn't spending.
_Avoid_: Savings expense, deposit

**Spent**:
The total of a month's Expenses. Savings transfers aren't Spent.
_Avoid_: Out, outflow

**Left**:
A month's Take-home and Extra income minus what was Spent and moved to savings: what's still free to spend.
_Avoid_: Net, remaining, balance

**Savings goal**:
An earmark on money already in savings, with a target amount and an optional date. Goals divide up the savings balance; they never hold money of their own.
_Avoid_: Goal, fund, pot

**Bill**:
An expected recurring charge on a set day of the month. A reminder that money will leave, not proof it did; when it's paid, that payment is an Expense.
_Avoid_: Payment, autopay

**Subscription**:
A charge for a service you can cancel (a gym, an app, streaming), billed every week, 2 weeks, month or year. It's judged by its yearly cost. Rent and insurance are Bills, not Subscriptions.
_Avoid_: Membership, recurring charge

**Wish**:
Something you want to buy, put on the Wishlist instead of bought on the spot. At $50 or more it waits 48 hours; then it's bought (and becomes an Expense) or skipped.
_Avoid_: Cart item, want

**Category**:
A budget line (Food, Fun, Housing…) with a monthly limit that Expenses are logged against.
_Avoid_: Budget, envelope

**Bucket**:
One of the counselor's five spending groups (housing, transport, other, savings, debt), each with a recommended maximum share of Take-home. A Category may belong to one Bucket.
_Avoid_: Ratio group, ratio

### School

**Semester**:
One term at school, with its Classes, a Tuition due date and its Funding.
_Avoid_: Term

**Course**:
A catalog subject, like ENGL 1101.
_Avoid_: Class, subject

**Class**:
One section of a Course that you plan to take in a Semester, with a status. Only planned and registered Classes count toward credits and cost; waitlist, backup and dropped Classes cost nothing.
_Avoid_: Section, course

**Funding**:
Any money toward a Semester's cost: either Aid or a Reimbursement.

**Aid**:
Funding that pays the school before the Tuition due date (grants, scholarships, FTA).
_Avoid_: Funding, benefits

**Reimbursement**:
Funding that pays you back after you've paid, like a state tuition reimbursement after the term or the GI Bill during it. It lowers the Net cost but not Still need.
_Avoid_: Aid, refund

**Still need**:
Cash you must find by the Tuition due date after Aid and money already set aside.
_Avoid_: Gap, out of pocket

**Net cost**:
What a Semester costs you once every Reimbursement has come back.
_Avoid_: Real cost, total

### Planning

**Deadline**:
Any dated item on the Coming up list: a Task, a Tuition due date, a class start, a Bill or a TDY.
_Avoid_: Reminder, event

**Task**:
A checklist item you tick off, optionally with a due date.
_Avoid_: Todo, reminder

### Debt

**Qualifying orders**:
A period of federal active duty (Title 10, or Title 32 over 30 days for a national emergency) that triggers SCRA protection. Drill weekends and Annual Training on their own don't count.
_Avoid_: Service start, active service

**SCRA cap**:
The 6% interest limit on a debt taken on before Qualifying orders, lasting for the length of those orders.
_Avoid_: SCRA rate

### TDY

**TDY**:
One set of temporary-duty travel orders, with its dates, locality rates and the Expenses paid during it.
_Avoid_: Trip, travel

**Entitlement**:
What the government owes for a TDY under the JTR: M&IE plus lodging up to the locality cap plus other reimbursable Expenses.
_Avoid_: Reimbursement, payout

**Advance**:
Money paid out before or during a TDY, subtracted from the Entitlement at settlement.

**Split disbursement**:
The part of a TDY settlement paid straight to the GTC; the rest goes to the bank.
_Avoid_: GTC payment
