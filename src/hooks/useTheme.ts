/**
 * useTheme.ts — SafeShift
 *
 * Dark/light mode toggle. Persists to localStorage.
 * Applies the "light" class to <html> for light mode;
 * dark mode is the default (no class needed).
 *
 * The CSS variable scheme in index.css handles all theming via
 * the :root (dark default) and .light selectors.
 */

import { useEffect, useState } from "react";

export type Theme = "dark" | "light";

const STORAGE_KEY  = "safeshift-theme";
const THEME_EVENT  = "safeshift-theme-change";

function getInitialTheme(): Theme {
  if (typeof window === "undefined") return "dark";
  const stored = localStorage.getItem(STORAGE_KEY) as Theme | null;
  if (stored === "light" || stored === "dark") return stored;
  // Respect OS preference if no stored value
  return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);

  // Apply html class + persist whenever this instance's state changes
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "light") root.classList.add("light");
    else root.classList.remove("light");
    localStorage.setItem(STORAGE_KEY, theme);
  }, [theme]);

  // Stay in sync when another component instance calls toggle()
  useEffect(() => {
    function onThemeChange(e: Event) {
      setTheme((e as CustomEvent<Theme>).detail);
    }
    window.addEventListener(THEME_EVENT, onThemeChange);
    return () => window.removeEventListener(THEME_EVENT, onThemeChange);
  }, []);

  function toggle() {
    setTheme((current) => {
      const next = current === "dark" ? "light" : "dark";
      window.dispatchEvent(new CustomEvent<Theme>(THEME_EVENT, { detail: next }));
      return next;
    });
  }

  return { theme, toggle, isDark: theme === "dark" };
}
