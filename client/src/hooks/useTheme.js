import { useEffect, useState } from "react";
import { KEYS, load, save } from "../lib/storage";

// Light/dark theme. Starts from the saved choice, otherwise from the operating system setting.
export function useTheme() {
  const [theme, setTheme] = useState(() => {
    const saved = load(KEYS.theme, null);
    if (saved === "light" || saved === "dark") return saved;
    return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    save(KEYS.theme, theme);
  }, [theme]);

  return [theme, () => setTheme((t) => (t === "dark" ? "light" : "dark"))];
}
