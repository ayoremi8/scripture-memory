import { afterEach } from "vitest";

/**
 * Node 25 defines a global `localStorage` with no methods unless started with
 * `--localstorage-file`, and it overwrites the working one jsdom installs. Every
 * persistence test would then exercise a session that silently never saved, and
 * the app's own storage guard would swallow it.
 */
const hasDom = typeof document !== "undefined";

if (hasDom) {
  await import("@testing-library/jest-dom/vitest");

  if (typeof globalThis.localStorage?.setItem !== "function") {
    const entries = new Map<string, string>();
    const shim: Storage = {
      get length() {
        return entries.size;
      },
      clear: () => entries.clear(),
      getItem: (key) => entries.get(key) ?? null,
      key: (index) => [...entries.keys()][index] ?? null,
      removeItem: (key) => {
        entries.delete(key);
      },
      setItem: (key, value) => {
        entries.set(key, String(value));
      },
    };
    for (const target of [globalThis, window]) {
      Object.defineProperty(target, "localStorage", { value: shim, configurable: true });
    }
  }
}

afterEach(async () => {
  if (hasDom) {
    const { cleanup } = await import("@testing-library/react");
    cleanup();
  }
  // Session state is persisted, so a leaked session would make each test depend
  // on the order it happened to run in.
  if (typeof localStorage !== "undefined" && typeof localStorage.clear === "function") {
    localStorage.clear();
  }
});
