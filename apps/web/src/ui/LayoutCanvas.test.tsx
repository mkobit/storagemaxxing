import { describe, it, expect, beforeEach, mock } from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { act, render, screen, fireEvent } from "@testing-library/react";
import {
  LayoutCanvas,
  drawSpaceBounds,
  formatRulerDimension,
  LayoutTransform,
} from "./LayoutCanvas";
import { ThemeProvider } from "./theme/ThemeProvider";
import { BOMPanel } from "./BOMPanel";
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
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { createSpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import { createRect2D } from "@storagemaxxing/geometry/Rect2D";
import { createPoint2D } from "@storagemaxxing/geometry/Point2D";
import { createDimensions2D } from "@storagemaxxing/geometry/Dimensions2D";
import { createPoint3D } from "@storagemaxxing/geometry/Point3D";
import { createPlacedBin } from "@storagemaxxing/assembly/PlacedBin";
import {
  createConstraintFailure,
  createHeightOverflowFailure,
  createPackingMetrics,
  createPackingResult,
  createWeightOverflowFailure,
} from "@storagemaxxing/assembly/PackingResult";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { binId } from "@storagemaxxing/catalog/bin";

type MockCanvasContext = {
  readonly clearRect: ReturnType<typeof mock>;
  readonly fillRect: ReturnType<typeof mock>;
  readonly strokeRect: ReturnType<typeof mock>;
  readonly setLineDash: ReturnType<typeof mock>;
  readonly save: ReturnType<typeof mock>;
  readonly restore: ReturnType<typeof mock>;
  readonly beginPath: ReturnType<typeof mock>;
  readonly closePath: ReturnType<typeof mock>;
  readonly rect: ReturnType<typeof mock>;
  readonly clip: ReturnType<typeof mock>;
  readonly moveTo: ReturnType<typeof mock>;
  readonly lineTo: ReturnType<typeof mock>;
  readonly stroke: ReturnType<typeof mock>;
  readonly fillText: ReturnType<typeof mock>;
  readonly measureText: ReturnType<typeof mock>;
  readonly translate: ReturnType<typeof mock>;
  readonly rotate: ReturnType<typeof mock>;
  readonly setTransform: ReturnType<typeof mock>;
  readonly fillStyle: string;
  readonly strokeStyle: string;
  readonly lineWidth: number;
  readonly font: string;
  readonly textAlign: string;
  readonly textBaseline: string;
};

const createMockContext = (): MockCanvasContext => ({
  clearRect: mock(),
  fillRect: mock(),
  strokeRect: mock(),
  setLineDash: mock(),
  save: mock(),
  restore: mock(),
  beginPath: mock(),
  closePath: mock(),
  rect: mock(),
  clip: mock(),
  moveTo: mock(),
  lineTo: mock(),
  stroke: mock(),
  fillText: mock(),
  measureText: mock((text: string) => ({ width: text.length * 6 })),
  translate: mock(),
  rotate: mock(),
  setTransform: mock(),
  fillStyle: "",
  strokeStyle: "",
  lineWidth: 1,
  font: "",
  textAlign: "",
  textBaseline: "",
});

describe("LayoutCanvas", () => {
  const activeContext = createMockContext();

  beforeEach(() => {
    useStore.setState(initialState);
    activeContext.clearRect.mockClear();
    activeContext.fillRect.mockClear();
    activeContext.strokeRect.mockClear();
    activeContext.setLineDash.mockClear();
    activeContext.save.mockClear();
    activeContext.restore.mockClear();
    activeContext.beginPath.mockClear();
    activeContext.closePath.mockClear();
    activeContext.rect.mockClear();
    activeContext.clip.mockClear();
    activeContext.moveTo.mockClear();
    activeContext.lineTo.mockClear();
    activeContext.stroke.mockClear();
    activeContext.fillText.mockClear();
    activeContext.measureText.mockClear();
    activeContext.translate.mockClear();
    activeContext.rotate.mockClear();
    activeContext.setTransform.mockClear();

    // eslint-disable-next-line functional/immutable-data -- mock getContext for Happy DOM canvas testing
    HTMLCanvasElement.prototype.getContext = mock((contextId: string) => {
      if (contextId === "2d") {
        return activeContext as unknown as CanvasRenderingContext2D;
      }
      return null;
    }) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  });

  const renderLayoutCanvas = () =>
    render(<LayoutCanvas />, { wrapper: ThemeProvider });

  const setUpSolverSpace = () => {
    const spaceId = SpaceInstanceIdSchema.parse("solver-space");
    const templateId = SpaceTemplateIdSchema.parse("solver-template");
    useStore.setState({
      activeSpaceId: spaceId,
      spaces: [
        SpaceInstanceSchema.parse({
          id: spaceId,
          templateId,
          name: "Solver space",
          count: 1,
          constraints: {},
        }),
      ],
      templatesById: {
        [templateId]: createSpaceTemplate(
          templateId,
          createDimensions3D(10, 10, 4),
          "top",
        ),
      },
    });
    return spaceId;
  };

  it("announces solver progress while retaining the preview and viewport controls", async () => {
    const spaceId = setUpSolverSpace();
    renderLayoutCanvas();

    await act(() => useStore.getState().startSolverRun(spaceId, "pending"));

    expect(screen.getByRole("status").textContent).toContain("Solving layout");
    expect(
      screen.getByTestId("layout-viewport").getAttribute("aria-busy"),
    ).toBe("true");
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "valid",
    );
    fireEvent.click(screen.getByTestId("viewport-zoom-in"));
    expect(activeContext.clearRect).toHaveBeenCalled();
  });

  it.each(["OPTIMAL", "FEASIBLE"] as const)(
    "draws asynchronous %s placements and restores the preview when cleared",
    async (status) => {
      const spaceId = setUpSolverSpace();
      renderLayoutCanvas();
      await act(() =>
        useStore.getState().startSolverRun(spaceId, "async-result"),
      );
      expect(activeContext.fillRect).not.toHaveBeenCalled();

      await act(async () => {
        await Promise.resolve();
        useStore.getState().handleSolverEvent({
          type: "SOLVE_SPACE_RESULT",
          requestId: "async-result",
          status,
          wallTimeMs: 42,
          packingResult: createPackingResult(
            [createPlacedBin("gridfinity-1x1x1", createPoint3D(2, 0, 3))],
            createPackingMetrics({ "gridfinity-1x1x1": 1 }, 0.03, []),
            "partial",
          ),
        });
      });

      expect(screen.getByRole("status").textContent).toContain(
        status === "OPTIMAL" ? "Layout solved" : "Feasible layout found",
      );
      expect(screen.getByRole("status").textContent).toContain("42 ms");
      expect(
        screen.getByTestId("layout-viewport").getAttribute("aria-busy"),
      ).toBe("false");
      expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
        "partial",
      );
      // A 10in square fits at 56px/in with offsets (120, 20).
      expect(
        activeContext.fillRect.mock.calls.some(
          (call: readonly unknown[]) => call[0] === 232 && call[1] === 188,
        ),
      ).toBe(true);

      activeContext.fillRect.mockClear();
      fireEvent.click(screen.getByRole("button", { name: "Use preview" }));
      expect(useStore.getState().solverRunsBySpace[spaceId]).toBeUndefined();
      expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
        "valid",
      );
      expect(activeContext.fillRect).not.toHaveBeenCalled();
      expect(screen.queryByRole("status")).toBeNull();
    },
  );

  it("renders infeasible results as invalid with an explanation", async () => {
    const spaceId = setUpSolverSpace();
    renderLayoutCanvas();
    await act(() => useStore.getState().startSolverRun(spaceId, "infeasible"));

    await act(async () => {
      useStore.getState().handleSolverEvent({
        type: "SOLVE_SPACE_RESULT",
        requestId: "infeasible",
        status: "INFEASIBLE",
        wallTimeMs: 8,
      });
    });

    expect(screen.getByRole("status").textContent).toContain(
      "No feasible layout found",
    );
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "invalid",
    );
    expect(
      screen.getByTestId("layout-viewport").getAttribute("aria-busy"),
    ).toBe("false");
  });

  it("announces solver failures and dismisses them through the store action", async () => {
    const spaceId = setUpSolverSpace();
    renderLayoutCanvas();
    await act(() => useStore.getState().startSolverRun(spaceId, "failed"));

    await act(async () => {
      useStore.getState().handleSolverEvent({
        type: "SOLVE_SPACE_RESULT",
        requestId: "failed",
        status: "UNKNOWN",
        wallTimeMs: 5,
        errorMessage: "Solver timed out",
      });
    });

    expect(screen.getByRole("alert").textContent).toContain("Solver timed out");
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "valid",
    );
    expect(
      screen.getByTestId("layout-viewport").getAttribute("aria-busy"),
    ).toBe("false");
    fireEvent.click(
      screen.getByRole("button", { name: "Dismiss solver error" }),
    );
    expect(useStore.getState().solverRunsBySpace[spaceId]).toBeUndefined();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps progress scoped to the active space and ignores superseded responses", async () => {
    const spaceId = setUpSolverSpace();
    renderLayoutCanvas();
    await act(() => {
      useStore.getState().startSolverRun(spaceId, "old");
      useStore.getState().startSolverRun(spaceId, "new");
      useStore.getState().handleSolverEvent({
        type: "SOLVE_SPACE_RESULT",
        requestId: "old",
        status: "INFEASIBLE",
        wallTimeMs: 8,
      });
    });
    expect(screen.getByRole("status").textContent).toContain("Solving layout");
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "valid",
    );

    await act(() => useStore.getState().setActiveSpace(null));
    expect(screen.queryByRole("status")).toBeNull();
    await act(() => useStore.getState().setActiveSpace(spaceId));
    expect(screen.getByRole("status").textContent).toContain("Solving layout");
  });

  it("removes completed solver feedback when edited constraints invalidate the result", async () => {
    const spaceId = setUpSolverSpace();
    const templateId = useStore.getState().spaces[0].templateId;
    renderLayoutCanvas();
    await act(() => {
      useStore.getState().startSolverRun(spaceId, "edited");
      useStore.getState().handleSolverEvent({
        type: "SOLVE_SPACE_RESULT",
        requestId: "edited",
        status: "INFEASIBLE",
        wallTimeMs: 8,
      });
    });
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "invalid",
    );

    await act(() =>
      useStore
        .getState()
        .setConstraintForSpace(
          templateId,
          createSpaceConstraint("gridfinity-1x1x1", 1, 0),
        ),
    );

    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "valid",
    );
    expect(activeContext.fillRect).toHaveBeenCalled();
  });

  it("renders an onboarding card when no active space is selected", () => {
    renderLayoutCanvas();
    expect(screen.getByTestId("empty-state-onboarding")).toBeTruthy();
    expect(screen.getByTestId("empty-state-create-space").textContent).toBe(
      "+ Create your first space",
    );
    expect(screen.getByTestId("empty-state-try-sample").textContent).toBe(
      "Try sample drawer",
    );
  });

  it("loads a valid packed sample drawer in one click from the empty state", () => {
    renderLayoutCanvas();
    fireEvent.click(screen.getByTestId("empty-state-try-sample"));

    expect(useStore.getState().spaces).toHaveLength(1);
    expect(useStore.getState().activeSpaceId).toBeTruthy();
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "valid",
    );
    expect(activeContext.fillRect).toHaveBeenCalled();
  });

  it("opens CreateSpaceDialog when clicking + Create your first space", () => {
    renderLayoutCanvas();
    fireEvent.click(screen.getByTestId("empty-state-create-space"));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Create space" })).toBeTruthy();
  });

  it("renders an error when active space references a missing template", () => {
    const spaceId = SpaceInstanceIdSchema.parse("test-space");
    const missingTemplateId = SpaceTemplateIdSchema.parse("missing-template");
    useStore.setState({
      activeSpaceId: spaceId,
      spaces: [
        SpaceInstanceSchema.parse({
          id: spaceId,
          templateId: missingTemplateId,
          name: "Test Space",
          count: 1,
          constraints: {},
        }),
      ],
      templatesById: {},
    });

    renderLayoutCanvas();
    expect(screen.getByTestId("layout-error-missing-template")).toBeTruthy();
  });

  it("visually distinguishes accessory footprints from bin footprints when both are placed", () => {
    const templateId = SpaceTemplateIdSchema.parse("grid-template");
    const spaceId = SpaceInstanceIdSchema.parse("grid-space");
    const template = createSpaceTemplate(
      templateId,
      createDimensions3D(6, 6, 2),
      "top",
    );

    // One bin constraint and one accessory constraint
    const binConstraint = {
      ...createSpaceConstraint("gridfinity-1x1x1", 1, 0),
      color: "#2563eb",
    };
    const accessoryConstraint = {
      ...createSpaceConstraint("gridfinity-hook-1x1", 1, 0),
      color: "#d97706",
    };

    const space = SpaceInstanceSchema.parse({
      id: spaceId,
      templateId,
      name: "Mixed space",
      count: 1,
      constraints: {
        "gridfinity-1x1x1": binConstraint,
        "gridfinity-hook-1x1": accessoryConstraint,
      },
    });

    useStore.setState({
      activeSpaceId: spaceId,
      spaces: [space],
      templatesById: { [templateId]: template },
    });

    renderLayoutCanvas();

    // Space bounds uses setLineDash([4, 2]) and resets with setLineDash([])
    // Placed accessory uses setLineDash([4, 2]) and resets with setLineDash([])
    // Standard bins use solid stroke without setting dashed border
    const dashCalls = activeContext.setLineDash.mock.calls;
    const accessoryDashes = dashCalls.filter(
      (call: readonly unknown[]) =>
        Array.isArray(call[0]) &&
        call[0].length === 2 &&
        call[0][0] === 4 &&
        call[0][1] === 2,
    );
    // At least 2 dashed stroke configurations: 1 for space bounds, 1 for accessory
    expect(accessoryDashes.length).toBeGreaterThanOrEqual(2);

    // Accessory clipping and diagonal hatch lines are drawn
    expect(activeContext.clip.mock.calls.length).toBeGreaterThanOrEqual(1);
    expect(activeContext.moveTo.mock.calls.length).toBeGreaterThan(0);
    expect(activeContext.lineTo.mock.calls.length).toBeGreaterThan(0);

    // Both bin and accessory footprints are filled and stroked
    expect(activeContext.fillRect.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(activeContext.strokeRect.mock.calls.length).toBeGreaterThanOrEqual(
      2,
    );
  });

  it("draws reach clearance shaded band, dashed divider, and label when backClearance is defined", () => {
    const template = createSpaceTemplate(
      "test-template",
      createDimensions3D(10, 20, 4),
      "top",
      { backClearance: 4 },
    );
    const transform: LayoutTransform = {
      fit: {
        scale: 10,
        offsetX: 20,
        offsetY: 20,
      },
      bounds: createRect2D(createPoint2D(0, 0), createDimensions2D(10, 20)),
    };

    drawSpaceBounds(
      activeContext as unknown as CanvasRenderingContext2D,
      template,
      transform,
    );

    // Total space outline is stroked with dashed line
    expect(activeContext.strokeRect).toHaveBeenCalledWith(20, 20, 100, 200);

    // Reach clearance shaded band is filled at usable depth (16 * 10 + 20 = 180)
    expect(activeContext.fillRect).toHaveBeenCalledWith(20, 180, 100, 40);

    // Divider line is drawn
    expect(activeContext.moveTo).toHaveBeenCalledWith(20, 180);
    expect(activeContext.lineTo).toHaveBeenCalledWith(120, 180);

    // Label with clearance and usable depth is rendered
    expect(activeContext.fillText).toHaveBeenCalledWith(
      "4.0in reach clearance (usable depth 16.0in)",
      28,
      200,
    );
  });

  it("renders dedicated viewport controls in the layout container", () => {
    renderLayoutCanvas();
    expect(screen.getByTestId("layout-canvas-container")).toBeTruthy();
    expect(screen.getByTestId("toolbar")).toBeTruthy();
    expect(screen.getByTestId("mode-select")).toBeTruthy();
    expect(screen.getByTestId("mode-pan")).toBeTruthy();
    expect(screen.getByTestId("viewport-zoom-in")).toBeTruthy();
    expect(screen.getByTestId("viewport-zoom-out")).toBeTruthy();
    expect(screen.getByTestId("viewport-fit")).toBeTruthy();
    expect(screen.getByTestId("wireframe-toggle")).toBeTruthy();
  });

  it("exposes the scrollable layout viewport as a keyboard-focusable region", () => {
    renderLayoutCanvas();
    const viewport = screen.getByTestId("layout-viewport");
    expect(viewport.getAttribute("role")).toBe("region");
    expect(viewport.getAttribute("aria-label")).toBe("Layout viewport");
    expect(viewport.tabIndex).toBe(0);
  });

  it("toggles wireframe preview mode and updates aria-pressed", () => {
    const spaceId = SpaceInstanceIdSchema.parse("grid-space");
    const templateId = SpaceTemplateIdSchema.parse("grid-template");
    const template = createSpaceTemplate(
      templateId,
      createDimensions3D(6, 6, 2),
      "top",
    );
    useStore.setState({
      activeSpaceId: spaceId,
      spaces: [
        SpaceInstanceSchema.parse({
          id: spaceId,
          templateId,
          name: "Test Space",
          count: 1,
          constraints: {},
        }),
      ],
      templatesById: { [templateId]: template },
    });

    renderLayoutCanvas();
    const toggle = screen.getByTestId("wireframe-toggle");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("handles zoom and fit controls interaction", () => {
    const spaceId = SpaceInstanceIdSchema.parse("grid-space");
    const templateId = SpaceTemplateIdSchema.parse("grid-template");
    const template = createSpaceTemplate(
      templateId,
      createDimensions3D(6, 6, 2),
      "top",
    );
    useStore.setState({
      activeSpaceId: spaceId,
      spaces: [
        SpaceInstanceSchema.parse({
          id: spaceId,
          templateId,
          name: "Test Space",
          count: 1,
          constraints: {},
        }),
      ],
      templatesById: { [templateId]: template },
    });

    renderLayoutCanvas();
    const zoomIn = screen.getByTestId("viewport-zoom-in");
    const zoomOut = screen.getByTestId("viewport-zoom-out");
    const fit = screen.getByTestId("viewport-fit");

    fireEvent.click(zoomIn);
    fireEvent.click(zoomOut);
    fireEvent.click(fit);
    expect(screen.getByTestId("toolbar")).toBeTruthy();
    expect(activeContext.clearRect).toHaveBeenCalled();
  });

  it("supports pan dragging when pan mode is active", () => {
    const spaceId = SpaceInstanceIdSchema.parse("grid-space");
    const templateId = SpaceTemplateIdSchema.parse("grid-template");
    const template = createSpaceTemplate(
      templateId,
      createDimensions3D(6, 6, 2),
      "top",
    );
    useStore.setState({
      activeSpaceId: spaceId,
      mode: "pan",
      spaces: [
        SpaceInstanceSchema.parse({
          id: spaceId,
          templateId,
          name: "Test Space",
          count: 1,
          constraints: {},
        }),
      ],
      templatesById: { [templateId]: template },
    });

    const { container } = renderLayoutCanvas();
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    if (!canvas) return;

    fireEvent.mouseDown(canvas, { clientX: 100, clientY: 100 });
    fireEvent.mouseMove(canvas, { clientX: 120, clientY: 130 });
    fireEvent.mouseUp(canvas);
  });

  it("does not render packing failures banner when result has no failures", () => {
    const spaceId = setUpSolverSpace();
    const templateId = useStore.getState().spaces[0].templateId;
    useStore
      .getState()
      .setConstraintForSpace(
        templateId,
        createSpaceConstraint("gridfinity-1x1x2", 1, 0),
      );

    renderLayoutCanvas();
    expect(screen.getByTestId("layout-validity-badge").textContent).toBe(
      "valid",
    );
    expect(screen.queryByTestId("packing-failures-banner")).toBeNull();
    expect(spaceId).toBeTruthy();
  });

  it("renders human-readable failure messages for partial results", async () => {
    const spaceId = setUpSolverSpace();
    const binName = findBinById(ALL_BINS, binId("gridfinity-1x1x2"))?.name;
    expect(binName).toBeTruthy();

    renderLayoutCanvas();
    await act(() => useStore.getState().startSolverRun(spaceId, "partial-run"));
    await act(async () => {
      useStore.getState().handleSolverEvent({
        type: "SOLVE_SPACE_RESULT",
        requestId: "partial-run",
        status: "OPTIMAL",
        wallTimeMs: 12,
        packingResult: createPackingResult(
          [],
          createPackingMetrics({}, 0.25, [
            createConstraintFailure("gridfinity-1x1x2", "softMin", 6, 4),
          ]),
          "partial",
        ),
      });
    });

    const banner = screen.getByTestId("packing-failures-banner");
    expect(banner.textContent).toContain("Partial layout");
    expect(banner.textContent).toContain(
      `${binName}: target 6, placed 4 (soft minimum)`,
    );
  });

  it("renders human-readable failure messages for invalid results", async () => {
    const spaceId = setUpSolverSpace();
    const binName = findBinById(ALL_BINS, binId("gridfinity-1x1x2"))?.name;
    expect(binName).toBeTruthy();

    renderLayoutCanvas();
    await act(() => useStore.getState().startSolverRun(spaceId, "invalid-run"));
    await act(async () => {
      useStore.getState().handleSolverEvent({
        type: "SOLVE_SPACE_RESULT",
        requestId: "invalid-run",
        status: "FEASIBLE",
        wallTimeMs: 15,
        packingResult: createPackingResult(
          [],
          createPackingMetrics({}, 0.1, [
            createConstraintFailure("gridfinity-1x1x2", "hardMin", 3, 1),
            createHeightOverflowFailure("unknown-bin-id", 5, 4),
            createWeightOverflowFailure(10, 12),
          ]),
          "invalid",
        ),
      });
    });

    const banner = screen.getByTestId("packing-failures-banner");
    expect(banner.textContent).toContain("Layout constraints not met");
    expect(banner.textContent).toContain(
      `${binName}: required 3, placed 1 (hard minimum)`,
    );
    expect(banner.textContent).toContain(
      "unknown-bin-id: height 5 in exceeds space height 4 in",
    );
    expect(banner.textContent).toContain(
      "Total weight 12 lbs exceeds max weight 10 lbs",
    );
  });

  it("resizes canvas via ResizeObserver and scales backing store by devicePixelRatio", async () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const originalDpr = window.devicePixelRatio;
    type ResizeEntry = {
      readonly contentRect: {
        readonly width: number;
        readonly height: number;
      };
    };
    type ResizeCallback = (entries: readonly ResizeEntry[]) => void;
    const registerObserver = mock((callback: ResizeCallback) => {
      void callback;
    });

    class MockResizeObserver {
      constructor(callback: ResizeCallback) {
        registerObserver(callback);
      }
      observe() {}
      disconnect() {}
    }

    /* eslint-disable functional/immutable-data -- mock ResizeObserver and DPR for Happy DOM test */
    globalThis.ResizeObserver =
      MockResizeObserver as unknown as typeof ResizeObserver;
    Object.defineProperty(window, "devicePixelRatio", {
      value: 2,
      configurable: true,
    });
    /* eslint-enable functional/immutable-data -- restore ESLint rule after global mock */

    try {
      setUpSolverSpace();
      const { container } = renderLayoutCanvas();
      const canvas = container.querySelector("canvas");
      expect(canvas).toBeTruthy();
      if (!canvas) return;

      expect(registerObserver).toHaveBeenCalledTimes(1);
      const callback = registerObserver.mock.calls[0]?.[0];
      expect(callback).toBeTruthy();
      if (!callback) return;

      await act(async () => {
        callback([{ contentRect: { width: 500, height: 400 } }]);
      });

      expect(canvas.width).toBe(1000);
      expect(canvas.height).toBe(800);
      expect(activeContext.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    } finally {
      /* eslint-disable functional/immutable-data -- restore mocked globals */
      globalThis.ResizeObserver = originalResizeObserver;
      Object.defineProperty(window, "devicePixelRatio", {
        value: originalDpr,
        configurable: true,
      });
      /* eslint-enable functional/immutable-data -- restore ESLint rule after cleanup */
    }
  });

  it("zooms around cursor position on wheel events", async () => {
    const spaceId = setUpSolverSpace();
    const templateId = useStore.getState().spaces[0].templateId;
    useStore
      .getState()
      .setConstraintForSpace(
        templateId,
        createSpaceConstraint("gridfinity-1x1x1", 1, 0),
      );

    const { container } = renderLayoutCanvas();
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    if (!canvas) return;

    /* eslint-disable functional/immutable-data -- mock getBoundingClientRect for wheel coordinate test */
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;
    /* eslint-enable functional/immutable-data -- restore ESLint rule after DOMRect mock */

    const initialCall = activeContext.fillRect.mock
      .calls[0] as readonly number[];
    expect(initialCall).toBeTruthy();
    activeContext.fillRect.mockClear();

    const wheelEvent = new WheelEvent("wheel", {
      deltaY: -100,
      clientX: 600,
      clientY: 300,
      cancelable: true,
    });
    if (!Number.isFinite(wheelEvent.clientX)) {
      /* eslint-disable functional/immutable-data -- Happy DOM WheelEvent omits MouseEvent coordinates */
      Object.defineProperties(wheelEvent, {
        clientX: { value: 600 },
        clientY: { value: 300 },
      });
      /* eslint-enable functional/immutable-data -- restore ESLint rule after WheelEvent polyfill */
    }
    await act(async () => {
      canvas.dispatchEvent(wheelEvent);
    });

    expect(wheelEvent.defaultPrevented).toBe(true);
    const zoomedCall = activeContext.fillRect.mock
      .calls[0] as readonly number[];
    expect(zoomedCall).toBeTruthy();
    // Zooming in increases rendered bin width and shifts x leftward because cursor is right of center.
    expect(zoomedCall[2]).toBeGreaterThan(initialCall[2]);
    expect(zoomedCall[0]).toBeLessThan(initialCall[0]);
    expect(spaceId).toBeTruthy();
  });

  it("inspects bin name, SKU, footprint, and count on hover and click in Select mode", async () => {
    const spaceId = setUpSolverSpace();
    const templateId = useStore.getState().spaces[0].templateId;
    useStore
      .getState()
      .setConstraintForSpace(
        templateId,
        createSpaceConstraint("gridfinity-1x1x1", 2, 2),
      );
    const binSpec = findBinById(ALL_BINS, binId("gridfinity-1x1x1"));
    expect(binSpec).toBeTruthy();
    if (!binSpec) return;

    const { container } = renderLayoutCanvas();
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    if (!canvas) return;

    /* eslint-disable functional/immutable-data -- mock getBoundingClientRect for hit-testing */
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;
    /* eslint-enable functional/immutable-data -- restore ESLint rule after DOMRect mock */

    const firstBinRect = activeContext.fillRect.mock
      .calls[0] as readonly number[];
    const hitX = firstBinRect[0] + firstBinRect[2] / 2;
    const hitY = firstBinRect[1] + firstBinRect[3] / 2;

    // Hover in Select mode shows details.
    fireEvent.mouseMove(canvas, { clientX: hitX, clientY: hitY });
    expect(screen.getByTestId("bin-inspector-name").textContent).toBe(
      binSpec.name,
    );
    expect(screen.getByTestId("bin-inspector-sku").textContent).toBe(
      binSpec.sku,
    );
    expect(screen.getByTestId("bin-inspector-footprint").textContent).toContain(
      "in",
    );
    expect(screen.getByTestId("bin-inspector-count").textContent).toBe("36");

    // Mouse leave clears hover-only details.
    fireEvent.mouseLeave(canvas);
    expect(screen.queryByTestId("bin-inspector")).toBeNull();

    // Click pins details even after mouse leave.
    fireEvent.click(canvas, { clientX: hitX, clientY: hitY });
    fireEvent.mouseLeave(canvas);
    expect(screen.getByTestId("bin-inspector")).toBeTruthy();

    // Clicking empty space clears pinned details.
    fireEvent.click(canvas, { clientX: 5, clientY: 5 });
    expect(screen.queryByTestId("bin-inspector")).toBeNull();

    // Pan mode does not inspect bins on hover or click.
    await act(async () => {
      useStore.getState().setMode("pan");
    });
    fireEvent.mouseMove(canvas, { clientX: hitX, clientY: hitY });
    fireEvent.click(canvas, { clientX: hitX, clientY: hitY });
    expect(screen.queryByTestId("bin-inspector")).toBeNull();
    expect(spaceId).toBeTruthy();
  });

  it("renders 2D edge dimension rulers and unit badge in inches by default", () => {
    const spaceId = SpaceInstanceIdSchema.parse("inch-space");
    const templateId = SpaceTemplateIdSchema.parse("inch-template");
    useStore.setState({
      activeSpaceId: spaceId,
      spaces: [
        SpaceInstanceSchema.parse({
          id: spaceId,
          templateId,
          name: "Inch space",
          count: 1,
          constraints: {},
        }),
      ],
      templatesById: {
        [templateId]: createSpaceTemplate(
          templateId,
          createDimensions3D(14, 10, 4),
          "top",
        ),
      },
    });

    const { container } = renderLayoutCanvas();
    expect(screen.getByTestId("layout-unit-badge").textContent).toBe(
      "Units: in",
    );
    const canvas = container.querySelector("canvas");
    expect(canvas?.getAttribute("aria-label")).toBe(
      "2D layout canvas, 14 in by 10 in",
    );

    const renderedLabels = activeContext.fillText.mock.calls.map(
      (call: readonly unknown[]) => call[0],
    );
    expect(renderedLabels).toContain("14 in");
    expect(renderedLabels).toContain("10 in");
    expect(activeContext.rotate).toHaveBeenCalledWith(-Math.PI / 2);
  });

  it("renders 2D edge dimension rulers and unit badge in millimeters when unitSystem is mm", () => {
    const spaceId = SpaceInstanceIdSchema.parse("mm-space");
    const templateId = SpaceTemplateIdSchema.parse("mm-template");
    useStore.setState({
      activeSpaceId: spaceId,
      spaces: [
        SpaceInstanceSchema.parse({
          id: spaceId,
          templateId,
          name: "Metric space",
          count: 1,
          constraints: {},
        }),
      ],
      templatesById: {
        [templateId]: createSpaceTemplate(
          templateId,
          createDimensions3D(14, 10, 4),
          "top",
          { unitSystem: "mm" },
        ),
      },
    });

    const { container } = renderLayoutCanvas();
    expect(screen.getByTestId("layout-unit-badge").textContent).toBe(
      "Units: mm",
    );
    const canvas = container.querySelector("canvas");
    expect(canvas?.getAttribute("aria-label")).toBe(
      "2D layout canvas, 355.6 mm by 254 mm",
    );

    const renderedLabels = activeContext.fillText.mock.calls.map(
      (call: readonly unknown[]) => call[0],
    );
    expect(renderedLabels).toContain("355.6 mm");
    expect(renderedLabels).toContain("254 mm");
  });

  it("omits 2D edge dimension rulers when wireframe mode is enabled", () => {
    setUpSolverSpace();
    renderLayoutCanvas();

    activeContext.fillText.mockClear();
    fireEvent.click(screen.getByTestId("wireframe-toggle"));

    const renderedLabels = activeContext.fillText.mock.calls.map(
      (call: readonly unknown[]) => call[0],
    );
    expect(renderedLabels).not.toContain("10 in");
    expect(screen.getByTestId("layout-unit-badge").textContent).toBe(
      "Units: in",
    );
  });

  it("formats ruler dimensions for inches and millimeters", () => {
    expect(formatRulerDimension(14, "in")).toBe("14 in");
    expect(formatRulerDimension(14.5, "in")).toBe("14.5 in");
    expect(formatRulerDimension(10, "mm")).toBe("254 mm");
    expect(formatRulerDimension(14, "mm")).toBe("355.6 mm");
  });

  it("toggles the keyboard shortcuts popover with '?' and toolbar button, and closes with Escape or close button", () => {
    setUpSolverSpace();
    renderLayoutCanvas();

    const trigger = screen.getByTestId("shortcuts-help-trigger");
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByTestId("shortcuts-popover")).toBeNull();

    fireEvent.keyDown(window, { key: "?" });
    expect(screen.getByTestId("shortcuts-popover")).toBeTruthy();
    expect(trigger.getAttribute("aria-expanded")).toBe("true");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("shortcuts-popover")).toBeNull();
    expect(trigger.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(trigger);
    expect(screen.getByTestId("shortcuts-popover")).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", { name: "Close keyboard shortcuts" }),
    );
    expect(screen.queryByTestId("shortcuts-popover")).toBeNull();
  });

  it("switches between 2D and 3D wireframe modes with '2' and '3' shortcuts", () => {
    setUpSolverSpace();
    renderLayoutCanvas();

    const toggle = screen.getByTestId("wireframe-toggle");
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    fireEvent.keyDown(window, { key: "3" });
    expect(toggle.getAttribute("aria-pressed")).toBe("true");

    fireEvent.keyDown(window, { key: "2" });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("resets viewport zoom and pan with 'R' shortcut", () => {
    setUpSolverSpace();
    renderLayoutCanvas();

    const initialSpaceRect = activeContext.strokeRect.mock.calls[0];
    fireEvent.click(screen.getByTestId("viewport-zoom-in"));
    const zoomedSpaceRect =
      activeContext.strokeRect.mock.calls[
        activeContext.strokeRect.mock.calls.length - 1
      ];
    expect(zoomedSpaceRect).not.toEqual(initialSpaceRect);

    activeContext.strokeRect.mockClear();
    fireEvent.keyDown(window, { key: "r" });
    const resetSpaceRect = activeContext.strokeRect.mock.calls[0];
    expect(resetSpaceRect).toEqual(initialSpaceRect);
  });

  it("clears pinned bin selection when Escape is pressed on window", () => {
    setUpSolverSpace();
    const templateId = useStore.getState().spaces[0].templateId;
    useStore
      .getState()
      .setConstraintForSpace(
        templateId,
        createSpaceConstraint("gridfinity-1x1x1", 2, 2),
      );
    const { container } = renderLayoutCanvas();
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    if (!canvas) return;

    /* eslint-disable functional/immutable-data -- mock getBoundingClientRect for hit-testing */
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;
    /* eslint-enable functional/immutable-data -- restore ESLint rule after DOMRect mock */

    const firstBinRect = activeContext.fillRect.mock
      .calls[0] as readonly number[];
    const hitX = firstBinRect[0] + firstBinRect[2] / 2;
    const hitY = firstBinRect[1] + firstBinRect[3] / 2;

    fireEvent.click(canvas, { clientX: hitX, clientY: hitY });
    expect(screen.getByTestId("bin-inspector")).toBeTruthy();

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByTestId("bin-inspector")).toBeNull();
  });

  it("ignores keyboard shortcuts when focus is inside text inputs or modifier keys are held", () => {
    setUpSolverSpace();
    renderLayoutCanvas();

    const input = document.createElement("input");
    input.setAttribute("type", "text");
    document.body.appendChild(input);
    input.focus();

    const toggle = screen.getByTestId("wireframe-toggle");
    fireEvent.keyDown(input, { key: "?" });
    fireEvent.keyDown(input, { key: "3" });
    expect(screen.queryByTestId("shortcuts-popover")).toBeNull();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    input.remove();

    fireEvent.keyDown(window, { key: "?", ctrlKey: true });
    fireEvent.keyDown(window, { key: "3", metaKey: true });
    expect(screen.queryByTestId("shortcuts-popover")).toBeNull();
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("syncs hover and click highlights between BOMPanel rows and LayoutCanvas", () => {
    setUpSolverSpace();
    const templateId = useStore.getState().spaces[0].templateId;
    useStore
      .getState()
      .setConstraintForSpace(
        templateId,
        createSpaceConstraint("gridfinity-1x1x1", 2, 2),
      );

    const { container } = render(
      <ThemeProvider>
        <BOMPanel />
        <LayoutCanvas />
      </ThemeProvider>,
    );
    const canvas = container.querySelector("canvas");
    expect(canvas).toBeTruthy();
    if (!canvas) return;

    /* eslint-disable functional/immutable-data -- mock getBoundingClientRect for hit-testing */
    canvas.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 800,
        height: 600,
        right: 800,
        bottom: 600,
        x: 0,
        y: 0,
        toJSON: () => {},
      }) as DOMRect;
    /* eslint-enable functional/immutable-data -- restore ESLint rule after DOMRect mock */

    const baseStrokeCount = activeContext.strokeRect.mock.calls.length;
    const bomRow = screen.getByTestId("bom-row-gridfinity-1x1x1");

    // Hovering a BOM row highlights all matching bins on LayoutCanvas.
    activeContext.strokeRect.mockClear();
    fireEvent.mouseEnter(bomRow);
    expect(canvas.getAttribute("data-highlighted-bin-id")).toBe(
      "gridfinity-1x1x1",
    );
    expect(activeContext.strokeRect.mock.calls.length).toBeGreaterThan(
      baseStrokeCount,
    );

    // Leaving the BOM row clears the highlight.
    fireEvent.mouseLeave(bomRow);
    expect(canvas.getAttribute("data-highlighted-bin-id")).toBeNull();

    // Clicking a BOM row pins the highlight on LayoutCanvas.
    fireEvent.click(bomRow);
    expect(canvas.getAttribute("data-highlighted-bin-id")).toBe(
      "gridfinity-1x1x1",
    );

    // Clicking again clears the pinned highlight.
    fireEvent.click(bomRow);
    expect(canvas.getAttribute("data-highlighted-bin-id")).toBeNull();

    // Hovering a bin on LayoutCanvas highlights the matching BOM row.
    const firstBinRect = activeContext.fillRect.mock
      .calls[0] as readonly number[];
    const hitX = firstBinRect[0] + firstBinRect[2] / 2;
    const hitY = firstBinRect[1] + firstBinRect[3] / 2;
    fireEvent.mouseMove(canvas, { clientX: hitX, clientY: hitY });
    expect(bomRow.getAttribute("data-highlighted")).toBe("true");

    fireEvent.mouseLeave(canvas);
    expect(bomRow.getAttribute("data-highlighted")).toBeNull();

    // Clicking a bin on LayoutCanvas selects the matching BOM row.
    fireEvent.click(canvas, { clientX: hitX, clientY: hitY });
    expect(bomRow.getAttribute("data-selected")).toBe("true");
  });
});
