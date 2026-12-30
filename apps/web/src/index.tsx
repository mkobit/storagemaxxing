import React, { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/outfit/wght.css";
import "@fontsource-variable/inter/wght.css";
import "./index.css";
import { App } from "./ui/App";
import { ThemeProvider } from "./ui/theme/ThemeProvider";

/**
 * The new planner is at `?planner` until it replaces the old app. It loads
 * only there, so that the old app does not open its database.
 */
const PlannerApp = lazy(async () => ({
  default: (await import("./planner/PlannerApp")).PlannerApp,
}));
const isPlanner = new URLSearchParams(window.location.search).has("planner");

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <ThemeProvider>
        {isPlanner ? (
          <Suspense>
            <PlannerApp />
          </Suspense>
        ) : (
          <App />
        )}
      </ThemeProvider>
    </React.StrictMode>,
  );
}
