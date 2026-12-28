import type { PrintBedSplitStrategy } from "@storagemaxxing/domain/GridInstallation";
import type { Micrometres } from "@storagemaxxing/geometry/Micrometres";
import {
  rectBottom,
  rectRight,
  type Rect,
} from "@storagemaxxing/geometry/Outline";

/** Tiles of one size. `long` and `short` are in grid cells. */
export type BomTileSize = {
  readonly long: number;
  readonly short: number;
  readonly count: number;
};

/** Seams of one length, in shared grid cells. */
export type BomSeam = { readonly cells: number; readonly count: number };

export type BomTiling = {
  readonly tiles: readonly BomTileSize[];
  readonly seams: readonly BomSeam[];
  /** True when the split has no tile, or a tile without a whole cell. */
  readonly isIncomplete: boolean;
};

const tileSize = (x: number, y: number, count: number): BomTileSize => ({
  long: Math.max(x, y),
  short: Math.min(x, y),
  count,
});

const wholeCells = (length: number, pitch: Micrometres): number =>
  Math.floor(length / pitch);

/** `total` cells as segments of `max` cells and one remainder. */
const segments = (total: number, max: number): readonly BomSeam[] =>
  [
    { cells: max, count: Math.floor(total / max) },
    { cells: total % max, count: 1 },
  ].filter(({ cells, count }) => cells > 0 && count > 0);

const segmentCount = (items: readonly BomSeam[]): number =>
  items.reduce((sum, item) => sum + item.count, 0);

/** Calculated from the counts, so that a large grid costs no more memory. */
const uniformTiling = (
  cellsX: number,
  cellsY: number,
  maxX: number,
  maxY: number,
): BomTiling => {
  const alongX = segments(cellsX, maxX);
  const alongY = segments(cellsY, maxY);
  const boundariesX = segmentCount(alongX) - 1;
  const boundariesY = segmentCount(alongY) - 1;
  const seamsAt = (along: readonly BomSeam[], boundaries: number) =>
    along.map(({ cells, count }) => ({ cells, count: count * boundaries }));
  return {
    tiles: alongX.flatMap((x) =>
      alongY.map((y) => tileSize(x.cells, y.cells, x.count * y.count)),
    ),
    seams: [
      ...seamsAt(alongY, boundariesX),
      ...seamsAt(alongX, boundariesY),
    ].filter((seam) => seam.count > 0),
    isIncomplete: false,
  };
};

const overlap = (a0: number, a1: number, b0: number, b1: number): number =>
  Math.min(a1, b1) - Math.max(a0, b0);

/** Length of the edge that two adjacent tiles share. */
const sharedEdge = (a: Rect, b: Rect): number => {
  if (rectRight(a) === b.x || rectRight(b) === a.x) {
    return overlap(a.y, rectBottom(a), b.y, rectBottom(b));
  }
  if (rectBottom(a) === b.y || rectBottom(b) === a.y) {
    return overlap(a.x, rectRight(a), b.x, rectRight(b));
  }
  return 0;
};

const customTiling = (
  extents: readonly Rect[],
  pitch: Micrometres,
): BomTiling => {
  const sizes = extents.map((rect) =>
    tileSize(wholeCells(rect.width, pitch), wholeCells(rect.height, pitch), 1),
  );
  const tiles = sizes.filter((size) => size.short > 0);
  return {
    tiles,
    seams: extents
      .flatMap((a, index) =>
        extents
          .slice(index + 1)
          .map((b) => wholeCells(sharedEdge(a, b), pitch)),
      )
      .filter((cells) => cells > 0)
      .map((cells) => ({ cells, count: 1 })),
    isIncomplete: tiles.length === 0 || tiles.length < sizes.length,
  };
};

/** The tiles and seams of one grid installation. */
export const splitIntoTiles = (
  extent: Rect,
  strategy: PrintBedSplitStrategy,
  pitch: Micrometres,
): BomTiling => {
  if (strategy.kind === "custom") {
    return customTiling(strategy.tileExtents, pitch);
  }
  const cellsX = wholeCells(extent.width, pitch);
  const cellsY = wholeCells(extent.height, pitch);
  if (cellsX === 0 || cellsY === 0) {
    return { tiles: [], seams: [], isIncomplete: true };
  }
  return strategy.kind === "none"
    ? uniformTiling(cellsX, cellsY, cellsX, cellsY)
    : uniformTiling(
        cellsX,
        cellsY,
        strategy.maxTileCellsX,
        strategy.maxTileCellsY,
      );
};
