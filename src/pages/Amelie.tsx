// Amelie tab (ADR 0008): ask Amelie about the Claude sessions and Paperclip agents on the PC, by voice or
// typing, and see Code Watch's summary of them. Shown only on a phone paired with `code-watch-pair`.
import { createRoot, createSignal, For, onSettled, Show } from "solid-js";
import type { Agent, Commit, Session } from "../domain/amelie";
import { askAmelie, canListen, codeWatch, listen, speak, speaking, stopAmelie, stopListening, stopSpeaking } from "../amelie";
import { Card } from "../ui";

interface Message {
  from: "you" | "amelie";
  text: string;
  error?: boolean;
}

// Kept outside the tab so the conversation survives switching tabs.
const chat = createRoot(() => {
  const [messages, setMessages] = createSignal<Message[]>([]);
  const [busy, setBusy] = createSignal(false);
  const [voice, setVoice] = createSignal(true);
  return { messages, setMessages, busy, setBusy, voice, setVoice };
});
let fresh = true; // the next question starts a new Amelie conversation

async function ask(text: string) {
  const q = text.trim();
  if (!q || chat.busy()) return;
  chat.setMessages((m) => [...m, { from: "you", text: q }]);
  chat.setBusy(true);
  const r = await askAmelie(q, fresh);
  fresh = false;
  chat.setBusy(false);
  if ("answer" in r) {
    chat.setMessages((m) => [...m, { from: "amelie", text: r.answer }]);
    if (chat.voice()) speak(r.answer);
  } else chat.setMessages((m) => [...m, { from: "amelie", text: r.error, error: true }]);
}

function newChat() {
  stopSpeaking();
  fresh = true;
  chat.setMessages([]);
}

const ago = (ms: number) => {
  const min = Math.round((Date.now() - ms) / 60000);
  return min < 1 ? "just now" : min < 60 ? `${String(min)} min ago` : `${String(Math.round(min / 60))} h ago`;
};
const lastSaid = (log: { kind: string; text: string }[]) =>
  ([...log].reverse().find((l) => l.kind === "say")?.text ?? log.at(-1)?.text ?? "").replace(/[*`#]/g, "");

// The latest lines of a session's or agent's log, newest last. Comes from Code Watch, so it costs no tokens.
function LogLines(props: { log: { kind: string; text: string }[] }) {
  return (
    <Show when={props.log.length > 0} fallback={<p class="muted small">No recent activity.</p>}>
      <ol class="amelie-lines">
        <For each={props.log}>
          {(l) => (
            <li class={l.kind}>
              <span class="muted">{l.kind === "say" ? "said" : l.kind === "user" ? "you" : l.kind}</span> {l.text.replace(/[*`#]/g, "").slice(0, l.kind === "tool" ? 160 : 600)}
            </li>
          )}
        </For>
      </ol>
    </Show>
  );
}

interface Watch {
  sessions: Session[];
  agents: Agent[];
  commits: Commit[];
}

export default function Amelie() {
  const [draft, setDraft] = createSignal("");
  const [listening, setListening] = createSignal(false);
  const [micError, setMicError] = createSignal("");
  const [watch, setWatch] = createSignal<Watch | null>(null);
  const [watchError, setWatchError] = createSignal("");
  const [loading, setLoading] = createSignal(false);
  const [open, setOpen] = createSignal(""); // the session or agent whose log is showing
  const toggle = (key: string) => setOpen((o) => (o === key ? "" : key));

  const load = async () => {
    setLoading(true);
    try {
      setWatch(await codeWatch());
      setWatchError("");
    } catch (e) {
      setWatchError(e instanceof Error ? e.message : String(e));
    }
    setLoading(false);
  };
  onSettled(() => void load());

  const send = () => {
    const text = draft();
    setDraft("");
    void ask(text);
  };

  const talk = async () => {
    if (listening()) {
      stopListening(); // ends early and sends what was heard
      return;
    }
    stopSpeaking();
    setMicError("");
    setListening(true);
    try {
      const said = await listen(setDraft);
      setDraft("");
      if (said) await ask(said);
    } catch (e) {
      setMicError(e instanceof Error ? e.message : String(e));
    }
    setListening(false);
  };

  return (
    <div class="page">
      <Card
        title="Ask Amelie"
        action={<button class="btn sm ghost" onClick={newChat}>New chat</button>}
      >
        <div class="amelie-log">
          <Show when={chat.messages().length === 0}>
            <p class="muted small">Ask about your Claude sessions or the Paperclip agents, like "update on the Orate agents".</p>
          </Show>
          <For each={chat.messages()}>
            {(m) => <div class={["amelie-msg", m.from, { danger: m.error === true }]}>{m.text}</div>}
          </For>
          <Show when={chat.busy()}>
            <div class="amelie-msg amelie muted">Checking…</div>
          </Show>
        </div>
        <Show when={canListen()}>
          <button class={["btn block amelie-mic", { primary: !listening() }]} disabled={chat.busy()} onClick={() => void talk()}>
            {listening() ? "Listening… tap when done" : "Tap and talk"}
          </button>
        </Show>
        <Show when={chat.busy() || speaking()}>
          <button
            class="btn block danger amelie-stop"
            onClick={() => {
              if (chat.busy()) stopAmelie();
              stopSpeaking();
            }}
          >
            Stop
          </button>
        </Show>
        <Show when={micError()}>
          <p class="small danger">{micError()}</p>
        </Show>
        <form
          class="amelie-form"
          onSubmit={(e) => {
            e.preventDefault();
            send();
          }}
        >
          <input class="grow" placeholder="Or type…" value={draft()} onInput={(e) => setDraft(e.currentTarget.value)} />
          <button class="btn" disabled={chat.busy()}>Send</button>
        </form>
        <label class="check small">
          <input type="checkbox" checked={chat.voice()} onChange={(e) => chat.setVoice(e.currentTarget.checked)} /> Read answers out loud
        </label>
      </Card>

      <Card
        title="Code Watch"
        action={<button class="btn sm ghost" disabled={loading()} onClick={() => void load()}>{loading() ? "Loading…" : "Refresh"}</button>}
      >
        <Show when={watchError()}>
          <p class="small danger">{watchError()}</p>
        </Show>
        <Show when={watch()}>
          {(w) => (
            <>
              <h4 class="subhead">Claude sessions</h4>
              <Show when={w().sessions.length > 0} fallback={<p class="muted small">None active in the last 30 minutes.</p>}>
                <ul class="list">
                  <For each={w().sessions}>
                    {(s) => (
                      <li class="list-row tap" onClick={() => toggle("s:" + s.id)}>
                        <div class="grow">
                          <div>{s.name ?? s.title ?? s.id}{s.repo && s.repo !== s.name ? ` · ${s.repo}` : ""}</div>
                          <div class="muted small">{ago(s.updated * 1000)}{s.changes ? " · uncommitted changes" : ""}</div>
                          <Show when={open() === "s:" + s.id} fallback={<div class="muted small amelie-clip">{lastSaid(s.log) || s.topic}</div>}>
                            <LogLines log={s.log} />
                          </Show>
                        </div>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
              <h4 class="subhead">Paperclip agents</h4>
              <ul class="list">
                <For each={w().agents}>
                  {(a) => (
                    <li class="list-row tap" onClick={() => toggle("a:" + a.agent)}>
                      <div class="grow">
                        <div>{a.agent} <span class={["pill", { running: a.status === "running" }]}>{a.status}</span></div>
                        <Show when={a.issue}>
                          <div class="muted small">{a.issue} {a.title ?? ""}</div>
                        </Show>
                        <Show when={open() === "a:" + a.agent}>
                          <LogLines log={a.log} />
                        </Show>
                      </div>
                    </li>
                  )}
                </For>
              </ul>
              <h4 class="subhead">Recent commits</h4>
              <Show when={w().commits.length > 0} fallback={<p class="muted small">None in the last two days.</p>}>
                <ul class="list">
                  <For each={w().commits.slice(0, 12)}>
                    {(c) => (
                      <li class="list-row">
                        <div class="grow">
                          <div class="amelie-clip">{c.subject}</div>
                          <div class="muted small">{c.repo} · {c.who} · {ago(c.at * 1000)}</div>
                        </div>
                      </li>
                    )}
                  </For>
                </ul>
              </Show>
            </>
          )}
        </Show>
      </Card>
    </div>
  );
}
