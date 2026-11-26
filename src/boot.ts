// What the app starts in the background once it has rendered: the service worker (offline shell and
// updates) and a request that the browser keep localStorage, which is the only copy of the data.
// main.tsx passes in the real browser; tests pass in fakes.

interface WorkerContainer {
  readonly controller: unknown;
  addEventListener(type: "controllerchange", listener: () => void): void;
  register(url: string, options: RegistrationOptions): Promise<{ update(): Promise<unknown> }>;
}

export interface BootEnv {
  prod: boolean;
  serviceWorker?: WorkerContainer;
  storage?: { persist(): Promise<boolean> };
  reload(): void;
  onVisible(check: () => void): void;
  every(ms: number, check: () => void): void;
}

export const UPDATE_CHECK_MS = 60 * 60 * 1000;

// The service worker fetches from the network first, so each online open gets the newest version.
// Also check while the app is open and reload once a new worker takes over (not on the first install).
async function registerWorker(sw: WorkerContainer, env: BootEnv) {
  const hadWorker = sw.controller !== null;
  sw.addEventListener("controllerchange", () => {
    if (hadWorker) env.reload();
  });
  const reg = await sw.register("/sw.js", { updateViaCache: "none" });
  const check = () => void reg.update().catch(() => undefined);
  env.every(UPDATE_CHECK_MS, check);
  env.onVisible(check);
}

export async function startBackgroundServices(env: BootEnv): Promise<void> {
  const persisted = env.storage?.persist().catch(() => false);
  if (env.serviceWorker && env.prod) await registerWorker(env.serviceWorker, env);
  await persisted;
}
