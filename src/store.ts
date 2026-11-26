// The live store: loaded from saved data at start and saved again on every change.
// Domain math lives in src/domain/, saving and loading in src/persistence.ts.
import { createEffect, createRoot, createStore, deep, snapshot } from "solid-js";
import { starterData, type Data } from "./domain/data";
import { applyMigrations, loadData, memoryStorage, saveData, type DataStorage, type Migrations } from "./persistence";

// One-time data fixes for saved data. Add an entry when existing data needs correcting.
const MIGRATIONS: Migrations = {};

// Some browsers throw on merely touching localStorage when site data is blocked.
function browserStorage(): DataStorage {
  try {
    localStorage.getItem("probe");
    return localStorage;
  } catch {
    return memoryStorage();
  }
}

export const storage = browserStorage();

// Client-only app: one store for the whole page, owned by its own root.
export const [data, setData] = createRoot(() => {
  const [state, setState] = createStore<Data>(loadData(storage, MIGRATIONS));
  createEffect(
    () => snapshot(deep(state)),
    (d) => void saveData(storage, d),
  );
  return [state, setState] as const;
});

export function replaceAll(next: Data | null) {
  const d = applyMigrations(next ?? starterData(), MIGRATIONS);
  setData(() => d);
}

// Draft helpers for setData: change or remove a list item by id.
export function updateIn<T extends { id: string }>(items: T[], itemId: string, change: (item: T) => void) {
  const item = items.find((x) => x.id === itemId);
  if (item) change(item);
}

export function removeFrom(items: { id: string }[], itemId: string) {
  const i = items.findIndex((x) => x.id === itemId);
  if (i >= 0) items.splice(i, 1);
}
