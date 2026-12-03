import { describe, it, expect, beforeEach, mock } from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { render, screen, fireEvent } from "@testing-library/react";
import { App } from "./App";
import { ThemeProvider } from "./theme/ThemeProvider";
import { useStore } from "@storagemaxxing/store/useStore";
import { initialState } from "@storagemaxxing/store/StoreTypes";

const renderApp = () => render(<App />, { wrapper: ThemeProvider });

describe("App", () => {
  beforeEach(() => {
    useStore.setState({ ...initialState, _hasHydrated: true });
    window.localStorage.clear();
  });

  it("renders accessible tablist semantics with roving tabIndex", () => {
    renderApp();

    const tablist = screen.getByRole("tablist", { name: "Workspace views" });
    expect(tablist).toBeTruthy();

    const layoutTab = screen.getByRole("tab", { name: "Layout" });
    const bomTab = screen.getByRole("tab", { name: "BOM" });
    const optionsTab = screen.getByRole("tab", { name: "Options" });

    expect(layoutTab.getAttribute("aria-selected")).toBe("true");
    expect(layoutTab.getAttribute("tabindex")).toBe("0");
    expect(bomTab.getAttribute("aria-selected")).toBe("false");
    expect(bomTab.getAttribute("tabindex")).toBe("-1");
    expect(optionsTab.getAttribute("aria-selected")).toBe("false");
    expect(optionsTab.getAttribute("tabindex")).toBe("-1");
  });

  it("shows ConstraintEditorPanel only on the Layout tab", () => {
    renderApp();

    expect(screen.getByTestId("constraint-editor-panel")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "BOM" }));
    expect(screen.queryByTestId("constraint-editor-panel")).toBeNull();
    expect(screen.getByTestId("bom-panel")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Options" }));
    expect(screen.queryByTestId("constraint-editor-panel")).toBeNull();
    expect(screen.getByTestId("options-panel")).toBeTruthy();

    fireEvent.click(screen.getByRole("tab", { name: "Layout" }));
    expect(screen.getByTestId("constraint-editor-panel")).toBeTruthy();
  });

  it("supports ArrowRight, ArrowLeft, Home, and End keyboard navigation", () => {
    renderApp();

    const layoutTab = screen.getByRole("tab", { name: "Layout" });
    const bomTab = screen.getByRole("tab", { name: "BOM" });
    const optionsTab = screen.getByRole("tab", { name: "Options" });

    layoutTab.focus();
    fireEvent.keyDown(layoutTab, { key: "ArrowRight" });
    expect(document.activeElement).toBe(bomTab);
    expect(bomTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(bomTab, { key: "ArrowRight" });
    expect(document.activeElement).toBe(optionsTab);
    expect(optionsTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(optionsTab, { key: "ArrowRight" });
    expect(document.activeElement).toBe(layoutTab);
    expect(layoutTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(layoutTab, { key: "ArrowLeft" });
    expect(document.activeElement).toBe(optionsTab);
    expect(optionsTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(optionsTab, { key: "Home" });
    expect(document.activeElement).toBe(layoutTab);
    expect(layoutTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(layoutTab, { key: "End" });
    expect(document.activeElement).toBe(optionsTab);
    expect(optionsTab.getAttribute("aria-selected")).toBe("true");
  });
});
