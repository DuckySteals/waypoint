// Where the PC keeps its PC copy pairing (ADR 0006), shared by the pc-copy and email-tasks scripts.
// Mode 600, outside every repo.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { type Pairing, parsePairing } from "../src/domain/pc-copy.ts";

export const PAIRING_DIR = join(homedir(), ".config", "waypoint-pc-copy");
export const PAIRING_FILE = join(PAIRING_DIR, "pairing.json");

/** The saved pairing, or null when there's none or it's damaged. */
export function readPairing(): Pairing | null {
  try {
    return parsePairing(readFileSync(PAIRING_FILE, "utf8"));
  } catch {
    return null;
  }
}
