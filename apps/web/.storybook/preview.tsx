import React from "react";
import type { Decorator, Preview } from "@storybook/react-vite";
import "@fontsource-variable/outfit/wght.css";
import "@fontsource-variable/inter/wght.css";
import { useStore } from "@storagemaxxing/store/useStore";
import "../src/index.css";
import {
  ThemeContext,
  type ThemeContextValue,
} from "../src/ui/theme/ThemeContext";
import type { ResolvedTheme } from "../src/ui/theme/ThemePreference";

// Storybook's toolbar drives theme deterministically -- ThemeProvider's own
// localStorage/prefers-color-scheme read path is bypassed here on purpose
// (see design.md Decision 2 / Risks) so switching the toolbar always wins.
const withTheme: Decorator = (Story, context) => {
  const resolvedTheme = context.globals.theme as ResolvedTheme;
  document.documentElement.classList.toggle("dark", resolvedTheme === "dark");

  const value: ThemeContextValue = {
    preference: resolvedTheme,
    resolvedTheme,
    setPreference: () => {},
  };

  return (
    <ThemeContext.Provider value={value}>
      {/* Mirrors App.tsx's root wrapper so isolated stories inherit the same
          ambient surface/text colors as the real app -- without it, dark-theme
          stories render on the raw white iframe background and fail axe's
          color-contrast check. */}
      <div
        style={{
          width: "fit-content",
          minWidth: "100%",
          backgroundColor: "var(--color-surface-sunken)",
          padding: "1rem",
          color: "var(--color-text-primary)",
        }}
      >
        <Story />
      </div>
    </ThemeContext.Provider>
  );
};

// The store loads its saved state from IndexedDB asynchronously, and all
// stories share one origin. Without this wait, a late load replaces the state
// that a story set, with the state that a different story saved.
const waitForHydration = async (): Promise<void> => {
  if (useStore.persist.hasHydrated()) return;
  await new Promise<void>((resolve) => {
    useStore.persist.onFinishHydration(() => resolve());
  });
};

const resetStore = async (): Promise<void> => {
  await waitForHydration();
  useStore.setState(
    { ...useStore.getInitialState(), _hasHydrated: true },
    true,
  );
};

const preview: Preview = {
  beforeEach: resetStore,
  decorators: [withTheme],
  globalTypes: {
    theme: {
      description: "Light or dark theme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "light", title: "Light" },
          { value: "dark", title: "Dark" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: "light",
  },
};

export default preview;
