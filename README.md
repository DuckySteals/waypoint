# Waypoint

A local-only money, school and Guard planner: an installable web app (PWA) built with Solid 2.0.
Everything lives on the device; there's no account and no server for the app itself.

- Domain terms: [`GLOSSARY.md`](./GLOSSARY.md). Standing decisions: [`docs/adr/`](./docs/adr/).
- `npm install`, then `npm run dev`. `npm run check` runs the typecheck, lint and tests.
- The optional PC copy and Amelie features connect to your own machines: copy `.env.example` to
  `.env.local` and fill it in. Without it the app works on its own.
