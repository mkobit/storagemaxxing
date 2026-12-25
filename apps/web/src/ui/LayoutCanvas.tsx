import React, {
  useRef,
  useEffect,
  useId,
  useMemo,
  useState,
  useCallback,
} from "react";
import {
  findGridPitch,
  GRID_PITCH_MM,
} from "@storagemaxxing/catalog/gridPitch";
import { useStore } from "@storagemaxxing/store/useStore";
import type { AppState } from "@storagemaxxing/store/StoreTypes";
import {
  selectActiveSolverRun,
  type SolverRunState,
} from "@storagemaxxing/store/solverActions";
import {
  selectPackedLayout,
  LayoutResolution,
} from "@storagemaxxing/store/layoutSelectors";
import { defaultSolverClient } from "../workers/solverClient";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { BinSpec, binId } from "@storagemaxxing/catalog/bin";
import { BinSpecId, BinSpecIdSchema } from "@storagemaxxing/assembly/BaseTypes";
import {
  SpaceTemplate,
  UnitSystem,
} from "@storagemaxxing/assembly/SpaceTemplate";
import { SpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import {
  ConstraintFailure,
  PackingResult,
} from "@storagemaxxing/assembly/PackingResult";
import { useTheme } from "./theme/useTheme";
import { buildWireframeScene, WireframeScene } from "./wireframeScene";
import {
  computeViewportFit,
  computeLayoutBounds,
  ViewportFit,
} from "./viewportFit";
import { Rect2D } from "@storagemaxxing/geometry/Rect2D";
import {
  Dimensions2D,
  createDimensions2D,
} from "@storagemaxxing/geometry/Dimensions2D";
import { inches } from "@storagemaxxing/geometry/Inches";
import { inToMm } from "@storagemaxxing/geometry/Millimeters";
import { Toolbar } from "./Toolbar";
import { CreateSpaceDialog } from "./spaceManager/CreateSpaceDialog";
import { buildStarterDrawer, DEFAULT_STARTER_DRAWER } from "./starterDrawer";
import { Button } from "./primitives/Button";
import { Panel } from "./primitives/Panel";
import styles from "./LayoutCanvas.module.css";
import { LayoutKey } from "./LayoutKey";
import {
  drawBinSizeLabel,
  drawPitchGrid,
  drawUnfilledDots,
  formatBinSize,
} from "./layoutMarks";

const VIEWPORT_MARGIN_PX = 20;
const DEFAULT_CANVAS_WIDTH = 800;
const DEFAULT_CANVAS_HEIGHT = 600;
const MIN_ZOOM = 0.25;
const MAX_ZOOM = 4;

const clampZoom = (zoom: number): number =>
  Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

export type LayoutTransform = {
  readonly fit: ViewportFit;
  readonly bounds: Rect2D;
};

type InspectedBin = {
  readonly binId: BinSpecId;
  readonly placedIndex: number;
  readonly name: string;
  readonly sku: string;
  readonly footprintLabel: string;
  readonly count: number;
};

const formatInches = (value: number): string =>
  String(Number(value.toFixed(2)));

export const formatRulerDimension = (
  valueInInches: number,
  unitSystem: UnitSystem,
): string => {
  if (unitSystem === "mm") {
    return `${Number(inToMm(inches(valueInInches)).toFixed(1))} mm`;
  }
  return `${formatInches(valueInInches)} in`;
};

const lookupBin = (id: string): BinSpec | undefined =>
  findBinById(ALL_BINS, binId(id));

const resolveCanvasToken = (name: string): string =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();

export const drawSpaceBounds = (
  ctx: CanvasRenderingContext2D,
  template: SpaceTemplate,
  transform: LayoutTransform,
) => {
  if (template.w === undefined || template.l === undefined) return;
  const { fit, bounds } = transform;
  const spaceX = (0 - bounds.origin[0]) * fit.scale + fit.offsetX;
  const spaceY = (0 - bounds.origin[1]) * fit.scale + fit.offsetY;
  const spaceW = template.w * fit.scale;
  const spaceL = template.l * fit.scale;

  drawUnfilledDots(
    ctx,
    { x: spaceX, y: spaceY, w: spaceW, l: spaceL },
    resolveCanvasToken("--color-canvas-grid"),
  );

  /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
  ctx.strokeStyle = resolveCanvasToken("--color-canvas-grid");
  ctx.lineWidth = 1;
  /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  ctx.setLineDash([4, 2]);
  ctx.strokeRect(spaceX, spaceY, spaceW, spaceL);
  ctx.setLineDash([]);

  if (template.backClearance !== undefined && template.backClearance > 0) {
    const clearance = template.backClearance;
    const usableDepth = template.l - clearance;
    const clearanceY =
      (usableDepth - bounds.origin[1]) * fit.scale + fit.offsetY;
    const clearanceH = clearance * fit.scale;

    /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
    ctx.fillStyle =
      resolveCanvasToken("--color-canvas-reach-clearance") ||
      "rgba(100, 116, 139, 0.15)";
    ctx.fillRect(spaceX, clearanceY, spaceW, clearanceH);

    ctx.strokeStyle = resolveCanvasToken("--color-canvas-grid");
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 2]);
    ctx.beginPath();
    ctx.moveTo(spaceX, clearanceY);
    ctx.lineTo(spaceX + spaceW, clearanceY);
    ctx.stroke();
    ctx.setLineDash([]);

    const label = `${clearance.toFixed(1)}in reach clearance (usable depth ${usableDepth.toFixed(1)}in)`;
    ctx.fillStyle = resolveCanvasToken("--color-canvas-grid");
    ctx.font = "11px sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText(label, spaceX + 8, clearanceY + clearanceH / 2);
    /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  }
};

const RULER_OFFSET_PX = 10;
const RULER_TICK_HALF_PX = 4;
const RULER_LABEL_PAD_X = 4;
const RULER_LABEL_HEIGHT_PX = 14;

const drawRulerLabelPill = (
  ctx: CanvasRenderingContext2D,
  params: {
    readonly label: string;
    readonly x: number;
    readonly y: number;
    readonly textColor: string;
    readonly bgColor: string;
  },
) => {
  const { label, x, y, textColor, bgColor } = params;
  const measuredWidth =
    typeof ctx.measureText === "function"
      ? ctx.measureText(label).width
      : label.length * 6;
  const pillWidth = measuredWidth + RULER_LABEL_PAD_X * 2;
  /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(
      x - pillWidth / 2,
      y - RULER_LABEL_HEIGHT_PX / 2,
      pillWidth,
      RULER_LABEL_HEIGHT_PX,
    );
  }
  ctx.fillStyle = textColor;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  ctx.fillText(label, x, y);
};

const drawHorizontalRuler = (
  ctx: CanvasRenderingContext2D,
  params: {
    readonly x: number;
    readonly width: number;
    readonly rulerY: number;
    readonly label: string;
    readonly textColor: string;
    readonly bgColor: string;
  },
) => {
  const { x, width, rulerY, label, textColor, bgColor } = params;
  ctx.beginPath();
  ctx.moveTo(x, rulerY);
  ctx.lineTo(x + width, rulerY);
  ctx.moveTo(x, rulerY - RULER_TICK_HALF_PX);
  ctx.lineTo(x, rulerY + RULER_TICK_HALF_PX);
  ctx.moveTo(x + width, rulerY - RULER_TICK_HALF_PX);
  ctx.lineTo(x + width, rulerY + RULER_TICK_HALF_PX);
  ctx.stroke();
  drawRulerLabelPill(ctx, {
    label,
    x: x + width / 2,
    y: rulerY,
    textColor,
    bgColor,
  });
};

const drawVerticalRuler = (
  ctx: CanvasRenderingContext2D,
  params: {
    readonly rulerX: number;
    readonly y: number;
    readonly length: number;
    readonly label: string;
    readonly textColor: string;
    readonly bgColor: string;
  },
) => {
  const { rulerX, y, length, label, textColor, bgColor } = params;
  ctx.beginPath();
  ctx.moveTo(rulerX, y);
  ctx.lineTo(rulerX, y + length);
  ctx.moveTo(rulerX - RULER_TICK_HALF_PX, y);
  ctx.lineTo(rulerX + RULER_TICK_HALF_PX, y);
  ctx.moveTo(rulerX - RULER_TICK_HALF_PX, y + length);
  ctx.lineTo(rulerX + RULER_TICK_HALF_PX, y + length);
  ctx.stroke();

  const centerY = y + length / 2;
  if (typeof ctx.translate === "function" && typeof ctx.rotate === "function") {
    ctx.save();
    ctx.translate(rulerX, centerY);
    ctx.rotate(-Math.PI / 2);
    drawRulerLabelPill(ctx, { label, x: 0, y: 0, textColor, bgColor });
    ctx.restore();
    return;
  }
  drawRulerLabelPill(ctx, { label, x: rulerX, y: centerY, textColor, bgColor });
};

const drawDimensionRulers = (
  ctx: CanvasRenderingContext2D,
  options: {
    readonly template: SpaceTemplate;
    readonly transform: LayoutTransform;
    readonly canvasSize: CanvasSize;
    readonly unitSystem?: UnitSystem;
  },
) => {
  const { template, transform, canvasSize } = options;
  const unitSystem = options.unitSystem ?? template.unitSystem ?? "in";
  if (template.w === undefined || template.l === undefined) return;
  const { fit, bounds } = transform;
  const spaceX = (0 - bounds.origin[0]) * fit.scale + fit.offsetX;
  const spaceY = (0 - bounds.origin[1]) * fit.scale + fit.offsetY;
  const spaceW = template.w * fit.scale;
  const spaceL = template.l * fit.scale;
  if (spaceW <= 0 || spaceL <= 0) return;

  const textColor =
    resolveCanvasToken("--color-text-secondary") ||
    resolveCanvasToken("--color-canvas-grid");
  const bgColor = resolveCanvasToken("--color-surface-sunken");
  const topRulerY = Math.max(
    RULER_OFFSET_PX,
    Math.min(canvasSize.height - RULER_OFFSET_PX, spaceY - RULER_OFFSET_PX),
  );
  const leftRulerX = Math.max(
    RULER_OFFSET_PX,
    Math.min(canvasSize.width - RULER_OFFSET_PX, spaceX - RULER_OFFSET_PX),
  );

  ctx.save();
  /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
  ctx.strokeStyle = textColor;
  ctx.lineWidth = 1;
  ctx.font = "11px sans-serif";
  /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  ctx.setLineDash([]);

  drawHorizontalRuler(ctx, {
    x: spaceX,
    width: spaceW,
    rulerY: topRulerY,
    label: formatRulerDimension(template.w, unitSystem),
    textColor,
    bgColor,
  });
  drawVerticalRuler(ctx, {
    rulerX: leftRulerX,
    y: spaceY,
    length: spaceL,
    label: formatRulerDimension(template.l, unitSystem),
    textColor,
    bgColor,
  });

  ctx.restore();
};

const ACCESSORY_BORDER_DASH = [4, 2] as const;
const ACCESSORY_HATCH_STEP_PX = 8;

type CanvasFootprint = {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly l: number;
};

const drawAccessoryHatch = (
  ctx: CanvasRenderingContext2D,
  footprint: CanvasFootprint,
  strokeColor: string,
) => {
  const { x, y, w, l } = footprint;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, l);
  ctx.clip();
  /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 1;
  /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
  ctx.setLineDash([]);
  const lineCount = Math.ceil((w + l) / ACCESSORY_HATCH_STEP_PX) + 1;
  Array.from({ length: lineCount }).forEach((_, i) => {
    const offset = -l + i * ACCESSORY_HATCH_STEP_PX;
    ctx.beginPath();
    ctx.moveTo(x + offset, y);
    ctx.lineTo(x + offset + l, y + l);
    ctx.stroke();
  });
  ctx.restore();
};

const compute2DLayoutTransform = (params: {
  readonly template: SpaceTemplate | null;
  readonly result: PackingResult;
  readonly viewport: Dimensions2D;
  readonly zoomLevel: number;
  readonly panOffset: { readonly x: number; readonly y: number };
}): LayoutTransform => {
  const { template, result, viewport, zoomLevel, panOffset } = params;
  const bounds = computeLayoutBounds(template, result.placedBins, lookupBin);
  const baseFit = computeViewportFit(bounds, viewport, VIEWPORT_MARGIN_PX);
  const effectiveScale = baseFit.scale * zoomLevel;
  const fit: ViewportFit = {
    scale: effectiveScale,
    offsetX:
      (viewport.w - bounds.dimensions.w * effectiveScale) / 2 + panOffset.x,
    offsetY:
      (viewport.l - bounds.dimensions.l * effectiveScale) / 2 + panOffset.y,
  };
  return { fit, bounds };
};

const hitTestPlacedBin = (
  canvasX: number,
  canvasY: number,
  result: PackingResult,
  transform: LayoutTransform,
): InspectedBin | null => {
  const { fit, bounds } = transform;
  const match = [...result.placedBins.entries()]
    .reverse()
    .find(([, placed]) => {
      const spec = lookupBin(placed.binId);
      if (!spec) return false;
      const x = (placed.origin[0] - bounds.origin[0]) * fit.scale + fit.offsetX;
      const y = (placed.origin[2] - bounds.origin[1]) * fit.scale + fit.offsetY;
      const w = spec.nominal.w * fit.scale;
      const l = spec.nominal.l * fit.scale;
      return (
        canvasX >= x && canvasX <= x + w && canvasY >= y && canvasY <= y + l
      );
    });
  if (!match) return null;
  const [placedIndex, placed] = match;
  const spec = lookupBin(placed.binId);
  if (!spec) return null;
  const count =
    result.metrics.placedCounts[placed.binId] ??
    result.placedBins.filter((b) => b.binId === placed.binId).length;
  return {
    binId: BinSpecIdSchema.parse(placed.binId),
    placedIndex,
    name: spec.name,
    sku: spec.sku,
    footprintLabel: `${formatInches(spec.nominal.w)} × ${formatInches(spec.nominal.l)} in`,
    count,
  };
};

const isPlacedBinHighlighted = (
  index: number,
  placedBinId: string,
  highlightedIndex: number | null,
  highlightedBinId: BinSpecId | null,
): boolean =>
  index === highlightedIndex ||
  (highlightedBinId !== null && placedBinId === highlightedBinId);

const drawPackedLayout = (
  ctx: CanvasRenderingContext2D,
  packingResult: PackingResult,
  constraints: readonly SpaceConstraint[],
  options: {
    readonly transform: LayoutTransform;
    readonly highlightedIndex?: number | null;
    readonly highlightedBinId?: BinSpecId | null;
  },
) => {
  const {
    transform,
    highlightedIndex = null,
    highlightedBinId = null,
  } = options;
  const { fit, bounds } = transform;
  const fallbackFill = resolveCanvasToken("--color-canvas-fallback-fill");
  const outline = resolveCanvasToken("--color-canvas-outline");
  const gridColor = resolveCanvasToken("--color-canvas-grid");
  const highlightStroke =
    resolveCanvasToken("--color-brand-primary") || outline;
  packingResult.placedBins.forEach((placed, index) => {
    const spec = lookupBin(placed.binId);
    if (!spec) return;
    const constraint = constraints.find((c) => c.binId === placed.binId);
    const isAccessory = spec.kind === "accessory";
    /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
    ctx.fillStyle = constraint?.color ?? fallbackFill;
    ctx.strokeStyle = outline;
    ctx.lineWidth = 2;
    /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
    const x = (placed.origin[0] - bounds.origin[0]) * fit.scale + fit.offsetX;
    const y = (placed.origin[2] - bounds.origin[1]) * fit.scale + fit.offsetY;
    const w = spec.nominal.w * fit.scale;
    const l = spec.nominal.l * fit.scale;
    ctx.fillRect(x, y, w, l);
    if (isAccessory) {
      drawAccessoryHatch(ctx, { x, y, w, l }, gridColor);
      ctx.setLineDash(ACCESSORY_BORDER_DASH);
    }
    ctx.strokeRect(x, y, w, l);
    if (isAccessory) {
      ctx.setLineDash([]);
    }
    if (
      isPlacedBinHighlighted(
        index,
        placed.binId,
        highlightedIndex,
        highlightedBinId,
      )
    ) {
      ctx.save();
      /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
      ctx.strokeStyle = highlightStroke;
      ctx.lineWidth = 2.5;
      /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
      ctx.strokeRect(x, y, w, l);
      ctx.restore();
    }
  });
};

const findLayoutPitch = (
  placedBins: PackingResult["placedBins"],
): { readonly inches: number; readonly label: string } | undefined => {
  const system = placedBins.flatMap((b) => lookupBin(b.binId) ?? [])[0]?.system;
  const pitch = system === undefined ? undefined : findGridPitch(system);
  return system === undefined || pitch === undefined
    ? undefined
    : { inches: pitch, label: `Grid, ${GRID_PITCH_MM[system]} mm` };
};

// The grid and the sizes go on top, so that they stay visible over the bins.
const drawLayoutMarks = (
  ctx: CanvasRenderingContext2D,
  packingResult: PackingResult,
  template: SpaceTemplate,
  transform: LayoutTransform,
) => {
  const { fit, bounds } = transform;
  const toX = (value: number) =>
    (value - bounds.origin[0]) * fit.scale + fit.offsetX;
  const toY = (value: number) =>
    (value - bounds.origin[1]) * fit.scale + fit.offsetY;
  const pitch = findLayoutPitch(packingResult.placedBins);
  if (pitch && template.w !== undefined && template.l !== undefined) {
    drawPitchGrid(
      ctx,
      {
        x: toX(0),
        y: toY(0),
        w: template.w * fit.scale,
        l: template.l * fit.scale,
      },
      {
        stepPx: pitch.inches * fit.scale,
        color: resolveCanvasToken("--color-canvas-grid"),
      },
    );
  }
  const textColor = resolveCanvasToken("--color-text-primary");
  const bgColor = resolveCanvasToken("--color-surface-sunken");
  packingResult.placedBins.forEach((placed) => {
    const spec = lookupBin(placed.binId);
    if (!spec) return;
    drawBinSizeLabel(
      ctx,
      {
        x: toX(placed.origin[0]),
        y: toY(placed.origin[2]),
        w: spec.nominal.w * fit.scale,
        l: spec.nominal.l * fit.scale,
      },
      { text: formatBinSize(spec), textColor, bgColor },
    );
  });
};

const PackedLayoutKey: React.FC<{
  readonly placedBins: PackingResult["placedBins"];
  readonly hidden: boolean;
}> = ({ placedBins, hidden }) =>
  hidden ? null : <LayoutKey gridLabel={findLayoutPitch(placedBins)?.label} />;

const paintWireframe = (
  ctx: CanvasRenderingContext2D,
  scene: WireframeScene,
  fit: ViewportFit,
) => {
  const bounds = scene.boundingBox;
  const bboxH = bounds.dimensions.l;

  scene.polygons.forEach((polygon) => {
    ctx.beginPath();
    polygon.points.forEach((p, i) => {
      const canvasX = (p[0] - bounds.origin[0]) * fit.scale + fit.offsetX;
      const canvasY =
        fit.offsetY + bboxH * fit.scale - (p[1] - bounds.origin[1]) * fit.scale;
      if (i === 0) ctx.moveTo(canvasX, canvasY);
      else ctx.lineTo(canvasX, canvasY);
    });
    ctx.closePath();
    /* eslint-disable functional/immutable-data -- Canvas 2D API requires imperative property assignment */
    if (polygon.fillColor) {
      ctx.fillStyle = polygon.fillColor;
      ctx.fill();
    } else if (polygon.fillToken) {
      ctx.fillStyle = resolveCanvasToken(polygon.fillToken);
      ctx.fill();
    }
    ctx.strokeStyle = resolveCanvasToken(polygon.strokeToken);
    ctx.lineWidth = 1;
    /* eslint-enable functional/immutable-data -- re-enable after the imperative Canvas 2D block above */
    ctx.stroke();
  });
};

const validityDotClassName: Readonly<
  Record<PackingResult["validity"], string>
> = {
  valid: styles.dotValid,
  partial: styles.dotPartial,
  invalid: styles.dotInvalid,
};

type CanvasSize = { readonly width: number; readonly height: number };
type PanOffset = { readonly x: number; readonly y: number };

const getCanvasLocalCoords = (
  e: React.MouseEvent<HTMLCanvasElement>,
  canvasSize: CanvasSize,
): PanOffset => {
  const rect = e.currentTarget.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0) {
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvasSize.width,
      y: ((e.clientY - rect.top) / rect.height) * canvasSize.height,
    };
  }
  return { x: e.clientX, y: e.clientY };
};

const resolveWheelCursor = (
  event: WheelEvent,
  rect: DOMRect,
  fallbackSize: CanvasSize,
): {
  readonly cursorX: number;
  readonly cursorY: number;
  readonly width: number;
  readonly height: number;
} => {
  const width = rect.width > 0 ? rect.width : fallbackSize.width;
  const height = rect.height > 0 ? rect.height : fallbackSize.height;
  const hasRect = rect.width > 0 && rect.height > 0;
  return {
    width,
    height,
    cursorX:
      hasRect && Number.isFinite(event.clientX)
        ? event.clientX - rect.left
        : width / 2,
    cursorY:
      hasRect && Number.isFinite(event.clientY)
        ? event.clientY - rect.top
        : height / 2,
  };
};

const computeWheelViewportUpdate = (params: {
  readonly event: WheelEvent;
  readonly canvas: HTMLCanvasElement;
  readonly canvasSize: CanvasSize;
  readonly zoomLevel: number;
  readonly panOffset: PanOffset;
}): { readonly zoom: number; readonly pan: PanOffset } | null => {
  const { event, canvas, canvasSize, zoomLevel, panOffset } = params;
  if (event.deltaY === 0) return null;
  const { cursorX, cursorY, width, height } = resolveWheelCursor(
    event,
    canvas.getBoundingClientRect(),
    canvasSize,
  );
  const clampedDelta = Math.max(-200, Math.min(200, event.deltaY));
  const nextZoom = clampZoom(zoomLevel * Math.exp(-clampedDelta * 0.002));
  if (nextZoom === zoomLevel) return null;
  const ratio = nextZoom / zoomLevel;
  const centerX = width / 2;
  const centerY = height / 2;
  return {
    zoom: nextZoom,
    pan: {
      x: cursorX - centerX - (cursorX - centerX - panOffset.x) * ratio,
      y: cursorY - centerY - (cursorY - centerY - panOffset.y) * ratio,
    },
  };
};

const getCursorClass = (
  mode: AppState["mode"],
  isDragging: boolean,
  isHoveringBin: boolean,
): string => {
  if (mode === "pan") {
    return isDragging ? styles.cursorGrabbing : styles.cursorGrab;
  }
  return isHoveringBin ? styles.cursorPointer : styles.cursorDefault;
};

const paintResolvedCanvas = (params: {
  readonly canvas: HTMLCanvasElement;
  readonly canvasSize: CanvasSize;
  readonly devicePixelRatio: number;
  readonly result: PackingResult;
  readonly template: SpaceTemplate | null;
  readonly constraints: readonly SpaceConstraint[];
  readonly wireframeEnabled: boolean;
  readonly zoomLevel: number;
  readonly panOffset: PanOffset;
  readonly layoutTransform: LayoutTransform;
  readonly highlightedIndex: number | null;
  readonly highlightedBinId: BinSpecId | null;
}) => {
  const {
    canvas,
    canvasSize,
    devicePixelRatio,
    result,
    template,
    constraints,
    wireframeEnabled,
    zoomLevel,
    panOffset,
    layoutTransform,
    highlightedIndex,
    highlightedBinId,
  } = params;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  if (typeof ctx.setTransform === "function") {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  } else {
    ctx.clearRect(0, 0, canvasSize.width, canvasSize.height);
  }

  if (wireframeEnabled) {
    const viewport = createDimensions2D(canvasSize.width, canvasSize.height);
    const scene = buildWireframeScene(result, template, constraints, lookupBin);
    const baseFit = computeViewportFit(
      scene.boundingBox,
      viewport,
      VIEWPORT_MARGIN_PX,
    );
    const effectiveScale = baseFit.scale * zoomLevel;
    const fit: ViewportFit = {
      scale: effectiveScale,
      offsetX:
        (canvasSize.width - scene.boundingBox.dimensions.w * effectiveScale) /
          2 +
        panOffset.x,
      offsetY:
        (canvasSize.height - scene.boundingBox.dimensions.l * effectiveScale) /
          2 +
        panOffset.y,
    };
    paintWireframe(ctx, scene, fit);
    return;
  }

  if (template) drawSpaceBounds(ctx, template, layoutTransform);
  drawPackedLayout(ctx, result, constraints, {
    transform: layoutTransform,
    highlightedIndex,
    highlightedBinId,
  });
  if (template) {
    drawLayoutMarks(ctx, result, template, layoutTransform);
    drawDimensionRulers(ctx, {
      template,
      transform: layoutTransform,
      canvasSize,
      unitSystem: template.unitSystem ?? "in",
    });
  }
};

const BinInspectorCard: React.FC<{
  readonly bin: InspectedBin;
  readonly isPinned: boolean;
  readonly onClose: () => void;
}> = ({ bin, isPinned, onClose }) => (
  <div
    data-testid="bin-inspector"
    role="status"
    aria-live="polite"
    className={styles.binInspector}
  >
    <div className={styles.binInspectorHeader}>
      <span
        data-testid="bin-inspector-name"
        className={styles.binInspectorName}
      >
        {bin.name}
      </span>
      {isPinned && (
        <button
          type="button"
          className={styles.binInspectorClose}
          aria-label="Close bin details"
          onClick={onClose}
        >
          ×
        </button>
      )}
    </div>
    <dl className={styles.binInspectorMeta}>
      <div className={styles.binInspectorRow}>
        <dt>SKU</dt>
        <dd data-testid="bin-inspector-sku">{bin.sku}</dd>
      </div>
      <div className={styles.binInspectorRow}>
        <dt>Footprint</dt>
        <dd data-testid="bin-inspector-footprint">{bin.footprintLabel}</dd>
      </div>
      <div className={styles.binInspectorRow}>
        <dt>Count</dt>
        <dd data-testid="bin-inspector-count">{bin.count}</dd>
      </div>
    </dl>
  </div>
);

type ResolvedCanvasProps = {
  readonly result: PackingResult;
  readonly unresolvedBinIds: readonly string[];
  readonly template: SpaceTemplate | null;
  readonly constraints: readonly SpaceConstraint[];
  readonly wireframeEnabled: boolean;
  readonly zoomLevel: number;
  readonly panOffset: PanOffset;
  readonly isShortcutsOpen: boolean;
  readonly onPanChange: (offset: PanOffset) => void;
  readonly onViewportChange: (zoom: number, pan: PanOffset) => void;
};

const isEditableEventTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target.isContentEditable) {
    return true;
  }
  const tagName = target.tagName;
  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT";
};

const hasOpenModalDialog = (): boolean =>
  typeof document !== "undefined" &&
  document.querySelector("dialog[open]") !== null;

const useCanvasViewportMetrics = (
  wrapperRef: React.RefObject<HTMLDivElement | null>,
): { readonly canvasSize: CanvasSize; readonly devicePixelRatio: number } => {
  const [canvasSize, setCanvasSize] = useState<CanvasSize>({
    width: DEFAULT_CANVAS_WIDTH,
    height: DEFAULT_CANVAS_HEIGHT,
  });
  const [devicePixelRatio, setDevicePixelRatio] = useState<number>(() =>
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
  );

  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper) return;

    const syncMetrics = (width: number, height: number) => {
      const nextWidth = Math.round(width);
      const nextHeight = Math.round(height);
      if (nextWidth > 0 && nextHeight > 0) {
        setCanvasSize((prev) =>
          prev.width === nextWidth && prev.height === nextHeight
            ? prev
            : { width: nextWidth, height: nextHeight },
        );
      }
      const nextDpr = window.devicePixelRatio || 1;
      setDevicePixelRatio((prev) => (prev === nextDpr ? prev : nextDpr));
    };

    const observer =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver((entries) => {
            const entry = entries[0];
            if (entry) {
              syncMetrics(entry.contentRect.width, entry.contentRect.height);
            }
          })
        : null;
    observer?.observe(wrapper);

    const handleWindowResize = () => {
      const rect = wrapper.getBoundingClientRect();
      syncMetrics(rect.width, rect.height);
    };
    window.addEventListener("resize", handleWindowResize);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", handleWindowResize);
    };
  }, [wrapperRef]);

  return { canvasSize, devicePixelRatio };
};

type InspectedEntry = {
  readonly result: PackingResult;
  readonly bin: InspectedBin;
} | null;

const resolveEntryForResult = (
  entry: InspectedEntry,
  result: PackingResult,
  canInspect: boolean,
): InspectedBin | null =>
  canInspect && entry?.result === result ? entry.bin : null;

const resolveUnitSystem = (template: SpaceTemplate | null): UnitSystem =>
  template?.unitSystem ?? "in";

const resolveCanvasAriaLabel = (
  wireframeEnabled: boolean,
  template: SpaceTemplate | null,
  unitSystem: UnitSystem,
): string | undefined => {
  if (
    wireframeEnabled ||
    template?.w === undefined ||
    template.l === undefined
  ) {
    return undefined;
  }
  return `2D layout canvas, ${formatRulerDimension(template.w, unitSystem)} by ${formatRulerDimension(template.l, unitSystem)}`;
};

const resolveCanvasHighlight = (params: {
  readonly hoveredBin: InspectedBin | null;
  readonly selectedBin: InspectedBin | null;
  readonly hoveredBinId: BinSpecId | null;
  readonly selectedBinId: BinSpecId | null;
}): {
  readonly activeHighlightedBinId: BinSpecId | null;
  readonly highlightedIndex: number | null;
  readonly highlightedBinId: BinSpecId | null;
} => {
  const { hoveredBin, selectedBin, hoveredBinId, selectedBinId } = params;
  const activeHighlightedBinId = hoveredBinId ?? selectedBinId;
  if (hoveredBin) {
    return {
      activeHighlightedBinId,
      highlightedIndex: hoveredBin.placedIndex,
      highlightedBinId: null,
    };
  }
  if (hoveredBinId !== null) {
    return {
      activeHighlightedBinId,
      highlightedIndex: null,
      highlightedBinId: hoveredBinId,
    };
  }
  const highlightedIndex =
    selectedBin && selectedBin.binId === selectedBinId
      ? selectedBin.placedIndex
      : null;
  return {
    activeHighlightedBinId,
    highlightedIndex,
    highlightedBinId: highlightedIndex === null ? activeHighlightedBinId : null,
  };
};

const ResolvedCanvas: React.FC<ResolvedCanvasProps> = ({
  result,
  unresolvedBinIds,
  template,
  constraints,
  wireframeEnabled,
  zoomLevel,
  panOffset,
  isShortcutsOpen,
  onPanChange,
  onViewportChange,
}) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { resolvedTheme } = useTheme();
  const mode = useStore((state) => state.mode);
  const hoveredBinId = useStore((state) => state.hoveredBinId);
  const selectedBinId = useStore((state) => state.selectedBinId);
  const setHoveredBinId = useStore((state) => state.setHoveredBinId);
  const setSelectedBinId = useStore((state) => state.setSelectedBinId);
  const { canvasSize, devicePixelRatio } = useCanvasViewportMetrics(wrapperRef);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState<PanOffset | null>(null);
  const [hoveredEntry, setHoveredEntry] = useState<InspectedEntry>(null);
  const [selectedEntry, setSelectedEntry] = useState<InspectedEntry>(null);

  const canInspect = mode === "select" && !wireframeEnabled;
  const hoveredBin = resolveEntryForResult(hoveredEntry, result, canInspect);
  const selectedBin = resolveEntryForResult(selectedEntry, result, canInspect);
  const activeInspectedBin = hoveredBin ?? selectedBin;
  const { activeHighlightedBinId, highlightedIndex, highlightedBinId } =
    resolveCanvasHighlight({
      hoveredBin,
      selectedBin,
      hoveredBinId,
      selectedBinId,
    });

  const layoutTransform = useMemo(
    () =>
      compute2DLayoutTransform({
        template,
        result,
        viewport: createDimensions2D(canvasSize.width, canvasSize.height),
        zoomLevel,
        panOffset,
      }),
    [template, result, canvasSize, zoomLevel, panOffset],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      const update = computeWheelViewportUpdate({
        event,
        canvas,
        canvasSize,
        zoomLevel,
        panOffset,
      });
      event.preventDefault();
      if (update) {
        onViewportChange(update.zoom, update.pan);
      }
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [canvasSize, zoomLevel, panOffset, onViewportChange]);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode !== "pan") return;
    setIsDragging(true);
    setDragStart({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (mode === "pan" && isDragging && dragStart) {
      onPanChange({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
      return;
    }
    if (!canInspect) return;
    const { x, y } = getCanvasLocalCoords(e, canvasSize);
    const hit = hitTestPlacedBin(x, y, result, layoutTransform);
    setHoveredEntry(hit ? { result, bin: hit } : null);
    setHoveredBinId(hit ? hit.binId : null);
  };

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!canInspect) return;
    const { x, y } = getCanvasLocalCoords(e, canvasSize);
    const hit = hitTestPlacedBin(x, y, result, layoutTransform);
    setSelectedEntry(hit ? { result, bin: hit } : null);
    setSelectedBinId(hit ? hit.binId : null);
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setDragStart(null);
  };

  const handleMouseLeave = () => {
    handleMouseUp();
    setHoveredEntry(null);
    setHoveredBinId(null);
  };

  useEffect(() => {
    if (!selectedBin && !selectedBinId) return;
    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "Escape") return;
      if (isShortcutsOpen || hasOpenModalDialog()) return;
      if (
        isEditableEventTarget(event.target) ||
        isEditableEventTarget(document.activeElement)
      ) {
        return;
      }
      setSelectedEntry(null);
      setSelectedBinId(null);
    };
    window.addEventListener("keydown", handleWindowKeyDown);
    return () => window.removeEventListener("keydown", handleWindowKeyDown);
  }, [isShortcutsOpen, selectedBin, selectedBinId, setSelectedBinId]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    paintResolvedCanvas({
      canvas,
      canvasSize,
      devicePixelRatio,
      result,
      template,
      constraints,
      wireframeEnabled,
      zoomLevel,
      panOffset,
      layoutTransform,
      highlightedIndex,
      highlightedBinId,
    });
  }, [
    result,
    template,
    constraints,
    resolvedTheme,
    wireframeEnabled,
    zoomLevel,
    panOffset,
    canvasSize,
    devicePixelRatio,
    layoutTransform,
    highlightedIndex,
    highlightedBinId,
  ]);

  const cursorClass = getCursorClass(mode, isDragging, hoveredBin !== null);
  const activeUnitSystem = resolveUnitSystem(template);
  const canvasAriaLabel = resolveCanvasAriaLabel(
    wireframeEnabled,
    template,
    activeUnitSystem,
  );

  return (
    <div className={styles.canvasLayout}>
      <div ref={wrapperRef} className={styles.canvasWrapper}>
        <canvas
          ref={canvasRef}
          width={Math.round(canvasSize.width * devicePixelRatio)}
          height={Math.round(canvasSize.height * devicePixelRatio)}
          aria-label={canvasAriaLabel}
          data-highlighted-bin-id={activeHighlightedBinId ?? undefined}
          className={`${styles.canvas} ${cursorClass}`}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseLeave}
          onClick={handleClick}
        />
        <span
          data-testid="layout-validity-badge"
          className={`${styles.badge} ${styles.validityBadge}`}
        >
          <span
            aria-hidden="true"
            className={`${styles.validityDot} ${validityDotClassName[result.validity]}`}
          />
          {result.validity}
        </span>
        <span
          data-testid="layout-unit-badge"
          className={`${styles.badge} ${styles.unitBadge}`}
          aria-label={`Space units: ${activeUnitSystem}`}
        >
          Units: {activeUnitSystem}
        </span>
        {unresolvedBinIds.length > 0 && (
          <span
            data-testid="layout-unresolved-count"
            className={`${styles.badge} ${styles.unresolvedBadge}`}
          >
            {unresolvedBinIds.length} unresolved
          </span>
        )}
        {activeInspectedBin && (
          <BinInspectorCard
            bin={activeInspectedBin}
            isPinned={Boolean(selectedBin && !hoveredBin)}
            onClose={() => {
              setSelectedEntry(null);
              setSelectedBinId(null);
            }}
          />
        )}
      </div>
      <PackedLayoutKey
        placedBins={result.placedBins}
        hidden={wireframeEnabled}
      />
    </div>
  );
};

type ResolutionProps = {
  readonly resolution: LayoutResolution;
  readonly template: SpaceTemplate | null;
  readonly constraints: readonly SpaceConstraint[];
  readonly wireframeEnabled: boolean;
  readonly zoomLevel: number;
  readonly panOffset: { readonly x: number; readonly y: number };
  readonly isShortcutsOpen: boolean;
  readonly onPanChange: (offset: {
    readonly x: number;
    readonly y: number;
  }) => void;
  readonly onViewportChange: (
    zoom: number,
    pan: { readonly x: number; readonly y: number },
  ) => void;
  readonly onCreateSpace: () => void;
  readonly onTrySampleDrawer: () => void;
};

const EmptyStateOnboarding: React.FC<{
  readonly onCreateSpace: () => void;
  readonly onTrySampleDrawer: () => void;
}> = ({ onCreateSpace, onTrySampleDrawer }) => (
  <div className={styles.emptyState}>
    <Panel
      variant="raised"
      padding="lg"
      data-testid="empty-state-onboarding"
      className={styles.emptyCard}
    >
      <div className={styles.emptyTextGroup}>
        <h2 className={styles.emptyTitle}>No space selected</h2>
        <p className={styles.emptyDescription}>
          Create a drawer or cabinet to start packing bins, or try a pre-packed
          Gridfinity sample drawer.
        </p>
      </div>
      <div className={styles.emptyActions}>
        <Button
          variant="primary"
          size="sm"
          data-testid="empty-state-create-space"
          onClick={onCreateSpace}
        >
          + Create your first space
        </Button>
        <Button
          variant="secondary"
          size="sm"
          data-testid="empty-state-try-sample"
          onClick={onTrySampleDrawer}
        >
          Try sample drawer
        </Button>
      </div>
    </Panel>
  </div>
);

const renderResolution = ({
  resolution,
  template,
  constraints,
  wireframeEnabled,
  zoomLevel,
  panOffset,
  isShortcutsOpen,
  onPanChange,
  onViewportChange,
  onCreateSpace,
  onTrySampleDrawer,
}: ResolutionProps): React.ReactElement => {
  if (resolution.kind === "none") {
    return (
      <EmptyStateOnboarding
        onCreateSpace={onCreateSpace}
        onTrySampleDrawer={onTrySampleDrawer}
      />
    );
  }
  if (resolution.kind === "missing-template") {
    return (
      <div
        data-testid="layout-error-missing-template"
        className={styles.missingTemplate}
      >
        Selected space references missing template: {resolution.templateId}
      </div>
    );
  }
  return (
    <ResolvedCanvas
      result={resolution.result}
      unresolvedBinIds={resolution.unresolvedBinIds}
      template={template}
      constraints={constraints}
      wireframeEnabled={wireframeEnabled}
      zoomLevel={zoomLevel}
      panOffset={panOffset}
      isShortcutsOpen={isShortcutsOpen}
      onPanChange={onPanChange}
      onViewportChange={onViewportChange}
    />
  );
};

const solverStatusMessage = (run: SolverRunState): string => {
  if (run.status === "running") return "Solving layout…";
  if (run.status === "error") {
    return `Solver failed: ${run.errorMessage ?? run.errorCode ?? "Unable to solve layout."}`;
  }
  if (run.solverStatus === "INFEASIBLE") return "No feasible layout found.";
  if (run.solverStatus === "FEASIBLE") return "Feasible layout found.";
  return "Layout solved.";
};

const solverElapsedTime = (run: SolverRunState): string =>
  run.wallTimeMs === undefined ? "" : ` (${Math.round(run.wallTimeMs)} ms)`;

const selectDisplayedSolverRun = (
  state: AppState,
): SolverRunState | undefined => {
  const run = selectActiveSolverRun(state);
  return run?.status === "solved" &&
    state.solverResultsBySpace[run.spaceId] === undefined
    ? undefined
    : run;
};

const binDisplayName = (id: string): string => lookupBin(id)?.name ?? id;

const formatFailureMessage = (failure: ConstraintFailure): string => {
  switch (failure.reason) {
    case "hardMin":
      return `${binDisplayName(failure.binId)}: required ${failure.required}, placed ${failure.placed} (hard minimum)`;
    case "softMin":
      return `${binDisplayName(failure.binId)}: target ${failure.required}, placed ${failure.placed} (soft minimum)`;
    case "heightOverflow":
      return `${binDisplayName(failure.binId)}: height ${failure.binHeight} in exceeds space height ${failure.spaceHeight} in`;
    case "weightOverflow":
      return `Total weight ${failure.actualWeightLbs} lbs exceeds max weight ${failure.maxWeightLbs} lbs`;
  }
};

const PackingFailuresBanner: React.FC<{
  readonly resolution: LayoutResolution;
}> = ({ resolution }) => {
  if (resolution.kind !== "resolved") return null;
  const { validity, metrics } = resolution.result;
  if (metrics.failures.length === 0) return null;

  return (
    <div
      data-testid="packing-failures-banner"
      className={styles.failuresBanner}
    >
      <div className={styles.failuresHeader}>
        <span
          aria-hidden="true"
          className={`${styles.validityDot} ${validityDotClassName[validity]}`}
        />
        <span>
          {validity === "invalid"
            ? "Layout constraints not met"
            : "Partial layout"}
        </span>
      </div>
      <ul className={styles.failuresList}>
        {metrics.failures.map((failure, index) => (
          <li
            key={`${failure.reason}-${"binId" in failure ? failure.binId : "space"}-${index}`}
          >
            {formatFailureMessage(failure)}
          </li>
        ))}
      </ul>
    </div>
  );
};

const SolverStatus: React.FC<{
  readonly run: SolverRunState | undefined;
}> = ({ run }) => {
  const clearSolverState = useStore((state) => state.clearSolverState);
  if (run === undefined || run.status === "idle") return null;
  const finished = run.status === "solved" || run.status === "error";

  return (
    <div className={styles.solverStatus} data-testid="solver-status">
      <span role={run.status === "error" ? "alert" : "status"}>
        {solverStatusMessage(run)}
        {finished && solverElapsedTime(run)}
      </span>
      {finished && (
        <Button
          size="sm"
          variant="secondary"
          onClick={() => clearSolverState(run.spaceId)}
        >
          {run.status === "error" ? "Dismiss solver error" : "Use preview"}
        </Button>
      )}
    </div>
  );
};

const SHORTCUT_ITEMS: readonly {
  readonly keyLabel: string;
  readonly description: string;
}[] = [
  { keyLabel: "?", description: "Toggle keyboard shortcuts" },
  { keyLabel: "R", description: "Reset viewport" },
  { keyLabel: "2", description: "Switch to 2D view" },
  { keyLabel: "3", description: "Switch to 3D wireframe view" },
  { keyLabel: "Esc", description: "Clear selection or close popover" },
];

const supportsNativePopover = (): boolean =>
  typeof HTMLElement !== "undefined" &&
  typeof HTMLElement.prototype.showPopover === "function";

const ShortcutsPopover: React.FC<{
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}> = ({ open, onOpenChange }) => {
  const popoverRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const nativePopover = supportsNativePopover();

  useEffect(() => {
    const el = popoverRef.current;
    if (!nativePopover || !el || !open) return;

    const handleToggle = () => {
      onOpenChange(el.matches(":popover-open"));
    };
    el.addEventListener("toggle", handleToggle);
    if (!el.matches(":popover-open")) {
      el.showPopover();
    }
    return () => {
      el.removeEventListener("toggle", handleToggle);
      if (el.matches(":popover-open")) {
        el.hidePopover();
      }
    };
  }, [nativePopover, open, onOpenChange]);

  useEffect(() => {
    if (nativePopover || !open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false);
      }
    };
    const handleMouseDown = (event: MouseEvent) => {
      const el = popoverRef.current;
      if (el && event.target instanceof Node && !el.contains(event.target)) {
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handleMouseDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handleMouseDown);
    };
  }, [nativePopover, open, onOpenChange]);

  if (!open) {
    return null;
  }

  return (
    <div
      ref={popoverRef}
      popover="auto"
      role="dialog"
      aria-labelledby={titleId}
      data-testid="shortcuts-popover"
      className={styles.shortcutsPopover}
    >
      <div className={styles.shortcutsHeader}>
        <h2 id={titleId} className={styles.shortcutsTitle}>
          Keyboard shortcuts
        </h2>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-label="Close keyboard shortcuts"
          onClick={() => onOpenChange(false)}
        >
          ×
        </Button>
      </div>
      <dl className={styles.shortcutsList}>
        {SHORTCUT_ITEMS.map((item) => (
          <div key={item.keyLabel} className={styles.shortcutRow}>
            <dt>
              <kbd className={styles.shortcutKey}>{item.keyLabel}</kbd>
            </dt>
            <dd>{item.description}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
};

const shouldIgnoreCanvasShortcut = (
  event: KeyboardEvent,
  isCreateSpaceOpen: boolean,
): boolean =>
  event.defaultPrevented ||
  event.ctrlKey ||
  event.metaKey ||
  event.altKey ||
  isCreateSpaceOpen ||
  hasOpenModalDialog() ||
  isEditableEventTarget(event.target) ||
  isEditableEventTarget(document.activeElement);

const getCanvasShortcutAction = (
  key: string,
  actions: {
    readonly toggleShortcuts: () => void;
    readonly resetViewport: () => void;
    readonly show2D: () => void;
    readonly show3D: () => void;
  },
): (() => void) | null => {
  switch (key) {
    case "?":
      return actions.toggleShortcuts;
    case "r":
    case "R":
      return actions.resetViewport;
    case "2":
      return actions.show2D;
    case "3":
      return actions.show3D;
    default:
      return null;
  }
};

const resolveActiveSpaceAndTemplate = (
  spaces: AppState["spaces"],
  activeSpaceId: AppState["activeSpaceId"],
  templatesById: AppState["templatesById"],
): {
  readonly activeSpace: AppState["spaces"][number] | null;
  readonly activeTemplate: SpaceTemplate | null;
} => {
  const activeSpace = activeSpaceId
    ? (spaces.find((s) => s.id === activeSpaceId) ?? null)
    : null;
  const activeTemplate = activeSpace
    ? (templatesById[activeSpace.templateId] ?? null)
    : null;
  return { activeSpace, activeTemplate };
};

const isSpaceSolvable = (
  space: AppState["spaces"][number] | null,
  template: SpaceTemplate | null,
  constraintCount: number,
  resolutionKind: LayoutResolution["kind"],
): boolean =>
  space !== null &&
  template !== null &&
  constraintCount > 0 &&
  resolutionKind === "resolved";

export const LayoutCanvas: React.FC = () => {
  const activeSpaceId = useStore((state) => state.activeSpaceId);
  const spaces = useStore((state) => state.spaces);
  const templatesById = useStore((state) => state.templatesById);
  const solverResultsBySpace = useStore((state) => state.solverResultsBySpace);
  const solverRun = useStore(selectDisplayedSolverRun);
  const addTemplate = useStore((state) => state.addTemplate);
  const addSpace = useStore((state) => state.addSpace);
  const setActiveSpace = useStore((state) => state.setActiveSpace);
  const startSolverRun = useStore((state) => state.startSolverRun);
  const handleSolverEvent = useStore((state) => state.handleSolverEvent);

  const [wireframeEnabled, setWireframeEnabled] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isCreateSpaceOpen, setIsCreateSpaceOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);

  const resolution = useMemo(
    () =>
      selectPackedLayout({
        spaces,
        activeSpaceId,
        templatesById,
        solverResultsBySpace,
      }),
    [spaces, activeSpaceId, templatesById, solverResultsBySpace],
  );

  const { activeSpace, activeTemplate } = resolveActiveSpaceAndTemplate(
    spaces,
    activeSpaceId,
    templatesById,
  );
  const constraints = useMemo(
    () => (activeSpace ? Object.values(activeSpace.constraints) : []),
    [activeSpace],
  );

  const handleZoomIn = () => setZoomLevel((z) => clampZoom(z * 1.25));
  const handleZoomOut = () => setZoomLevel((z) => clampZoom(z / 1.25));
  const handleFit = useCallback(() => {
    setZoomLevel(1);
    setPanOffset({ x: 0, y: 0 });
  }, []);
  const handleViewportChange = useCallback(
    (nextZoom: number, nextPan: { readonly x: number; readonly y: number }) => {
      setZoomLevel(nextZoom);
      setPanOffset(nextPan);
    },
    [],
  );
  const handleToggleWireframe = () =>
    setWireframeEnabled((enabled) => !enabled);
  const handleToggleShortcuts = useCallback(
    () => setIsShortcutsOpen((open) => !open),
    [],
  );
  const handleTrySampleDrawer = () => {
    const { template, space } = buildStarterDrawer(DEFAULT_STARTER_DRAWER);
    addTemplate(template);
    addSpace(space);
    setActiveSpace(space.id);
  };
  const handleSolveLayout = useCallback(() => {
    if (!activeSpace || !activeTemplate) return;
    defaultSolverClient.solveSpace(activeSpace, activeTemplate, {
      startSolverRun,
      handleSolverEvent,
    });
  }, [activeSpace, activeTemplate, startSolverRun, handleSolverEvent]);
  const isSolving = solverRun?.status === "running";
  const canSolve = isSpaceSolvable(
    activeSpace,
    activeTemplate,
    constraints.length,
    resolution.kind,
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreCanvasShortcut(event, isCreateSpaceOpen)) {
        return;
      }
      const action = getCanvasShortcutAction(event.key, {
        toggleShortcuts: handleToggleShortcuts,
        resetViewport: handleFit,
        show2D: () => setWireframeEnabled(false),
        show3D: () => setWireframeEnabled(true),
      });
      if (!action) return;
      event.preventDefault();
      action();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleFit, handleToggleShortcuts, isCreateSpaceOpen]);

  return (
    <div className={styles.container} data-testid="layout-canvas-container">
      <Toolbar
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFit={handleFit}
        wireframeEnabled={wireframeEnabled}
        onToggleWireframe={handleToggleWireframe}
        onSolve={handleSolveLayout}
        solveDisabled={!canSolve || isSolving}
        isSolving={isSolving}
        shortcutsOpen={isShortcutsOpen}
        onToggleShortcuts={handleToggleShortcuts}
      />
      {resolution.kind === "resolved" && <SolverStatus run={solverRun} />}
      <PackingFailuresBanner resolution={resolution} />
      <div
        data-testid="layout-viewport"
        role="region"
        aria-label="Layout viewport"
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable viewport must be keyboard focusable for WCAG 2.1.1
        tabIndex={0}
        aria-busy={solverRun?.status === "running"}
        className={styles.viewport}
      >
        {renderResolution({
          resolution,
          template: activeTemplate,
          constraints,
          wireframeEnabled,
          zoomLevel,
          panOffset,
          isShortcutsOpen,
          onPanChange: setPanOffset,
          onViewportChange: handleViewportChange,
          onCreateSpace: () => setIsCreateSpaceOpen(true),
          onTrySampleDrawer: handleTrySampleDrawer,
        })}
      </div>
      <ShortcutsPopover
        open={isShortcutsOpen}
        onOpenChange={setIsShortcutsOpen}
      />
      <CreateSpaceDialog
        isOpen={isCreateSpaceOpen}
        onClose={() => setIsCreateSpaceOpen(false)}
      />
    </div>
  );
};
