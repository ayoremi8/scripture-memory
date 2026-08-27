import { useEffect, useState } from "react";
import { onColorSchemeChange, prefersDark, readStored, writeStored } from "./storage.js";

/** Three states, not two: following the system is not the same as choosing light. */
export type Theme = "light" | "dark";

const STORAGE_KEY = "scripture-memory/theme";

export function systemTheme(): Theme {
  return prefersDark() ? "dark" : "light";
}

function stored(): Theme | null {
  const value = readStored(STORAGE_KEY);
  return value === "light" || value === "dark" ? value : null;
}

export function useTheme() {
  const [explicit, setExplicit] = useState<Theme | null>(() => stored());
  const [system, setSystem] = useState<Theme>(systemTheme);

  // Follow the OS while the reviewer has not chosen, including a change made
  // while the tab is open.
  useEffect(() => onColorSchemeChange(() => setSystem(prefersDark() ? "dark" : "light")), []);

  const theme = explicit ?? system;

  useEffect(() => {
    document.documentElement.dataset["theme"] = theme;
    document.documentElement.style.colorScheme = theme;
  }, [theme]);

  return {
    theme,
    isExplicit: explicit !== null,
    toggle: () => {
      const next: Theme = theme === "dark" ? "light" : "dark";
      writeStored(STORAGE_KEY, next);
      setExplicit(next);
    },
  };
}
