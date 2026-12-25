import { describe, it, expect, beforeEach, mock } from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { render, screen, fireEvent } from "@testing-library/react";
import { CreateSpaceFormPanel } from "./CreateSpaceFormPanel";
import { useStore } from "@storagemaxxing/store/useStore";
import { GOLDEN_PATH_STARTER_BIN_IDS } from "@storagemaxxing/catalog/goldenPath";

const openDialog = () => {
  const trigger = screen.queryByTestId("create-space-open");
  if (trigger) {
    fireEvent.click(trigger);
  }
};

const fillAndSubmit = (fields: {
  readonly name?: string;
  readonly system?: string;
  readonly width?: string;
  readonly depth?: string;
  readonly height?: string;
  readonly backClearance?: string;
}) => {
  openDialog();
  if (fields.name !== undefined) {
    fireEvent.change(screen.getByTestId("create-space-name"), {
      target: { value: fields.name },
    });
  }
  if (fields.system !== undefined) {
    fireEvent.change(screen.getByTestId("create-space-system"), {
      target: { value: fields.system },
    });
  }
  if (fields.width !== undefined) {
    fireEvent.change(screen.getByTestId("create-space-columns"), {
      target: { value: fields.width },
    });
  }
  if (fields.depth !== undefined) {
    fireEvent.change(screen.getByTestId("create-space-rows"), {
      target: { value: fields.depth },
    });
  }
  if (fields.height !== undefined) {
    fireEvent.change(screen.getByTestId("create-space-depth"), {
      target: { value: fields.height },
    });
  }
  if (fields.backClearance !== undefined) {
    fireEvent.change(screen.getByTestId("create-space-back-clearance"), {
      target: { value: fields.backClearance },
    });
  }
  fireEvent.click(screen.getByTestId("create-space-submit"));
};

describe("CreateSpaceFormPanel", () => {
  beforeEach(() => {
    useStore.setState({
      spaces: [],
      activeSpaceId: null,
      templatesById: {},
      constraintsBySpace: {},
    });
  });

  it("creates a template and space sized to the entered fractional inch dimensions and optional back clearance, makes it active, and closes the dialog", () => {
    render(<CreateSpaceFormPanel />);

    fillAndSubmit({
      name: "My drawer",
      system: "gridfinity",
      width: "15 3/4",
      depth: "18.5",
      height: "2 1/2",
      backClearance: "1 1/4",
    });

    const { spaces, activeSpaceId, templatesById } = useStore.getState();
    expect(spaces.length).toBe(1);
    expect(activeSpaceId).toEqual(spaces[0].id);
    const template = templatesById[spaces[0].templateId];
    expect(template.w).toBe(15.75);
    expect(template.l).toBe(18.5);
    expect(template.h).toBe(2.5);
    expect(template.backClearance).toBe(1.25);
    expect(spaces[0].constraints).toEqual({});

    expect(screen.queryByTestId("create-space-form")).toBeNull();
  });

  it("omits backClearance on template when Back clearance (in) is left blank", () => {
    render(<CreateSpaceFormPanel />);

    fillAndSubmit({
      name: "My drawer",
      system: "gridfinity",
      width: "12",
      depth: "10",
      height: "3",
    });

    const { spaces, templatesById } = useStore.getState();
    expect(spaces.length).toBe(1);
    expect(templatesById[spaces[0].templateId].backClearance).toBeUndefined();
  });

  it("shows an inline error and adds nothing to the store when depth is non-numeric", () => {
    render(<CreateSpaceFormPanel />);

    fillAndSubmit({
      name: "My drawer",
      system: "gridfinity",
      width: "5",
      depth: "abc",
      height: "2",
    });

    expect(useStore.getState().spaces.length).toBe(0);
    expect(useStore.getState().activeSpaceId).toBeNull();
    expect(screen.getByTestId("create-space-error")).toBeTruthy();
    expect(screen.getByTestId("create-space-form")).toBeTruthy();
  });

  it("shows an inline error and adds nothing to the store when name is blank", () => {
    render(<CreateSpaceFormPanel />);

    fillAndSubmit({
      name: "",
      system: "gridfinity",
      width: "5",
      depth: "4",
      height: "2",
    });

    expect(useStore.getState().spaces.length).toBe(0);
    expect(screen.getByTestId("create-space-error")).toBeTruthy();
    expect(screen.getByTestId("create-space-form")).toBeTruthy();
  });

  it("does not offer unsupported custom storage system", () => {
    render(<CreateSpaceFormPanel />);
    openDialog();

    const select = screen.getByTestId(
      "create-space-system",
    ) as HTMLSelectElement;
    const optionValues = Array.from(select.options).map((o) => o.value);
    expect(optionValues).not.toContain("custom");
    expect(optionValues).toEqual([
      "",
      "schaller",
      "gridfinity",
      "akromils",
      "opengrid",
    ]);
  });

  it("closes the dialog when Cancel is clicked", () => {
    render(<CreateSpaceFormPanel />);
    openDialog();
    expect(screen.getByTestId("create-space-form")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByTestId("create-space-form")).toBeNull();
  });

  it("closes the dialog when close event fires", () => {
    render(<CreateSpaceFormPanel />);
    openDialog();
    expect(screen.getByTestId("create-space-form")).toBeTruthy();

    fireEvent(screen.getByRole("dialog"), new Event("close"));
    expect(screen.queryByTestId("create-space-form")).toBeNull();
  });

  it("closes the dialog when close button is clicked", () => {
    render(<CreateSpaceFormPanel />);
    openDialog();
    expect(screen.getByTestId("create-space-form")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(screen.queryByTestId("create-space-form")).toBeNull();
  });

  it("renders accessible modal dialog with inch labels and aria attributes", () => {
    render(<CreateSpaceFormPanel />);
    openDialog();

    const dialog = screen.getByRole("dialog", { name: "Create space" });
    expect(dialog.tagName).toBe("DIALOG");
    expect(dialog.hasAttribute("open")).toBe(true);
    expect(dialog.getAttribute("aria-labelledby")).toBeTruthy();
    expect(screen.getByLabelText("Space name")).toBeTruthy();
    expect(screen.getByLabelText("Storage system")).toBeTruthy();
    expect(screen.getByLabelText("Width (in)")).toBeTruthy();
    expect(screen.getByLabelText("Depth (in)")).toBeTruthy();
    expect(screen.getByLabelText("Height (in)")).toBeTruthy();
    expect(screen.getByLabelText("Back clearance (in)")).toBeTruthy();
    expect(
      screen.getByRole("group", { name: "Quick start preset" }),
    ).toBeTruthy();
  });

  it("populates dimensions and system when a sample preset is selected and creates a packed starter space on submit", () => {
    render(<CreateSpaceFormPanel />);
    openDialog();

    const customRadio = screen.getByTestId(
      "create-space-preset-custom",
    ) as HTMLInputElement;
    expect(customRadio.checked).toBe(true);

    fireEvent.click(screen.getByTestId("create-space-preset-ikea-alex"));

    expect(
      (screen.getByTestId("create-space-name") as HTMLInputElement).value,
    ).toBe("IKEA Alex");
    expect(
      (screen.getByTestId("create-space-system") as HTMLSelectElement).value,
    ).toBe("gridfinity");
    expect(
      (screen.getByTestId("create-space-columns") as HTMLInputElement).value,
    ).toBe("11 1/2");
    expect(
      (screen.getByTestId("create-space-rows") as HTMLInputElement).value,
    ).toBe("20 1/2");
    expect(
      (screen.getByTestId("create-space-depth") as HTMLInputElement).value,
    ).toBe("2 3/4");
    expect(useStore.getState().spaces.length).toBe(0);

    fireEvent.click(screen.getByTestId("create-space-submit"));

    const { spaces, activeSpaceId, templatesById } = useStore.getState();
    expect(spaces.length).toBe(1);
    expect(activeSpaceId).toEqual(spaces[0].id);
    expect(spaces[0].name).toBe("IKEA Alex");
    expect(spaces[0].system).toBe("gridfinity");
    expect(Object.keys(spaces[0].constraints)).toEqual([
      ...GOLDEN_PATH_STARTER_BIN_IDS,
    ]);
    const template = templatesById[spaces[0].templateId];
    expect(template.w).toBe(11.5);
    expect(template.l).toBe(20.5);
    expect(template.h).toBe(2.75);
    expect(screen.queryByTestId("create-space-form")).toBeNull();
  });

  it("supports Packout Deep preset and clears starter bins when switching back to Custom or changing system", () => {
    render(<CreateSpaceFormPanel />);
    openDialog();

    fireEvent.click(screen.getByTestId("create-space-preset-packout-deep"));
    expect(
      (screen.getByTestId("create-space-name") as HTMLInputElement).value,
    ).toBe("Packout Deep");
    expect(
      (screen.getByTestId("create-space-columns") as HTMLInputElement).value,
    ).toBe("16 1/4");

    fireEvent.click(screen.getByTestId("create-space-preset-custom"));
    expect(
      (screen.getByTestId("create-space-name") as HTMLInputElement).value,
    ).toBe("");
    expect(
      (screen.getByTestId("create-space-columns") as HTMLInputElement).value,
    ).toBe("");

    fireEvent.click(screen.getByTestId("create-space-preset-packout-deep"));
    fireEvent.change(screen.getByTestId("create-space-system"), {
      target: { value: "schaller" },
    });
    fireEvent.click(screen.getByTestId("create-space-submit"));

    const { spaces } = useStore.getState();
    expect(spaces.length).toBe(1);
    expect(spaces[0].system).toBe("schaller");
    expect(spaces[0].constraints).toEqual({});
  });
});
