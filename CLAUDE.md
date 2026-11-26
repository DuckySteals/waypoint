# Waypoint

Personal finance, school and Guard money tracker: a local-only Solid 2.0 PWA. Domain terms are in `GLOSSARY.md`; standing decisions are in `docs/adr/`.

## Rules

- Before editing UI or reactive code, read `node_modules/solid-js/skills/solid-2.0/SKILL.md` and `node_modules/solid-js/CHEATSHEET.md`. Solid 2 isn't Solid 1.
- Domain math lives in pure modules under `src/domain/` (no storage, `window` or clock on import; "today" is passed in). Saved data goes through `src/persistence.ts`; `src/store.ts` is only the live store. Test domain and persistence code with Vitest at the module's interface, using made-up figures.
- The GitHub repo is **public**. Never put personal data in source, seeds, migrations, docs, tests or commit messages (ADR 0002): no names, school, state, unit, addresses, hosts or real amounts. Your own machines' addresses go in `.env.local` (see `.env.example`). The pre-push hook checks every pushed commit against `~/.config/waypoint-public/denylist`. Restore links are always encrypted (ADR 0003).
- Deploy only with `npm run deploy` (classic Pages, never a Worker; ADR 0004).
- Use the terms from `GLOSSARY.md` in code, UI text and tickets.
- `npm run check` must pass with zero warnings; the pre-commit hook, `build` and `deploy` all run it.
- After changing anything on screen, run `npm run snapshot` and read `git diff scripts/snapshot/views.txt`: every line that changed should be one you meant to change. Commit the new `views.txt` along with the change.
- No `any`, no non-null `!`, no unchecked `as`. Untrusted JSON goes through the valibot schemas in `src/domain/data.ts` (`parseBackup`), and the data types are inferred from those schemas. Forms are typed with `openForm<T>` and `Fields<T>`. A lint suppression needs a `-- reason`.
- Two TypeScripts are installed on purpose: `@typescript/native` (TS 7) runs the typecheck, and `typescript` (TS 6) exists only because typescript-eslint can't load TS 7 yet (typescript-eslint#10940). Drop TS 6 once that ships.

## Agent skills

### Issue tracker

Issues and specs live as local markdown under `.scratch/<feature>/`, which is gitignored: they hold personal context and the repo is public. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-role vocabulary (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
