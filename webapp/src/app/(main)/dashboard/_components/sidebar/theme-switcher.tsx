"use client";

import { Monitor, Moon, Sun } from "lucide-react";

import { Button } from "@/components/ui/button";
import { hasMinRole } from "@/lib/auth/roles";
import { useCurrentUser } from "@/lib/auth/use-current-user";
import { persistPreference } from "@/lib/preferences/preferences-storage";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

const THEME_CYCLE = ["light", "dark", "system"] as const;
const THEME_LABELS: Record<(typeof THEME_CYCLE)[number], string> = {
  light: "clair",
  dark: "sombre",
  system: "comme l'appareil",
};

export function ThemeSwitcher() {
  const themeMode = usePreferencesStore((s) => s.themeMode);
  const setThemeMode = usePreferencesStore((s) => s.setThemeMode);
  const { user } = useCurrentUser();

  // Members get one clear, light interface; the toggle stays for the association team.
  if (!user || !hasMinRole(user.role, "admin")) return null;

  const cycleTheme = () => {
    const currentIndex = THEME_CYCLE.indexOf(themeMode);
    const nextTheme = THEME_CYCLE[(currentIndex + 1) % THEME_CYCLE.length];

    setThemeMode(nextTheme);
    void persistPreference("theme_mode", nextTheme);
  };

  return (
    <Button size="icon" variant="ghost" onClick={cycleTheme} aria-label={`Affichage ${THEME_LABELS[themeMode]}. Cliquer pour changer`}
      title={`Affichage ${THEME_LABELS[themeMode]}`}>
      {/* SYSTEM */}
      <Monitor className="hidden [html[data-theme-mode=system]_&]:block" />

      {/* DARK (resolved) */}
      <Sun className="hidden dark:block [html[data-theme-mode=system]_&]:hidden" />

      {/* LIGHT (resolved) */}
      <Moon className="block dark:hidden [html[data-theme-mode=system]_&]:hidden" />
    </Button>
  );
}
