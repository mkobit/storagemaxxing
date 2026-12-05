import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  mock,
  spyOn,
} from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { act, fireEvent, render, screen } from "@testing-library/react";
import { BOMPanel } from "../BOMPanel";
import { useStore } from "@storagemaxxing/store/useStore";
import { initialState } from "@storagemaxxing/store/StoreTypes";
import {
  SpaceInstanceSchema,
  SpaceInstanceIdSchema,
} from "@storagemaxxing/assembly/SpaceInstance";
import {
  createSpaceTemplate,
  SpaceTemplateIdSchema,
} from "@storagemaxxing/assembly/SpaceTemplate";
import { createSpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { createPoint3D } from "@storagemaxxing/geometry/Point3D";
import { createPlacedBin } from "@storagemaxxing/assembly/PlacedBin";
import {
  createPackingMetrics,
  createPackingResult,
} from "@storagemaxxing/assembly/PackingResult";
import { binId } from "@storagemaxxing/catalog/bin";
import { BinSpecIdSchema } from "@storagemaxxing/assembly/BaseTypes";

const setupSpaceWithHeuristic = () => {
  const templateId = SpaceTemplateIdSchema.parse("bom-solver-template");
  const spaceId = SpaceInstanceIdSchema.parse("bom-solver-space");
  const template = createSpaceTemplate(
    templateId,
    createDimensions3D(10, 10, 4),
    "top",
  );
  const space = SpaceInstanceSchema.parse({
    id: spaceId,
    name: "BOM Solver Space",
    templateId,
    count: 1,
    constraints: {
      "gridfinity-1x1x1": createSpaceConstraint("gridfinity-1x1x1", 1, 1),
    },
  });

  useStore.getState().addTemplate(template);
  useStore.getState().addSpace(space);
  useStore.getState().setActiveSpace(spaceId);

  return { templateId, spaceId };
};

const createSolverResultWithDifferentQuantities = () => {
  const targetBinId = binId("gridfinity-1x1x2");
  const placed = [
    createPlacedBin(targetBinId, createPoint3D(0, 0, 0)),
    createPlacedBin(targetBinId, createPoint3D(1, 0, 0)),
    createPlacedBin(targetBinId, createPoint3D(2, 0, 0)),
  ];

  return createPackingResult(
    placed,
    createPackingMetrics({ [targetBinId]: 3 }, 0.3, []),
    "valid",
  );
};

describe("BOMPanel", () => {
  // eslint-disable-next-line functional/no-let -- test captures downloaded CSV blobs across clicks without mutating arrays
  let capturedBlobs: readonly Blob[] = [];
  // eslint-disable-next-line functional/no-let -- spy handle initialized in beforeEach and restored in afterEach
  let createObjectUrlSpy: ReturnType<typeof spyOn> | undefined;
  // eslint-disable-next-line functional/no-let -- spy handle initialized in beforeEach and restored in afterEach
  let revokeObjectUrlSpy: ReturnType<typeof spyOn> | undefined;

  beforeEach(() => {
    useStore.setState(initialState);
    capturedBlobs = [];
    createObjectUrlSpy = spyOn(URL, "createObjectURL").mockImplementation(
      (obj: Blob | MediaSource) => {
        if (obj instanceof Blob) {
          capturedBlobs = [...capturedBlobs, obj];
        }
        return "blob:test-bom";
      },
    );
    revokeObjectUrlSpy = spyOn(URL, "revokeObjectURL").mockImplementation(
      () => {},
    );
  });

  afterEach(() => {
    createObjectUrlSpy?.mockRestore();
    revokeObjectUrlSpy?.mockRestore();
  });

  it("matches BOM rows and CSV export to the selected solver layout until a constraint edit invalidates it", async () => {
    const { templateId, spaceId } = setupSpaceWithHeuristic();
    render(<BOMPanel />);

    // Initially uses heuristic packing result: 36x gridfinity-1x1x1
    const initialRow = screen.getByTestId("bom-row-gridfinity-1x1x1");
    expect(initialRow.textContent).toContain("Gridfinity 1x1x1");
    expect(initialRow.textContent).toContain("36");
    expect(screen.queryByTestId("bom-row-gridfinity-1x1x2")).toBeNull();

    // Apply a solver result with different bins/quantities: 3x gridfinity-1x1x2
    const solverPackingResult = createSolverResultWithDifferentQuantities();
    await act(() => {
      useStore.getState().startSolverRun(spaceId, "solver-req-1");
      useStore.getState().handleSolverEvent(
        {
          type: "SOLVE_SPACE_RESULT",
          requestId: "solver-req-1",
          status: "OPTIMAL",
          wallTimeMs: 12,
          packingResult: solverPackingResult,
        },
        spaceId,
      );
    });

    expect(screen.queryByTestId("bom-row-gridfinity-1x1x1")).toBeNull();
    const solverRow = screen.getByTestId("bom-row-gridfinity-1x1x2");
    expect(solverRow.textContent).toContain("GF-112");
    expect(solverRow.textContent).toContain("3");

    fireEvent.click(screen.getByTestId("bom-download-csv"));
    expect(capturedBlobs).toHaveLength(1);
    const solverCsv = await capturedBlobs[0].text();
    expect(solverCsv).toContain('GF-112,"Gridfinity 1x1x2",3,');
    expect(solverCsv).not.toContain("GF-111");

    // Editing a constraint invalidates the solver result and reverts BOM + CSV to heuristic
    await act(() =>
      useStore
        .getState()
        .setConstraintForSpace(
          templateId,
          createSpaceConstraint("gridfinity-1x1x1", 2, 2),
        ),
    );

    expect(screen.queryByTestId("bom-row-gridfinity-1x1x2")).toBeNull();
    const revertedRow = screen.getByTestId("bom-row-gridfinity-1x1x1");
    expect(revertedRow.textContent).toContain("GF-111");
    expect(revertedRow.textContent).toContain("36");

    fireEvent.click(screen.getByTestId("bom-download-csv"));
    expect(capturedBlobs).toHaveLength(2);
    const revertedCsv = await capturedBlobs[1].text();
    expect(revertedCsv).toContain('GF-111,"Gridfinity 1x1x1",36,');
    expect(revertedCsv).not.toContain("GF-112");
  });

  it("syncs hover and click highlight state between BOM rows and the store", async () => {
    setupSpaceWithHeuristic();
    render(<BOMPanel />);

    const targetId = BinSpecIdSchema.parse("gridfinity-1x1x1");
    const row = screen.getByTestId("bom-row-gridfinity-1x1x1");
    const button = screen.getByRole("button", { name: "Gridfinity 1x1x1" });

    expect(row.getAttribute("data-highlighted")).toBeNull();
    expect(button.getAttribute("aria-pressed")).toBe("false");

    fireEvent.mouseEnter(row);
    expect(useStore.getState().hoveredBinId).toBe(targetId);
    expect(row.getAttribute("data-highlighted")).toBe("true");

    fireEvent.mouseLeave(row);
    expect(useStore.getState().hoveredBinId).toBeNull();
    expect(row.getAttribute("data-highlighted")).toBeNull();

    fireEvent.click(row);
    expect(useStore.getState().selectedBinId).toBe(targetId);
    expect(row.getAttribute("data-selected")).toBe("true");
    expect(row.getAttribute("data-highlighted")).toBe("true");
    expect(button.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(button);
    expect(useStore.getState().selectedBinId).toBeNull();
    expect(row.getAttribute("data-selected")).toBeNull();
    expect(button.getAttribute("aria-pressed")).toBe("false");

    await act(() => {
      useStore.getState().setHoveredBinId(targetId);
    });
    expect(row.getAttribute("data-highlighted")).toBe("true");
  });
});
