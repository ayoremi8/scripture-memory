/**
 * `localStorage` throws in Safari private browsing, is absent when cookies are
 * blocked, and under Node exists as a global with no methods. Unguarded, that
 * turns "progress will not be saved" into a blank page.
 */
function available(): Storage | null {
  try {
    const store = globalThis.localStorage as Storage | undefined;
    if (store === undefined || typeof store.getItem !== "function") return null;
    // Safari private mode throws on write, not on read, so probe a write.
    const probe = "__probe__";
    store.setItem(probe, "1");
    store.removeItem(probe);
    return store;
  } catch {
    return null;
  }
}

export function readStored(key: string): string | null {
  try {
    return available()?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    available()?.setItem(key, value);
  } catch {
    // Quota exceeded, or storage revoked mid-session. Not worth interrupting for.
  }
}

/** `matchMedia` is missing in jsdom and some webviews. Absent means no preference. */
export function prefersDark(): boolean {
  try {
    return globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  } catch {
    return false;
  }
}

export function onColorSchemeChange(handler: () => void): () => void {
  try {
    const query = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
    if (query === undefined) return () => {};
    query.addEventListener("change", handler);
    return () => query.removeEventListener("change", handler);
  } catch {
    return () => {};
  }
}
