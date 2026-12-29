import { cellBounds, cellsToRect } from "@storagemaxxing/domain/gridFrame";
import type { CellSize, LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import {
  maxUm,
  minUm,
  mulUm,
  subUm,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import {
  createRect,
  rectArea,
  rectBottom,
  rectRight,
  type Rect,
} from "@storagemaxxing/geometry/Outline";
import {
  intersectRegions,
  regionArea,
  subtractRegion,
  type Region,
} from "@storagemaxxing/geometry/Region";

/** Plates of one size. `long` and `short` are in grid cells. */
export type BomPlateSize = {
  readonly long: number;
  readonly short: number;
  readonly count: number;
};

/** Seams of one length, in shared grid cells. */
export type BomSeam = { readonly cells: number; readonly count: number };

export type BomPlates = {
  readonly plates: readonly BomPlateSize[];
  readonly seams: readonly BomSeam[];
};

const plateSize = (x: number, y: number, count: number): BomPlateSize => ({
  long: Math.max(x, y),
  short: Math.min(x, y),
  count,
});

/** `total` cells as segments of `max` cells and one remainder. */
const segments = (total: number, max: number): readonly BomSeam[] =>
  [
    { cells: max, count: Math.floor(total / max) },
    { cells: total % max, count: 1 },
  ].filter(({ cells, count }) => cells > 0 && count > 0);

const segmentCount = (items: readonly BomSeam[]): number =>
  items.reduce((sum, item) => sum + item.count, 0);

/** Calculated from the counts, so that a large base costs no more memory. */
const uniformPlates = (size: CellSize, largest: CellSize): BomPlates => {
  const alongX = segments(size.x, largest.x);
  const alongY = segments(size.y, largest.y);
  const seamsAt = (along: readonly BomSeam[], boundaries: number) =>
    along.map(({ cells, count }) => ({ cells, count: count * boundaries }));
  return {
    plates: alongX.flatMap((x) =>
      alongY.map((y) => plateSize(x.cells, y.cells, x.count * y.count)),
    ),
    seams: [
      ...seamsAt(alongY, segmentCount(alongX) - 1),
      ...seamsAt(alongX, segmentCount(alongY) - 1),
    ].filter((seam) => seam.count > 0),
  };
};

const lower = (a: number, b: number): number => a - b;

/** Each rectangle that has its sides on the sides of the region. */
const candidateRects = (region: Region): readonly Rect[] => {
  const edges = (values: readonly Micrometres[]) =>
    [...new Set(values)].toSorted(lower);
  const xs = edges(region.flatMap((rect) => [rect.x, rectRight(rect)]));
  const ys = edges(region.flatMap((rect) => [rect.y, rectBottom(rect)]));
  return xs.flatMap((x, i) =>
    xs
      .slice(i + 1)
      .flatMap((right) =>
        ys.flatMap((y, j) =>
          ys
            .slice(j + 1)
            .map((bottom) =>
              createRect(x, y, subUm(right, x), subUm(bottom, y)),
            ),
        ),
      ),
  );
};

/** Rectangles that cover the region, with the largest one first. */
const largestRects = (region: Region): readonly Rect[] => {
  if (region.length <= 1) return region;
  const [largest] = candidateRects(region)
    .toSorted((a, b) => rectArea(b) - rectArea(a))
    .filter(
      (rect) => regionArea(intersectRegions([rect], region)) === rectArea(rect),
    );
  return [largest, ...largestRects(subtractRegion(region, [largest]))];
};

const overlap = (
  a: readonly [Micrometres, Micrometres],
  b: readonly [Micrometres, Micrometres],
): Micrometres => subUm(minUm(a[1], b[1]), maxUm(a[0], b[0]));

const across = (rect: Rect) => [rect.x, rectRight(rect)] as const;
const along = (rect: Rect) => [rect.y, rectBottom(rect)] as const;

/** One length for each edge that two plates share. */
const sharedEdges = (plates: readonly Rect[]): readonly Micrometres[] => {
  const byLeft = Map.groupBy(plates, (plate) => plate.x);
  const byTop = Map.groupBy(plates, (plate) => plate.y);
  return plates
    .flatMap((plate) => [
      ...(byLeft.get(rectRight(plate)) ?? []).map((next) =>
        overlap(along(plate), along(next)),
      ),
      ...(byTop.get(rectBottom(plate)) ?? []).map((next) =>
        overlap(across(plate), across(next)),
      ),
    ])
    .filter((length) => length > 0);
};

/** The boxes of the largest plate that cover the bounds of a base. */
const plateBoxes = (
  bounds: CellSize,
  largest: CellSize,
  pitch: Micrometres,
): readonly Rect[] => {
  const width = mulUm(pitch, largest.x);
  const depth = mulUm(pitch, largest.y);
  return Array.from({ length: Math.ceil(bounds.x / largest.x) }, (_, x) =>
    Array.from({ length: Math.ceil(bounds.y / largest.y) }, (_, y) =>
      createRect(mulUm(width, x), mulUm(depth, y), width, depth),
    ),
  ).flat();
};

/**
 * The plates and the seams of the base of a grid. The plates have only cells
 * that exist, and the rotation of the grid does not change them.
 */
export const splitIntoPlates = (
  { cells, base }: Pick<LayoutGrid, "cells" | "base">,
  pitch: Micrometres,
): BomPlates => {
  const bounds = cellBounds(cells);
  const size = { x: bounds.columns, y: bounds.rows };
  const limit = base?.largestPlate ?? size;
  const largest = {
    x: Math.min(limit.x, size.x),
    y: Math.min(limit.y, size.y),
  };
  const region = cells.map((rect) => cellsToRect(rect, bounds, pitch));
  const isFull = regionArea(region) === size.x * size.y * pitch ** 2;
  if (isFull) return uniformPlates(size, largest);

  const plates = plateBoxes(size, largest, pitch).flatMap((box) =>
    largestRects(intersectRegions([box], region)),
  );
  return {
    plates: plates.map((rect) =>
      plateSize(rect.width / pitch, rect.height / pitch, 1),
    ),
    seams: sharedEdges(plates).map((length) => ({
      cells: length / pitch,
      count: 1,
    })),
  };
};
