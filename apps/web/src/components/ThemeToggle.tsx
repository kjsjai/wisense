import { useState } from "react";
import { getTheme, toggleTheme, type Theme } from "../lib/theme";

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>(getTheme());
  return (
    <button
      aria-label="Toggle dark mode"
      title="Toggle dark mode"
      onClick={() => setTheme(toggleTheme())}
      className="rounded-md border border-slate-300 px-2 py-1 text-sm dark:border-slate-700"
    >
      {theme === "dark" ? "Light" : "Dark"}
    </button>
  );
}
