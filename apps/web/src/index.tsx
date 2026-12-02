import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/outfit/wght.css";
import "@fontsource-variable/inter/wght.css";
import "./index.css";
import { App } from "./ui/App";
import { ThemeProvider } from "./ui/theme/ThemeProvider";

const container = document.getElementById("root");
if (container) {
  const root = createRoot(container);
  root.render(
    <React.StrictMode>
      <ThemeProvider>
        <App />
      </ThemeProvider>
    </React.StrictMode>,
  );
}
