// Saved data: reading it back (with repair), writing it, one-time migrations, and the unreadable copies
// that are kept instead of thrown away (ADR 0001). Storage is passed in: localStorage in the app,
// a Map in tests, or memory when the browser blocks storage.
import { parseData, starterData, type Data } from "./domain/data";

export type DataStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

// Named one-time fixes for saved data, applied in order and recorded in data.applied so each runs once.
// Shape changes (new fields, defaults) belong in the schemas in domain/data.ts instead.
export type Migrations = Record<string, (d: Data) => void>;

export const DATA_KEY = "waypoint-data";
const UNREADABLE_PREFIX = `${DATA_KEY}-unreadable-`;

export interface UnreadableCopy {
  key: string;
  keptAt: Date;
  text: string;
}

export function applyMigrations(d: Data, migrations: Migrations): Data {
  for (const [name, fix] of Object.entries(migrations)) {
    if (d.applied.includes(name)) continue;
    fix(d);
    d.applied.push(name);
  }
  return d;
}

function read(storage: DataStorage, key: string): string | null {
  try {
    return storage.getItem(key);
  } catch {
    return null;
  }
}

function write(storage: DataStorage, key: string, value: string): boolean {
  try {
    storage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

function parseSaved(raw: string): Data | null {
  try {
    return parseData(JSON.parse(raw));
  } catch {
    return null;
  }
}

// The saved data, repaired, with migrations applied. Starter data when nothing is saved. When the saved
// text can't be read at all, it's kept under its own key before starting over: it may be the only copy.
export function loadData(storage: DataStorage, migrations: Migrations, now = new Date()): Data {
  const raw = read(storage, DATA_KEY);
  if (raw === null) return applyMigrations(starterData(), migrations);
  const saved = parseSaved(raw);
  if (saved) return applyMigrations(saved, migrations);
  write(storage, `${UNREADABLE_PREFIX}${String(now.getTime())}`, raw);
  return applyMigrations(starterData(), migrations);
}

// False when storage is full or blocked; the in-memory data keeps working until the tab closes.
export function saveData(storage: DataStorage, d: Data): boolean {
  return write(storage, DATA_KEY, JSON.stringify(d));
}

export function unreadableCopies(storage: DataStorage): UnreadableCopy[] {
  const copies: UnreadableCopy[] = [];
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (key?.startsWith(UNREADABLE_PREFIX) !== true) continue;
    const text = read(storage, key);
    if (text !== null) copies.push({ key, keptAt: new Date(Number(key.slice(UNREADABLE_PREFIX.length))), text });
  }
  return copies.sort((a, b) => a.keptAt.getTime() - b.keptAt.getTime());
}

export function removeUnreadableCopy(storage: DataStorage, key: string) {
  if (!key.startsWith(UNREADABLE_PREFIX)) return;
  try {
    storage.removeItem(key);
  } catch {
    // Blocked storage: nothing was kept there anyway.
  }
}

// In-memory storage with the same interface, for tests and for browsers that block localStorage.
export function memoryStorage(initial: Record<string, string> = {}): DataStorage {
  const items = new Map(Object.entries(initial));
  return {
    get length() {
      return items.size;
    },
    key: (i) => [...items.keys()][i] ?? null,
    getItem: (k) => items.get(k) ?? null,
    setItem: (k, v) => void items.set(k, v),
    removeItem: (k) => void items.delete(k),
  };
}
