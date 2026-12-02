import React from "react";
import { IconButton } from "../primitives/IconButton";
import { useTheme } from "./useTheme";
import type { ResolvedTheme } from "./ThemePreference";

export const ThemeToggle: React.FC = () => {
  const { resolvedTheme, setPreference } = useTheme();
  const nextTheme: ResolvedTheme = resolvedTheme === "dark" ? "light" : "dark";

  return (
    <IconButton
      variant="secondary"
      size="sm"
      onClick={() => setPreference(nextTheme)}
      data-testid="theme-toggle"
      aria-label={`Switch to ${nextTheme} theme`}
    >
      {resolvedTheme === "dark" ? "🌙" : "☀️"}
    </IconButton>
  );
};
