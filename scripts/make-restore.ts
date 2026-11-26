// Usage: node scripts/make-restore.ts <backup.json> <outDir>
// Writes <outDir>/restore/<id>.bin and prints the #restore=<id>.<key> fragment. Never upload a Backup unencrypted (ADR 0003).
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { encryptBackup, restoreFragment } from "../src/domain/restore-link.ts";

const [src, out] = process.argv.slice(2);
if (src === undefined || out === undefined) {
  console.error("Usage: node scripts/make-restore.ts <backup.json> <outDir>");
  process.exit(1);
}
const { link, file } = await encryptBackup(readFileSync(src, "utf8"));
mkdirSync(`${out}/restore`, { recursive: true });
writeFileSync(`${out}/restore/${link.id}.bin`, file);
console.log(restoreFragment(link));
