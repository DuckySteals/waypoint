import { createRoot, createSignal, For, Show, snapshot } from "solid-js";
import { offerBackup } from "../backup";
import { THEMES } from "../domain/data";
import { today } from "../domain/dates";
import { removeUnreadableCopy, unreadableCopies, type UnreadableCopy } from "../persistence";
import { pcCopy } from "../pc-copy";
import { amelie } from "../amelie";
import { data, replaceAll, setData, storage } from "../store";
import { Card } from "../ui";

function download(text: string, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

const exportData = () => download(JSON.stringify(snapshot(data), null, 2), `waypoint-backup-${today()}.json`);

// The exact text that couldn't be read, so nothing is lost even if it's badly damaged.
const downloadCopy = (c: UnreadableCopy) => download(c.text, `waypoint-recovered-${c.keptAt.toLocaleDateString("en-CA")}.json`);

const keptOn = (c: UnreadableCopy) =>
  c.keptAt.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" });

async function importData(file: File) {
  if (offerBackup(await file.text(), "Replace everything in the app with this backup?") === "invalid") alert("That file isn't a Waypoint backup.");
}

// Chrome/Edge/Brave fire this when the app can be installed; keep it for the Install button.
// It isn't in TypeScript's DOM types yet.
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
}
declare global {
  interface WindowEventMap {
    beforeinstallprompt: BeforeInstallPromptEvent;
  }
}

const [installEvt, setInstallEvt] = createRoot(() => createSignal<BeforeInstallPromptEvent | null>(null));
addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  setInstallEvt(e);
});
addEventListener("appinstalled", () => setInstallEvt(null));
const installed = () => matchMedia("(display-mode: standalone)").matches;

async function install(e: BeforeInstallPromptEvent) {
  await e.prompt();
  setInstallEvt(null);
}

const sentLabel = (iso: string) => new Date(iso).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

const titleCase = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

export default function Settings() {
  // Storage isn't reactive: re-read the list after removing a copy.
  const [copies, setCopies] = createSignal(unreadableCopies(storage));
  const remove = (c: UnreadableCopy) => {
    if (!confirm("Remove this recovered copy? Download it first if you might need it.")) return;
    removeUnreadableCopy(storage, c.key);
    setCopies(unreadableCopies(storage));
  };

  return (
    <div class="page">
      <Show when={copies().length > 0}>
        <Card title="Recovered data found">
          <p class="callout danger">
            Waypoint couldn't read the data saved on this device, so it started fresh and kept the old copy here. Download it
            and keep it: it may be your only copy. If it's a Backup, <b>Import backup</b> below puts it back.
          </p>
          <ul class="list">
            <For each={copies()}>
              {(c) => (
                <li class="list-row">
                  <div class="grow">
                    <div>Kept {keptOn(c)}</div>
                    <div class="muted small">{Math.max(1, Math.round(c.text.length / 1024))} KB</div>
                  </div>
                  <button class="btn sm primary" onClick={() => downloadCopy(c)}>Download</button>
                  <button class="btn sm ghost" onClick={() => remove(c)}>Remove</button>
                </li>
              )}
            </For>
          </ul>
        </Card>
      </Show>
      <Show when={!installed()}>
        <Card title="Install app">
          <Show
            when={installEvt()}
            fallback={<p class="muted small">Open your browser menu and pick <b>Install app</b> or <b>Add to Home screen</b>. It updates itself.</p>}
          >
            {(e) => (
              <>
                <p class="muted small">Puts Waypoint on your home screen. It works offline and updates itself.</p>
                <button class="btn primary block" onClick={() => void install(e())}>Download Waypoint</button>
              </>
            )}
          </Show>
        </Card>
      </Show>
      <Card title="Appearance">
        <div class="btn-row">
          <For each={THEMES}>
            {(t) => (
              <button class={["chip", { on: data.theme === t }]} onClick={() => setData((d) => void (d.theme = t))}>
                {titleCase(t)}
              </button>
            )}
          </For>
        </div>
      </Card>

      <Card title="Your data">
        <p class="muted small">
          Everything lives on this device (no account). Export a backup now and then, and use it to move to another phone
          or computer.
        </p>
        <div class="btn-row">
          <button class="btn primary" onClick={exportData}>Export backup</button>
          <label class="btn">
            Import backup
            <input
              type="file"
              hidden
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void importData(f);
                e.currentTarget.value = "";
              }}
            />
          </label>
        </div>
      </Card>

      <Card title="PC copy">
        <Show
          when={pcCopy.status().paired}
          fallback={
            <p class="muted small">
              Off. To keep an encrypted copy on your PC, run <code>npm run pc-copy:pair</code> there and scan the code with this phone.
            </p>
          }
        >
          <p class="muted small">
            After each change, an encrypted copy goes to your PC. Only your PC can open it; this phone keeps the real copy.
          </p>
          <p class={["small", pcCopy.status().error ? "danger" : "muted"]}>
            {pcCopy.status().sending
              ? "Sending…"
              : pcCopy.status().error
                ? `Not sent. ${pcCopy.status().error}`
                : pcCopy.status().sentAt
                  ? `Last sent ${sentLabel(pcCopy.status().sentAt)}`
                  : "Not sent yet"}
          </p>
          <div class="btn-row">
            <button class="btn" onClick={() => void pcCopy.sendNow()}>Send now</button>
            <button class="btn ghost" onClick={() => confirm("Stop sending copies to your PC?") && pcCopy.unpair()}>Stop</button>
          </div>
        </Show>
      </Card>

      <Card title="Amelie">
        <Show
          when={amelie.paired()}
          fallback={
            <p class="muted small">
              Off. To ask Amelie about your Claude sessions and agents from here, run <code>code-watch-pair</code> on your PC and
              scan the code with this phone.
            </p>
          }
        >
          <p class="muted small">Connected to Amelie and Code Watch on your PC. None of your Waypoint data is sent.</p>
          <button class="btn ghost" onClick={() => confirm("Disconnect Amelie? The Amelie tab goes away until you pair again.") && amelie.forget()}>
            Disconnect
          </button>
        </Show>
      </Card>

      <Card title="Reset">
        <p class="muted small">Wipes all entries and goes back to the starter setup.</p>
        <button class="btn danger" onClick={() => confirm("Erase everything? Export a backup first if you want one.") && replaceAll(null)}>
          Erase all data
        </button>
      </Card>
    </div>
  );
}
