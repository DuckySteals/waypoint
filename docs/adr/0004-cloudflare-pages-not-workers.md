# Deploy as a classic Cloudflare Pages project, never a Worker

Waypoint is a static PWA deployed with `npm run deploy` to the classic Pages project `waypoint` (https://waypoint-9u5.pages.dev). A static site needs no compute, and Pages serves `_headers` and the service worker as plain files. Wrangler 4.x routes `pages project create` to Workers by default, which once created a public workers.dev deployment by accident. Don't run `wrangler deploy` or create Workers for this app; `wrangler pages deploy` against the existing project is the only deploy path.
