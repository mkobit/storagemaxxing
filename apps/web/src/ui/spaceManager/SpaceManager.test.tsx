import { beforeEach, describe, expect, it, mock } from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { fireEvent, render, screen } from "@testing-library/react";
import { SpaceManager } from "./SpaceManager";
import { useStore } from "@storagemaxxing/store/useStore";
import {
  SpaceInstanceIdSchema,
  SpaceInstanceSchema,
} from "@storagemaxxing/assembly/SpaceInstance";
import {
  createSpaceTemplate,
  SpaceTemplateIdSchema,
} from "@storagemaxxing/assembly/SpaceTemplate";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";

const templateOneId = SpaceTemplateIdSchema.parse("template-1");
const templateTwoId = SpaceTemplateIdSchema.parse("template-2");
const spaceOneId = SpaceInstanceIdSchema.parse("space-1");
const spaceTwoId = SpaceInstanceIdSchema.parse("space-2");

const templateOne = createSpaceTemplate(
  templateOneId,
  createDimensions3D(12, 12, 3),
  "top",
  { backClearance: 1.5 },
);
const templateTwo = createSpaceTemplate(
  templateTwoId,
  createDimensions3D(8, 8, 2),
  "top",
);

const spaceOne = SpaceInstanceSchema.parse({
  id: spaceOneId,
  templateId: templateOneId,
  name: "First drawer",
  count: 1,
  constraints: {},
});

const spaceTwo = SpaceInstanceSchema.parse({
  id: spaceTwoId,
  templateId: templateTwoId,
  name: "Second drawer",
  count: 2,
  constraints: {},
});

describe("SpaceManager", () => {
  beforeEach(() => {
    useStore.setState({
      spaces: [spaceOne, spaceTwo],
      activeSpaceId: spaceOneId,
      templatesById: {
        [templateOneId]: templateOne,
        [templateTwoId]: templateTwo,
      },
      constraintsBySpace: {},
      solverRunsBySpace: {},
      solverResultsBySpace: {},
      activeSolverRequests: {},
    });
  });

  it("hides count, edit, and delete controls when no spaces exist", () => {
    useStore.setState({ spaces: [], activeSpaceId: null, templatesById: {} });
    render(<SpaceManager />);

    expect(screen.queryByTestId("space-count-input")).toBeNull();
    expect(screen.queryByTestId("edit-space-open")).toBeNull();
    expect(screen.queryByTestId("delete-space-open")).toBeNull();
  });

  it("adjusts active space drawer count via stepper buttons and numeric input", () => {
    render(<SpaceManager />);

    const decrement = screen.getByTestId(
      "space-count-decrement",
    ) as HTMLButtonElement;
    const increment = screen.getByTestId("space-count-increment");
    const input = screen.getByTestId("space-count-input") as HTMLInputElement;

    expect(decrement.disabled).toBe(true);
    expect(input.value).toBe("1");

    fireEvent.click(increment);
    expect(
      useStore.getState().spaces.find((s) => s.id === spaceOneId)?.count,
    ).toBe(2);
    expect(decrement.disabled).toBe(false);

    fireEvent.change(input, { target: { value: "5" } });
    expect(
      useStore.getState().spaces.find((s) => s.id === spaceOneId)?.count,
    ).toBe(5);

    fireEvent.click(decrement);
    expect(
      useStore.getState().spaces.find((s) => s.id === spaceOneId)?.count,
    ).toBe(4);
  });

  it("edits space name, count, and backClearance via EditSpaceDialog", () => {
    render(<SpaceManager />);

    fireEvent.click(screen.getByTestId("edit-space-open"));
    expect(screen.getByTestId("edit-space-dialog")).toBeTruthy();

    const nameInput = screen.getByTestId("edit-space-name") as HTMLInputElement;
    const countInput = screen.getByTestId(
      "edit-space-count",
    ) as HTMLInputElement;
    const clearanceInput = screen.getByTestId(
      "edit-space-back-clearance",
    ) as HTMLInputElement;

    expect(nameInput.value).toBe("First drawer");
    expect(countInput.value).toBe("1");
    expect(clearanceInput.value).toBe("1.5");

    fireEvent.change(nameInput, { target: { value: "Workshop top" } });
    fireEvent.change(countInput, { target: { value: "3" } });
    fireEvent.change(clearanceInput, { target: { value: "2 1/4" } });
    fireEvent.click(screen.getByTestId("edit-space-submit"));

    expect(screen.queryByTestId("edit-space-dialog")).toBeNull();
    const updatedSpace = useStore
      .getState()
      .spaces.find((s) => s.id === spaceOneId);
    expect(updatedSpace?.name).toBe("Workshop top");
    expect(updatedSpace?.count).toBe(3);
    expect(
      useStore.getState().templatesById[templateOneId]?.backClearance,
    ).toBe(2.25);
  });

  it("shows validation error in EditSpaceDialog without mutating store on invalid input", () => {
    render(<SpaceManager />);

    fireEvent.click(screen.getByTestId("edit-space-open"));
    fireEvent.change(screen.getByTestId("edit-space-name"), {
      target: { value: "   " },
    });
    fireEvent.click(screen.getByTestId("edit-space-submit"));

    expect(screen.getByTestId("edit-space-error")).toBeTruthy();
    expect(screen.getByTestId("edit-space-dialog")).toBeTruthy();
    expect(
      useStore.getState().spaces.find((s) => s.id === spaceOneId)?.name,
    ).toBe("First drawer");
  });

  it("confirms and deletes the active space via DeleteSpaceDialog", () => {
    render(<SpaceManager />);

    fireEvent.click(screen.getByTestId("delete-space-open"));
    expect(screen.getByTestId("delete-space-dialog")).toBeTruthy();

    fireEvent.click(screen.getByTestId("delete-space-cancel"));
    expect(screen.queryByTestId("delete-space-dialog")).toBeNull();
    expect(useStore.getState().spaces.length).toBe(2);

    fireEvent.click(screen.getByTestId("delete-space-open"));
    fireEvent.click(screen.getByTestId("delete-space-confirm"));

    expect(screen.queryByTestId("delete-space-dialog")).toBeNull();
    expect(useStore.getState().spaces.map((s) => s.id)).toEqual([spaceTwoId]);
    expect(useStore.getState().activeSpaceId).toBe(spaceTwoId);
  });
});
