"use client";

import { useEffect, useState } from "react";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemePreference = "light" | "dark" | "system";

const THEME_STORAGE_KEY = "briefready.theme";

function applyThemePreference(pref: ThemePreference) {
  if (typeof window === "undefined") return;
  const isDark =
    pref === "dark" ||
    (pref === "system" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", isDark);
}

export function useThemePreference() {
  const [theme, setThemeState] = useState<ThemePreference>("system");

  useEffect(() => {
    let initial: ThemePreference = "system";
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === "light" || saved === "dark" || saved === "system") {
        initial = saved;
      }
    } catch {
      // Ignore storage errors
    }

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const syncSystem = () => {
      try {
        const current = window.localStorage.getItem(THEME_STORAGE_KEY) || "system";
        if (current === "system") applyThemePreference("system");
      } catch {
        applyThemePreference("system");
      }
    };

    const timer = setTimeout(() => {
      setThemeState(initial);
      applyThemePreference(initial);
    }, 0);

    media.addEventListener("change", syncSystem);
    return () => {
      clearTimeout(timer);
      media.removeEventListener("change", syncSystem);
    };
  }, []);

  function setTheme(next: ThemePreference) {
    setThemeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore
    }
    applyThemePreference(next);
  }

  return { theme, setTheme };
}

interface ThemeToggleProps {
  compact?: boolean;
}

export function ThemeToggle({ compact = false }: ThemeToggleProps) {
  const { theme, setTheme } = useThemePreference();

  const options: Array<{
    id: ThemePreference;
    label: string;
    icon: typeof Sun;
  }> = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label="Theme preference"
      className="inline-flex h-9 shrink-0 items-center gap-0.5 rounded-xl border border-slate-200 bg-slate-100/90 p-1 dark:border-slate-700/80 dark:bg-slate-800/80"
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => setTheme(opt.id)}
            aria-pressed={active}
            title={`${opt.label} theme`}
            className={`inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold leading-none transition-all ${
              active
                ? "bg-white text-[#0b1f3a] shadow-2xs dark:bg-slate-900 dark:text-teal-300"
                : "text-slate-500 hover:text-[#0b1f3a] dark:text-slate-400 dark:hover:text-slate-100"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {!compact && <span>{opt.label}</span>}
          </button>
        );
      })}
    </div>
  );
}
