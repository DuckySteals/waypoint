import { createRoot, createSignal, For, Show } from "solid-js";
import type { JSX } from "@solidjs/web";

// ---------- typed forms ----------
// A form edits one object type T: `fields` has exactly one field per key of T, and `onSave` gets a T back.

interface FieldBase {
  label: string;
}
interface TextField extends FieldBase {
  type: "text" | "date" | "textarea";
  value?: string | undefined;
  required?: boolean;
  placeholder?: string;
}
interface NumberField extends FieldBase {
  type: "number";
  value?: number | undefined;
  required?: boolean;
  step?: string;
}
interface SelectField<V extends string> extends FieldBase {
  type: "select";
  value?: V | undefined;
  options: readonly V[];
}
interface CheckboxField extends FieldBase {
  type: "checkbox";
  value?: boolean | undefined;
}

// The kinds of field that can edit a value of type V. A plain string can be typed or picked from a list;
// a union of string literals can only be picked.
type FieldFor<V> = [V] extends [boolean]
  ? CheckboxField
  : [V] extends [number]
    ? NumberField
    : [V] extends [string]
      ? string extends V
        ? TextField | SelectField<string>
        : SelectField<V>
      : never;

// One field per key of T, shown in the order they're written.
export type Fields<T> = { [K in keyof T]-?: FieldFor<T[K]> };

export interface FormSpec<T> {
  title: string;
  fields: Fields<T>;
  submit?: string;
  onSave: (values: T) => void;
  onDelete?: (() => void) | undefined;
}

type AnyField = TextField | NumberField | SelectField<string> | CheckboxField;
type FieldValue = string | number | boolean;

// What the modal needs, with T erased.
interface OpenForm {
  title: string;
  submit: string;
  fields: [string, AnyField][];
  save: (fd: FormData) => void;
  onDelete: (() => void) | undefined;
}

function readField(f: AnyField, raw: FormDataEntryValue | null): FieldValue {
  const text = typeof raw === "string" ? raw.trim() : "";
  switch (f.type) {
    case "checkbox":
      return raw === "on";
    case "number": {
      const n = Number(text);
      return text !== "" && Number.isFinite(n) ? n : 0;
    }
    case "select":
      return f.options.includes(text) ? text : (f.value ?? f.options[0] ?? "");
    case "text":
    case "date":
    case "textarea":
      return text;
  }
}

const [form, setForm] = createRoot(() => createSignal<OpenForm | null>(null));
const close = () => setForm(null);

export function openForm<T>(spec: FormSpec<T>) {
  const fields = Object.entries<AnyField>(spec.fields);
  setForm({
    title: spec.title,
    submit: spec.submit ?? "Save",
    fields,
    onDelete: spec.onDelete,
    save: (fd) => {
      const values: Record<string, FieldValue> = {};
      for (const [name, f] of fields) values[name] = readField(f, fd.get(name));
      // eslint-disable-next-line @typescript-eslint/no-unsafe-type-assertion -- Fields<T> has one field for every key of T, and readField returns the value type that field kind stands for.
      spec.onSave(values as T);
    },
  });
}

// Fields are uncontrolled: initial values are written once, everything is read from the form on submit.
export function FormModal() {
  const submit = (spec: OpenForm, e: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    e.preventDefault();
    spec.save(new FormData(e.currentTarget));
    close();
  };
  const remove = (spec: OpenForm) => {
    if (spec.onDelete && confirm("Delete this?")) {
      spec.onDelete();
      close();
    }
  };
  return (
    <Show when={form()}>
      {(spec) => (
        <div
          class="scrim"
          onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}
        >
          <form class="sheet" onSubmit={(e) => submit(spec(), e)}>
            <div class="sheet-head">
              <h2>{spec().title}</h2>
              <button type="button" class="icon-btn" onClick={close} aria-label="Close">✕</button>
            </div>
            <For each={spec().fields}>{([name, f]) => fieldInput(name, f)}</For>
            <div class="sheet-actions">
              <Show when={spec().onDelete}>
                <button type="button" class="btn danger" onClick={() => remove(spec())}>
                  Delete
                </button>
              </Show>
              <span class="grow" />
              <button type="button" class="btn ghost" onClick={close}>Cancel</button>
              <button type="submit" class="btn primary">{spec().submit}</button>
            </div>
          </form>
        </div>
      )}
    </Show>
  );
}

// Plain function, not a component: field specs are static values.
function fieldInput(name: string, f: AnyField) {
  switch (f.type) {
    case "checkbox":
      return (
        <label class="check">
          <input type="checkbox" name={name} checked={f.value === true} />
          <span>{f.label}</span>
        </label>
      );
    case "select":
      return (
        <label class="field">
          <span>{f.label}</span>
          <select name={name}>
            <For each={f.options}>{(o) => <option value={o} selected={o === f.value}>{o}</option>}</For>
          </select>
        </label>
      );
    case "textarea":
      return (
        <label class="field">
          <span>{f.label}</span>
          <textarea name={name} rows="3" value={f.value ?? ""} placeholder={f.placeholder} />
        </label>
      );
    case "number":
      return (
        <label class="field">
          <span>{f.label}</span>
          <input name={name} type="number" value={f.value ?? ""} required={f.required} inputmode="decimal" step={f.step ?? "0.01"} />
        </label>
      );
    case "text":
    case "date":
      return (
        <label class="field">
          <span>{f.label}</span>
          <input name={name} type={f.type} value={f.value ?? ""} required={f.required} placeholder={f.placeholder} />
        </label>
      );
  }
}

// ---------- small components ----------

export function Bar(props: { value: number; max: number; tone?: "gold" | "danger" | "success" }) {
  const pct = () => (props.max > 0 ? Math.min(100, (props.value / props.max) * 100) : 0);
  return (
    <div class="bar">
      <div class={["bar-fill", props.tone ?? "gold"]} style={{ width: `${pct()}%` }} />
    </div>
  );
}

export function Card(props: { title?: string; action?: JSX.Element; children: JSX.Element }) {
  return (
    <section class="card">
      <Show when={props.title !== undefined || props.action !== undefined}>
        <div class="card-head">
          <h3>{props.title}</h3>
          {props.action}
        </div>
      </Show>
      {props.children}
    </section>
  );
}

export function Stat(props: { label: string; value: string; tone?: "gold" | "danger" | "success" | "muted"; sub?: string }) {
  return (
    <div class="stat">
      <span class="stat-label">{props.label}</span>
      <span class={["stat-value", props.tone ?? ""]}>{props.value}</span>
      <Show when={props.sub}>
        <span class="stat-sub">{props.sub}</span>
      </Show>
    </div>
  );
}
