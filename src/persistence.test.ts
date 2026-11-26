import { describe, expect, it } from "vitest";
import { parseBackup, starterData, type Data } from "./domain/data";
import { DATA_KEY, loadData, memoryStorage, removeUnreadableCopy, saveData, unreadableCopies, type Migrations } from "./persistence";

const saved = (d: unknown) => memoryStorage({ [DATA_KEY]: JSON.stringify(d) });
const KEPT_AT = new Date("2026-11-20T12:00:00Z");

describe("loadData", () => {
  it("starts from Starter data when nothing is saved", () => {
    const d = loadData(memoryStorage(), {});
    expect(d.categories.map((c) => c.name)).toEqual(starterData().categories.map((c) => c.name));
  });

  it("keeps unreadable saved text under its own key instead of discarding it", () => {
    const storage = memoryStorage({ [DATA_KEY]: "{not json" });
    const d = loadData(storage, {}, KEPT_AT);
    expect(d.txns).toEqual([]);
    expect(unreadableCopies(storage)).toEqual([{ key: `${DATA_KEY}-unreadable-${String(KEPT_AT.getTime())}`, keptAt: KEPT_AT, text: "{not json" }]);
  });

  it("treats JSON that isn't an object as unreadable too", () => {
    const storage = saved([1, 2, 3]);
    loadData(storage, {}, KEPT_AT);
    expect(unreadableCopies(storage).map((c) => c.text)).toEqual(["[1,2,3]"]);
  });

  it("drops a broken list item and keeps its neighbours", () => {
    const d = loadData(saved({ v: 1, txns: [{ id: "a", amount: 10 }, "garbage", null, { id: "b", amount: 20 }] }), {});
    expect(d.txns.map((t) => [t.id, t.amount])).toEqual([["a", 10], ["b", 20]]);
  });

  it("gives missing or mistyped fields their defaults", () => {
    const d = loadData(saved({ v: 1, txns: [{ id: "a", amount: "lots", kind: "sideways" }] }), {});
    expect(d.txns[0]).toEqual({ id: "a", date: "", kind: "out", amount: 0, category: "", note: "" });
  });

  it("fills missing top-level lists from Starter data", () => {
    const d = loadData(saved({ v: 1, txns: [] }), {});
    expect(d.tasks.map((t) => t.title)).toEqual(starterData().tasks.map((t) => t.title));
  });

  it("guesses the kind of Funding saved before kinds existed", () => {
    const funding = ["State Tuition Reimbursement", "GI Bill ch. 1606", "Employer reimbursement", "Pell Grant", "Scholarship"].map(
      (name, i) => ({ id: String(i), name, amount: 100, status: "planned" }),
    );
    const d = loadData(saved({ v: 1, semesters: [{ id: "s", name: "Spring", funding }] }), {});
    expect(d.semesters[0]?.funding.map((f) => f.kind)).toEqual(["reimbursement", "reimbursement", "reimbursement", "aid", "aid"]);
  });

  it("runs each migration once and records it", () => {
    let runs = 0;
    const migrations: Migrations = {
      "rename-food": (d) => {
        runs++;
        for (const c of d.categories) if (c.name === "Food") c.name = "Groceries";
      },
    };
    const storage = memoryStorage();
    const first = loadData(storage, migrations);
    expect(first.applied).toEqual(["rename-food"]);
    expect(first.categories.some((c) => c.name === "Groceries")).toBe(true);
    saveData(storage, first);
    const second = loadData(storage, migrations);
    expect(runs).toBe(1);
    expect(second.applied).toEqual(["rename-food"]);
  });
});

describe("saveData", () => {
  it("round-trips through loadData", () => {
    const storage = memoryStorage();
    const d: Data = { ...starterData(), txns: [{ id: "t", date: "2026-11-02", kind: "out", amount: 12.5, category: "Food", note: "lunch" }] };
    expect(saveData(storage, d)).toBe(true);
    expect(loadData(storage, {})).toEqual(d);
  });

  it("reports failure when storage refuses the write", () => {
    const full = { ...memoryStorage(), setItem: () => { throw new Error("QuotaExceededError"); } };
    expect(saveData(full, starterData())).toBe(false);
  });
});

describe("unreadable copies", () => {
  it("can be removed once handled, and nothing else can be removed this way", () => {
    const storage = memoryStorage({ [`${DATA_KEY}-unreadable-1`]: "x", [DATA_KEY]: "{}" });
    removeUnreadableCopy(storage, DATA_KEY);
    removeUnreadableCopy(storage, `${DATA_KEY}-unreadable-1`);
    expect(storage.getItem(DATA_KEY)).toBe("{}");
    expect(unreadableCopies(storage)).toEqual([]);
  });
});

describe("parseBackup", () => {
  it("accepts a Backup and rejects other JSON", () => {
    expect(parseBackup(JSON.stringify(starterData()))).not.toBeNull();
    expect(parseBackup(JSON.stringify({ hello: "world" }))).toBeNull();
    expect(parseBackup("[1,2]")).toBeNull();
    expect(() => parseBackup("not json")).toThrow();
  });
});
