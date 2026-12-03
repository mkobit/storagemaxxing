import { describe, it, expect, beforeEach, mock, spyOn } from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AppHeader } from "./AppHeader";
import { ThemeProvider } from "./theme/ThemeProvider";
import { useStore } from "@storagemaxxing/store/useStore";
import { initialState } from "@storagemaxxing/store/StoreTypes";
import {
  parseSketchFromUrl,
  serializeSketch,
} from "@storagemaxxing/store/SketchSerialization";
import { createSpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import { SpaceInstanceSchema } from "@storagemaxxing/assembly/SpaceInstance";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";

const renderAppHeader = () => render(<AppHeader />, { wrapper: ThemeProvider });

const uploadFile = (input: HTMLElement, contents: string) => {
  const file = new File([contents], "sketch.json", {
    type: "application/json",
  });
  fireEvent.change(input, { target: { files: [file] } });
};

describe("AppHeader", () => {
  beforeEach(() => {
    useStore.setState(initialState);
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("renders a semantic header with Storagemaxxing branding and space manager", () => {
    renderAppHeader();
    const header = screen.getByTestId("app-header");
    expect(header.tagName).toBe("HEADER");
    expect(
      screen.getByRole("heading", { name: "Storagemaxxing" }),
    ).toBeTruthy();
    expect(document.body.contains(screen.getByTestId("space-manager"))).toBe(
      true,
    );
  });

  it("renders DevToolsMenu collapsed by default and opens it to run starter fixtures", () => {
    renderAppHeader();
    const menu = screen.getByTestId("dev-tools-menu");
    expect(menu.hasAttribute("open")).toBe(false);

    fireEvent.click(screen.getByText("Dev Tools"));
    expect(menu.hasAttribute("open")).toBe(true);

    const starterBtn = screen.getByTestId("add-starter-bins");
    fireEvent.click(starterBtn);
    expect(useStore.getState().spaces.length).toBe(1);
  });

  it("toggles the theme when the theme toggle is clicked", () => {
    renderAppHeader();
    expect(document.documentElement.classList.contains("dark")).toBe(false);

    fireEvent.click(screen.getByTestId("theme-toggle"));

    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("exports the current sketch as a JSON download when export is clicked", () => {
    const createObjectUrlSpy = spyOn(URL, "createObjectURL").mockReturnValue(
      "blob:storagemaxxing-test",
    );
    const revokeObjectUrlSpy = spyOn(URL, "revokeObjectURL").mockImplementation(
      () => {},
    );

    renderAppHeader();
    fireEvent.click(screen.getByTestId("export-sketch"));

    expect(createObjectUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrlSpy).toHaveBeenCalledWith("blob:storagemaxxing-test");

    createObjectUrlSpy.mockRestore();
    revokeObjectUrlSpy.mockRestore();
  });

  it("triggers the hidden file input when the import button is clicked", () => {
    renderAppHeader();
    const fileInput = screen.getByTestId("import-sketch-input");
    const clickSpy = spyOn(fileInput, "click");

    fireEvent.click(screen.getByTestId("import-sketch"));

    expect(clickSpy).toHaveBeenCalledTimes(1);
    clickSpy.mockRestore();
  });

  it("imports a valid sketch file and loads it into the store", async () => {
    const template = createSpaceTemplate(
      "template-1",
      createDimensions3D(6, 6, 2),
      "top",
    );
    const constraint = createSpaceConstraint("gridfinity-1x1x2", 2, 3, 5);
    const space = SpaceInstanceSchema.parse({
      id: "space-1",
      templateId: template.id,
      name: "Imported space",
      count: 1,
      constraints: { "gridfinity-1x1x2": constraint },
    });
    const sketchJson = serializeSketch({
      spaces: [space],
      activeSpaceId: space.id,
      templatesById: { [template.id]: template },
      constraintsBySpace: { [template.id]: [constraint] },
    });

    renderAppHeader();
    uploadFile(screen.getByTestId("import-sketch-input"), sketchJson);

    await waitFor(() =>
      expect(useStore.getState().spaces.map((s) => s.id)).toEqual([space.id]),
    );
    expect(useStore.getState().activeSpaceId).toEqual(space.id);
  });

  it("shows an error when importing an invalid sketch file", async () => {
    renderAppHeader();
    uploadFile(
      screen.getByTestId("import-sketch-input"),
      JSON.stringify({ nonsense: true }),
    );

    await waitFor(() =>
      expect(screen.getByText("Invalid sketch file")).toBeTruthy(),
    );
  });

  it("prompts before replacing an existing project and preserves it after reload when cancelled", async () => {
    const previousStorage = useStore.persist.getOptions().storage;
    type PersistStorage = NonNullable<typeof previousStorage>;
    const memoryMap = new Map<string, unknown>();
    const memoryStorage: PersistStorage = {
      getItem: (name) =>
        (memoryMap.get(name) as Awaited<
          ReturnType<PersistStorage["getItem"]>
        >) ?? null,
      setItem: (name, value) => {
        // eslint-disable-next-line functional/immutable-data -- in-memory persist storage test double
        memoryMap.set(name, value);
      },
      removeItem: (name) => {
        // eslint-disable-next-line functional/immutable-data -- in-memory persist storage test double
        memoryMap.delete(name);
      },
    };
    useStore.persist.setOptions({ storage: memoryStorage });

    try {
      const existingTemplate = createSpaceTemplate(
        "existing-template",
        createDimensions3D(8, 8, 3),
        "top",
      );
      const existingSpace = SpaceInstanceSchema.parse({
        id: "existing-space",
        templateId: existingTemplate.id,
        name: "Existing drawer",
        count: 1,
        constraints: {},
      });
      useStore.getState().addTemplate(existingTemplate);
      useStore.getState().addSpace(existingSpace);
      useStore.getState().setActiveSpace(existingSpace.id);

      const importedTemplate = createSpaceTemplate(
        "imported-template",
        createDimensions3D(6, 6, 2),
        "top",
      );
      const importedSpace = SpaceInstanceSchema.parse({
        id: "imported-space",
        templateId: importedTemplate.id,
        name: "Imported drawer",
        count: 1,
        constraints: {},
      });
      const sketchJson = serializeSketch({
        spaces: [importedSpace],
        activeSpaceId: importedSpace.id,
        templatesById: { [importedTemplate.id]: importedTemplate },
        constraintsBySpace: {},
      });

      const { unmount } = renderAppHeader();
      uploadFile(screen.getByTestId("import-sketch-input"), sketchJson);

      await waitFor(() =>
        expect(
          screen.getByRole("dialog", { name: "Replace current project?" }),
        ).toBeTruthy(),
      );
      expect(useStore.getState().activeSpaceId).toBe(existingSpace.id);

      fireEvent.click(screen.getByTestId("cancel-import-sketch"));
      expect(screen.queryByTestId("import-confirm-dialog")).toBeNull();
      expect(useStore.getState().spaces.map((s) => s.id)).toEqual([
        existingSpace.id,
      ]);

      unmount();
      useStore.persist.setOptions({ storage: previousStorage });
      useStore.setState(initialState);
      useStore.persist.setOptions({ storage: memoryStorage });
      await useStore.persist.rehydrate();

      expect(useStore.getState().spaces.map((s) => s.id)).toEqual([
        existingSpace.id,
      ]);
      expect(useStore.getState().activeSpaceId).toBe(existingSpace.id);
    } finally {
      useStore.persist.setOptions({ storage: previousStorage });
    }
  });

  it("replaces and persists the imported project when confirmed", async () => {
    const previousStorage = useStore.persist.getOptions().storage;
    type PersistStorage = NonNullable<typeof previousStorage>;
    const memoryMap = new Map<string, unknown>();
    const memoryStorage: PersistStorage = {
      getItem: (name) =>
        (memoryMap.get(name) as Awaited<
          ReturnType<PersistStorage["getItem"]>
        >) ?? null,
      setItem: (name, value) => {
        // eslint-disable-next-line functional/immutable-data -- in-memory persist storage test double
        memoryMap.set(name, value);
      },
      removeItem: (name) => {
        // eslint-disable-next-line functional/immutable-data -- in-memory persist storage test double
        memoryMap.delete(name);
      },
    };
    useStore.persist.setOptions({ storage: memoryStorage });

    try {
      const existingTemplate = createSpaceTemplate(
        "existing-template",
        createDimensions3D(8, 8, 3),
        "top",
      );
      const existingSpace = SpaceInstanceSchema.parse({
        id: "existing-space",
        templateId: existingTemplate.id,
        name: "Existing drawer",
        count: 1,
        constraints: {},
      });
      useStore.getState().addTemplate(existingTemplate);
      useStore.getState().addSpace(existingSpace);
      useStore.getState().setActiveSpace(existingSpace.id);

      const importedTemplate = createSpaceTemplate(
        "imported-template",
        createDimensions3D(6, 6, 2),
        "top",
      );
      const importedSpace = SpaceInstanceSchema.parse({
        id: "imported-space",
        templateId: importedTemplate.id,
        name: "Imported drawer",
        count: 1,
        constraints: {},
      });
      const sketchJson = serializeSketch({
        spaces: [importedSpace],
        activeSpaceId: importedSpace.id,
        templatesById: { [importedTemplate.id]: importedTemplate },
        constraintsBySpace: {},
      });

      const { unmount } = renderAppHeader();
      uploadFile(screen.getByTestId("import-sketch-input"), sketchJson);

      await waitFor(() =>
        expect(
          screen.getByRole("dialog", { name: "Replace current project?" }),
        ).toBeTruthy(),
      );

      fireEvent.click(screen.getByTestId("confirm-import-sketch"));
      expect(screen.queryByTestId("import-confirm-dialog")).toBeNull();
      expect(useStore.getState().spaces.map((s) => s.id)).toEqual([
        importedSpace.id,
      ]);
      expect(useStore.getState().activeSpaceId).toBe(importedSpace.id);

      unmount();
      useStore.persist.setOptions({ storage: previousStorage });
      useStore.setState(initialState);
      useStore.persist.setOptions({ storage: memoryStorage });
      await useStore.persist.rehydrate();

      expect(useStore.getState().spaces.map((s) => s.id)).toEqual([
        importedSpace.id,
      ]);
      expect(useStore.getState().activeSpaceId).toBe(importedSpace.id);
    } finally {
      useStore.persist.setOptions({ storage: previousStorage });
    }
  });

  it("opens Feedback popover, copies repro JSON, links to GitHub issues, and closes on Escape or outside click", async () => {
    const template = createSpaceTemplate(
      "template-1",
      createDimensions3D(6, 6, 2),
      "top",
    );
    const space = SpaceInstanceSchema.parse({
      id: "space-1",
      templateId: template.id,
      name: "Test drawer",
      count: 1,
      constraints: {},
    });
    useStore.setState({
      spaces: [space],
      activeSpaceId: space.id,
      templatesById: { [template.id]: template },
      constraintsBySpace: {},
    });

    const writeText = mock(async () => {});
    // eslint-disable-next-line functional/immutable-data -- happy-dom does not provide navigator.clipboard by default
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderAppHeader();
    expect(screen.queryByTestId("feedback-popover")).toBeNull();

    fireEvent.click(screen.getByTestId("feedback-trigger"));
    expect(screen.getByTestId("feedback-popover")).toBeTruthy();

    const issueLink = screen.getByTestId("open-github-issue");
    const href = issueLink.getAttribute("href") ?? "";
    expect(
      href.startsWith("https://github.com/mkobit/storagemaxxing/issues/new?"),
    ).toBe(true);
    expect(href).toContain("title=");
    expect(href).toContain("body=");

    fireEvent.click(screen.getByTestId("copy-repro-json"));
    await waitFor(() => {
      expect(screen.getByTestId("copy-repro-json").textContent).toBe("Copied");
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = (
      writeText.mock.calls[0] as unknown as readonly [string]
    )[0];
    const parsed = JSON.parse(copiedText) as {
      readonly spacesCount: number;
      readonly activeSpace: {
        readonly id: string;
        readonly name: string;
      } | null;
      readonly viewport: { readonly width: number; readonly height: number };
      readonly url: string;
      readonly userAgent: string;
    };
    expect(parsed.spacesCount).toBe(1);
    expect(parsed.activeSpace?.id).toBe("space-1");
    expect(parsed.activeSpace?.name).toBe("Test drawer");
    expect(typeof parsed.viewport.width).toBe("number");
    expect(typeof parsed.viewport.height).toBe("number");
    expect(typeof parsed.url).toBe("string");
    expect(typeof parsed.userAgent).toBe("string");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("feedback-popover")).toBeNull();

    fireEvent.click(screen.getByTestId("feedback-trigger"));
    expect(screen.getByTestId("feedback-popover")).toBeTruthy();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByTestId("feedback-popover")).toBeNull();
  });

  it("disables Copy link when there is no active space", () => {
    renderAppHeader();
    const copyButton = screen.getByTestId(
      "copy-share-link",
    ) as HTMLButtonElement;
    expect(copyButton.disabled).toBe(true);
  });

  it("copies a shareable URL encoding the active space and reports status", async () => {
    const template = createSpaceTemplate(
      "template-share",
      createDimensions3D(6, 6, 2),
      "top",
    );
    const constraint = createSpaceConstraint("gridfinity-1x1x2", 2, 3, 5);
    const space = SpaceInstanceSchema.parse({
      id: "space-share",
      templateId: template.id,
      name: "Shareable drawer",
      count: 1,
      constraints: { "gridfinity-1x1x2": constraint },
    });
    useStore.setState({
      spaces: [space],
      activeSpaceId: space.id,
      templatesById: { [template.id]: template },
      constraintsBySpace: { [template.id]: [constraint] },
    });

    const writeText = mock(async () => {});
    // eslint-disable-next-line functional/immutable-data -- happy-dom does not provide navigator.clipboard by default
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderAppHeader();
    const copyButton = screen.getByTestId(
      "copy-share-link",
    ) as HTMLButtonElement;
    expect(copyButton.disabled).toBe(false);

    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(screen.getByTestId("copy-share-status").textContent).toBe(
        "Copied",
      );
    });
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedUrl = (
      writeText.mock.calls[0] as unknown as readonly [string]
    )[0];
    const parsed = parseSketchFromUrl(copiedUrl);
    expect(parsed?.activeSpaceId).toBe(space.id);
    expect(parsed?.spaces.map((s) => s.name)).toEqual(["Shareable drawer"]);
  });

  it("reports Copy failed when clipboard write rejects", async () => {
    const template = createSpaceTemplate(
      "template-fail",
      createDimensions3D(6, 6, 2),
      "top",
    );
    const space = SpaceInstanceSchema.parse({
      id: "space-fail",
      templateId: template.id,
      name: "Fail drawer",
      count: 1,
      constraints: {},
    });
    useStore.setState({
      spaces: [space],
      activeSpaceId: space.id,
      templatesById: { [template.id]: template },
      constraintsBySpace: {},
    });

    const writeText = mock(async () => {
      throw new Error("Clipboard denied");
    });
    // eslint-disable-next-line functional/immutable-data -- happy-dom does not provide navigator.clipboard by default
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    renderAppHeader();
    fireEvent.click(screen.getByTestId("copy-share-link"));

    await waitFor(() => {
      expect(screen.getByTestId("copy-share-status").textContent).toBe(
        "Copy failed",
      );
    });
  });
});
