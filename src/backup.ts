// Bringing a Backup into the app, from a file (Settings) or a Restore link: check it's Waypoint data,
// ask, then replace everything.
import { parseBackup } from "./domain/data";
import { decryptBackup, type RestoreLink } from "./domain/restore-link";
import { replaceAll } from "./store";

export type BackupOutcome = "replaced" | "declined" | "invalid";

export function offerBackup(json: string, question: string): BackupOutcome {
  let d = null;
  try {
    d = parseBackup(json);
  } catch {
    // Not JSON at all.
  }
  if (!d) return "invalid";
  if (!confirm(question)) return "declined";
  replaceAll(d);
  return "replaced";
}

// Restore link: #restore=<id>.<key> loads /restore/<id>.bin and decrypts it with the key from the fragment.
// Rejects when the file is gone, the key is wrong or it isn't Waypoint data; declining is fine.
export async function loadRestoreLink(link: RestoreLink): Promise<void> {
  const res = await fetch(`/restore/${link.id}.bin`, { cache: "no-store" });
  if (!res.ok) throw new Error(`restore file: HTTP ${String(res.status)}`);
  const json = await decryptBackup(await res.text(), link.key);
  if (offerBackup(json, "Load your saved Waypoint data? This replaces what's in the app now.") === "invalid") throw new Error("not Waypoint data");
}
