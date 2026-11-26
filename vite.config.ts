import { readFileSync, writeFileSync } from "node:fs";
import solid from "@solidjs/vite-plugin";
import { defineConfig, loadEnv, transformWithOxc, type Plugin } from "vite";

// Compile src/sw.ts to dist/sw.js and stamp it with a build id, so each deploy is picked up as an update.
const serviceWorker: Plugin = {
  name: "service-worker",
  apply: "build",
  async closeBundle() {
    const src = readFileSync("src/sw.ts", "utf8").replace("__BUILD__", Date.now().toString(36));
    const { code } = await transformWithOxc(src, "sw.ts");
    writeFileSync("dist/sw.js", code.replace(/^export \{\};?\s*$/m, ""));
  },
};

// The CSP may connect only to the PC copy inbox and the Amelie gateway (ADR 0005). Their addresses are
// the user's own machines, so they come from .env.local, not the repo: fill them into dist/_headers.
function headers(env: Record<string, string>): Plugin {
  return {
    name: "headers",
    apply: "build",
    closeBundle() {
      const urls = [env["VITE_INBOX_BASE"], env["VITE_AMELIE_GATEWAY"]].filter((u): u is string => Boolean(u));
      if (urls.length < 2) this.warn("VITE_INBOX_BASE or VITE_AMELIE_GATEWAY isn't set (.env.local): the PC copy or Amelie won't connect");
      const origins = urls.map((u) => " " + new URL(u).origin).join("");
      writeFileSync("dist/_headers", readFileSync("dist/_headers", "utf8").replace("__CONNECT_SRC__", origins));
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [solid(), serviceWorker, headers(loadEnv(mode, process.cwd(), "VITE_"))],
  server: { host: true },
}));
