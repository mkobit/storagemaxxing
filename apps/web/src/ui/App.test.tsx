import { describe, it, expect, beforeEach, mock } from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { App } from "./App";
import { ThemeProvider } from "./theme/ThemeProvider";
import { useStore } from "@storagemaxxing/store/useStore";
import { initialState } from "@storagemaxxing/store/StoreTypes";
import { buildShareableUrl } from "@storagemaxxing/store/SketchSerialization";
import { SpaceInstanceSchema } from "@storagemaxxing/assembly/SpaceInstance";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";

const renderApp = () => render(<App />, { wrapper: ThemeProvider });

describe("App", () => {
  beforeEach(() => {
    useStore.setState({ ...initialState, _hasHydrated: true });
    window.localStorage.clear();
    // eslint-disable-next-line functional/immutable-data -- reset URL hash between tests
    window.location.hash = "";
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

  it("renders mobile layout pane tabs with roving tabIndex and keyboard navigation", () => {
    renderApp();

    const layoutTablist = screen.getByRole("tablist", { name: "Layout views" });
    expect(layoutTablist).toBeTruthy();

    const canvasTab = screen.getByRole("tab", { name: "Canvas" });
    const constraintsTab = screen.getByRole("tab", { name: "Constraints" });

    expect(canvasTab.getAttribute("aria-selected")).toBe("true");
    expect(canvasTab.getAttribute("tabindex")).toBe("0");
    expect(constraintsTab.getAttribute("aria-selected")).toBe("false");
    expect(constraintsTab.getAttribute("tabindex")).toBe("-1");

    canvasTab.focus();
    fireEvent.keyDown(canvasTab, { key: "ArrowRight" });
    expect(document.activeElement).toBe(constraintsTab);
    expect(constraintsTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(constraintsTab, { key: "Home" });
    expect(document.activeElement).toBe(canvasTab);
    expect(canvasTab.getAttribute("aria-selected")).toBe("true");

    fireEvent.keyDown(canvasTab, { key: "End" });
    expect(document.activeElement).toBe(constraintsTab);
    expect(constraintsTab.getAttribute("aria-selected")).toBe("true");
  });

  it("restores a space from a shareable URL hash after hydration", async () => {
    const template = createSpaceTemplate(
      "template-url",
      createDimensions3D(6, 6, 2),
      "top",
    );
    const space = SpaceInstanceSchema.parse({
      id: "space-url",
      templateId: template.id,
      name: "Shared from URL",
      count: 1,
      constraints: {},
    });
    const shareUrl = buildShareableUrl(window.location.href, {
      spaces: [space],
      activeSpaceId: space.id,
      templatesById: { [template.id]: template },
      constraintsBySpace: {},
    });
    expect(shareUrl).toBeTruthy();
    // eslint-disable-next-line functional/immutable-data -- simulate opening a bookmarked share URL
    window.location.hash = new URL(shareUrl ?? "").hash;

    renderApp();

    await waitFor(() => {
      expect(useStore.getState().activeSpaceId).toBe(space.id);
    });
    expect(useStore.getState().spaces.map((s) => s.name)).toEqual([
      "Shared from URL",
    ]);
  });
});
