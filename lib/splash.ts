/** Resolves once the splash screen has unmounted (immediately when there is none). */
export function waitForSplash(): Promise<void> {
  if (!document.querySelector(".splash-screen") || document.documentElement.dataset.splash === "done") {
    return Promise.resolve();
  }
  return new Promise((resolve) => window.addEventListener("splash:done", () => resolve(), { once: true }));
}

/** Hands the main thread back to the browser so input and paint can run between heavy steps. */
export function yieldToMain(): Promise<void> {
  const s = (globalThis as { scheduler?: { yield?: () => Promise<void> } }).scheduler;
  if (s?.yield) return s.yield();
  return new Promise((resolve) => setTimeout(resolve, 0));
}

let gpuChain: Promise<void> = Promise.resolve();
let gpuPending = 0;

/** True while a WebGL set-up step is queued or running; animation loops should not draw meanwhile. */
export function gpuBusy(): boolean {
  return gpuPending > 0;
}

/**
 * Runs WebGL set-up steps one at a time. Context creation and shader linking are synchronous
 * calls into the GPU process; when two scenes set up at once each call waits behind the other's
 * work and the main thread stalls. Taking turns keeps every call short.
 */
export function gpuTurn<T>(step: () => Promise<T> | T): Promise<T> {
  gpuPending++;
  const run = gpuChain.then(step);
  const done = () => {
    gpuPending--;
  };
  gpuChain = run.then(done, done);
  return run;
}
