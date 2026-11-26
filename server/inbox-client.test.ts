// The inbox client against the real inbox server (server/inbox.ts), in-process with a temp folder.
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { inboxHandler, tokenHash } from "./inbox.ts";
import { parseTask, type Task } from "../src/domain/data.ts";
import { emailTask } from "../src/domain/email-task.ts";
import { inbox, NOT_PAIRED, UNREACHABLE } from "../src/domain/inbox.ts";
import { newKey } from "../src/domain/restore-link.ts";

const pairing = { token: newKey(), key: newKey() };
const task: Task = { id: "email-abc", title: "Pay tuition", due: "2026-12-17", done: false, note: "", from: "email" };

let server: Server | undefined;
let dir = "";

async function start(): Promise<string> {
  dir = mkdtempSync(join(tmpdir(), "inbox-client-"));
  const handler = inboxHandler({ dir, origin: "https://waypoint.example", tokenHashes: () => [tokenHash(pairing.token)] });
  const s = createServer((req, res) => void handler(req, res));
  server = s;
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  const { port } = s.address() as AddressInfo; // eslint-disable-line @typescript-eslint/no-unsafe-type-assertion -- listen() on a TCP port gives an AddressInfo
  return `http://127.0.0.1:${String(port)}/waypoint`;
}

afterEach(() => {
  server?.close();
  rmSync(dir, { recursive: true, force: true });
});

describe("inbox client", () => {
  it("phone → PC: the PC gets back exactly what the phone sent", async () => {
    const box = inbox(pairing, { base: await start() });
    expect(await box.latestCopy()).toBeNull();
    await box.sendCopy('{"v":1,"txns":[]}');
    const copy = await box.latestCopy();
    expect(copy?.json).toBe('{"v":1,"txns":[]}');
    expect(copy?.savedAt.getTime()).toBeGreaterThan(0);
  });

  it("PC → phone: a Task waits until the phone removes it", async () => {
    const box = inbox(pairing, { base: await start() });
    await box.sendTask(task);
    expect(await box.waitingTasks()).toEqual([{ id: task.id, task }]);
    await box.removeTask(task.id);
    expect(await box.waitingTasks()).toEqual([]);
  });

  it("reports a waiting item it can't open as null instead of dropping it", async () => {
    const base = await start();
    const other = inbox({ token: pairing.token, key: newKey() }, { base });
    await other.sendTask(task);
    expect(await inbox(pairing, { base }).waitingTasks()).toEqual([{ id: task.id, task: null }]);
  });

  it("won't send something the phone couldn't read as a Task", async () => {
    const box = inbox(pairing, { base: await start() });
    const bad = { ...task, id: "" };
    await expect(box.sendTask(bad)).rejects.toThrow("isn't a Task");
    expect(await box.waitingTasks()).toEqual([]);
  });

  it("says so when the token is refused or the inbox can't be reached", async () => {
    const base = await start();
    await expect(inbox({ token: newKey(), key: pairing.key }, { base }).latestCopy()).rejects.toThrow(NOT_PAIRED);
    await expect(inbox(pairing, { base: "http://127.0.0.1:1/waypoint" }).latestCopy()).rejects.toThrow(UNREACHABLE);
  });

  it("an Email Task is always a Task the phone accepts", async () => {
    const t = emailTask({ from: "registrar@school.example", fromName: "Registrar", subject: "Tuition due Dec 17", text: "Pay by December 17, 2026.", receivedOn: "2026-11-20" }, "email-1", "2026-11-20");
    expect(parseTask(t)).toEqual(t);
    const box = inbox(pairing, { base: await start() });
    await box.sendTask(t);
    expect((await box.waitingTasks())[0]?.task).toEqual(t);
  });

  it("encrypts: the server never holds the Task in the clear", async () => {
    const box = inbox(pairing, { base: await start() });
    await box.sendTask(task);
    const files = readdirSync(join(dir, "to-phone"));
    expect(files).toHaveLength(1);
    expect(readFileSync(join(dir, "to-phone", files[0] ?? ""), "utf8")).not.toContain("tuition");
  });
});
