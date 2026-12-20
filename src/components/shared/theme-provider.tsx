"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import type { ThemePreference } from "@/types/account";

const THEME_STORAGE_KEY = "tripreflow-theme-preference";
const MARKETING_LIGHT_ONLY_PATHS = new Set(["/", "/privacy", "/terms"]);

interface ThemeContextValue {
  theme: ThemePreference;
  resolvedTheme: "light" | "dark";
  setTheme: (next: ThemePreference) => void;
}

const ThemeContext = React.createContext<ThemeContextValue>({
  theme: "light",
  resolvedTheme: "light",
  setTheme: () => undefined,
});

function computeResolvedTheme(pref: ThemePreference): "light" | "dark" {
  if (pref === "dark") return "dark";
  if (pref === "light") return "light";
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return "light";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [theme, setThemeState] = React.useState<ThemePreference>("light");
  const [resolvedTheme, setResolvedTheme] = React.useState<"light" | "dark">(
    "light"
  );

  // Hydrate persisted theme preference from localStorage
  React.useEffect(() => {
    try {
      const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (stored === "light" || stored === "dark" || stored === "system") {
        setThemeState(stored);
      }
    } catch {
      // Ignore storage access errors in restricted privacy modes
    }
  }, []);

  // Apply resolved theme and watch OS color-scheme changes when set to `system`
  React.useEffect(() => {
    const apply = () => {
      const nextResolved = computeResolvedTheme(theme);
      setResolvedTheme(nextResolved);

      const root = document.documentElement;
      const isMarketingLightRoute = pathname
        ? MARKETING_LIGHT_ONLY_PATHS.has(pathname)
        : false;

      if (isMarketingLightRoute) {
        root.classList.remove("dark");
        root.style.colorScheme = "light";
      } else {
        root.classList.toggle("dark", nextResolved === "dark");
        root.style.colorScheme = nextResolved;
      }
    };

    apply();

    if (theme !== "system" || typeof window === "undefined") return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => apply();
    media.addEventListener("change", listener);
    return () => media.removeEventListener("change", listener);
  }, [theme, pathname]);

  const setTheme = React.useCallback((next: ThemePreference) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const contextValue = React.useMemo(
    () => ({ theme, resolvedTheme, setTheme }),
    [theme, resolvedTheme, setTheme]
  );

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return React.useContext(ThemeContext);
}
