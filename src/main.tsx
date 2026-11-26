import { createEffect, createSignal, flush, For, Match, Switch } from "solid-js";
import { render } from "@solidjs/web";
import { data } from "./store";
import { loadRestoreLink } from "./backup";
import { startBackgroundServices } from "./boot";
import { amelie } from "./amelie";
import { pcCopy } from "./pc-copy";
import { launch } from "./launch";
import { FormModal } from "./ui";
import Home from "./pages/Home";
import Budget, { txnForm } from "./pages/Budget";
import Plan from "./pages/Plan";
import School from "./pages/School";
import Tdy from "./pages/Tdy";
import Settings from "./pages/Settings";
import Amelie from "./pages/Amelie";
import "./theme.css";

const TABS = [
  { id: "home", label: "Home", icon: "M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" },
  { id: "budget", label: "Budget", icon: "M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2" },
  { id: "plan", label: "Plan", icon: "M9 4h6v3H9zM7 5H5v16h14V5h-2M8 12h8M8 16h5" },
  { id: "school", label: "School", icon: "M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6" },
  { id: "tdy", label: "TDY", icon: "M10 21l2-7-6-3 1-2 8 1 4-6c1-1 3 0 2 1l-3 7 3 6-2 1-4-4-3 6z" },
  { id: "amelie", label: "Amelie", icon: "M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3" },
  { id: "settings", label: "Settings", icon: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-1-3-2 .2-1.3-1.3.2-2-3-1-1 2h-1.8l-1-2-3 1 .2 2L6 7.2 4 7 3 10l2 1v2l-2 1 1 3 2-.2 1.2 1.3-.2 2 3 1 1-2h1.8l1 2 3-1-.2-2 1.3-1.3 2 .2 1-3-2-1z" },
];

// The Amelie tab only appears on a phone paired with the PC (ADR 0008).
const shown = (id: string) => id !== "amelie" || amelie.paired();

// Before the first render: read the address the app was opened with (tab, pairing or Restore link).
const startTab = launch({
  hash: location.hash,
  replaceHash: (h) => history.replaceState(null, "", h),
  confirm: (q) => confirm(q),
  alert: (m) => alert(m),
  isTab: (id) => TABS.some((t) => t.id === id && shown(t.id)),
  pcCopy,
  amelie,
  restore: loadRestoreLink,
});
flush(); // so a pairing made just now shows on the first render

function App() {
  const [tab, setTab] = createSignal(startTab);
  const go = (t: string) => {
    setTab(t);
    history.replaceState(null, "", "#" + t);
    window.scrollTo(0, 0);
  };

  createEffect(
    () => data.theme,
    (t) => {
      if (t === "system") document.documentElement.removeAttribute("data-theme");
      else document.documentElement.setAttribute("data-theme", t);
    },
  );

  return (
    <>
      <header class="top">
        <div class="brand">
          <svg viewBox="0 0 32 32" class="logo" aria-hidden="true">
            <path d="M16 2 4 7v8c0 7.5 5.1 13.4 12 15 6.9-1.6 12-7.5 12-15V7z" fill="none" stroke="currentColor" stroke-width="2" />
            <path d="M16 9l2.2 4.6 5 .7-3.6 3.5.9 5L16 20.4l-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="currentColor" />
          </svg>
          <span>Waypoint</span>
        </div>
        <button class="btn primary sm" onClick={() => txnForm(undefined, "out")}>+ Expense</button>
      </header>

      <main>
        <Switch>
          <Match when={tab() === "home"}><Home go={go} /></Match>
          <Match when={tab() === "budget"}><Budget /></Match>
          <Match when={tab() === "plan"}><Plan /></Match>
          <Match when={tab() === "school"}><School /></Match>
          <Match when={tab() === "tdy"}><Tdy /></Match>
          <Match when={tab() === "amelie" && amelie.paired()}><Amelie /></Match>
          <Match when={tab() === "settings"}><Settings /></Match>
        </Switch>
      </main>

      <nav class="tabs">
        <For each={TABS.filter((t) => shown(t.id))}>
          {(t) => (
            <button class={["tab", { on: tab() === t.id }]} onClick={() => go(t.id)}>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={t.icon} fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round" />
              </svg>
              <span>{t.label}</span>
            </button>
          )}
        </For>
      </nav>
      <FormModal />
    </>
  );
}

const root = document.getElementById("app");
if (!root) throw new Error("index.html is missing #app");
render(() => <App />, root);
pcCopy.start();

void startBackgroundServices({
  prod: import.meta.env.PROD,
  ...("serviceWorker" in navigator ? { serviceWorker: navigator.serviceWorker } : {}),
  ...("storage" in navigator ? { storage: navigator.storage } : {}),
  reload: () => {
    location.reload();
  },
  onVisible: (check) => {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") check();
    });
  },
  every: (ms, check) => {
    setInterval(check, ms);
  },
});
