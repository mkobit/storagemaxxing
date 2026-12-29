import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import {
  oppositeTurn,
  turnRect,
  turnSize,
} from "@storagemaxxing/geometry/QuarterTurn";
import type { CellRect, LayoutGrid } from "./LayoutGrid";
import { createUmPoint } from "./UmPoint";

type Frame = Pick<LayoutGrid, "position" | "rotation" | "cells">;

/** The rectangle around all cells of a grid. */
export const cellBounds = (cells: readonly CellRect[]): CellRect => {
  const x = Math.min(...cells.map((rect) => rect.x));
  const y = Math.min(...cells.map((rect) => rect.y));
  return {
    x,
    y,
    columns: Math.max(...cells.map((rect) => rect.x + rect.columns)) - x,
    rows: Math.max(...cells.map((rect) => rect.y + rect.rows)) - y,
  };
};

/** A rectangle of cells, relative to the cell `from`, before a rotation. */
export const cellsToRect = (
  { x, y, columns, rows }: CellRect,
  from: Pick<CellRect, "x" | "y">,
  pitch: number,
): Rect =>
  createRect(
    micrometres((x - from.x) * pitch),
    micrometres((y - from.y) * pitch),
    micrometres(columns * pitch),
    micrometres(rows * pitch),
  );

const shifted = (rect: Rect, x: number, y: number): Rect =>
  createRect(
    micrometres(rect.x + x),
    micrometres(rect.y + y),
    rect.width,
    rect.height,
  );

/** Where a rectangle of cells is on the space. It can be outside the grid. */
export const rectOfCells = (
  { position, rotation, cells }: Frame,
  pitch: number,
  rect: CellRect,
): Rect => {
  const bounds = cellBounds(cells);
  return shifted(
    turnRect(
      cellsToRect(rect, bounds, pitch),
      cellsToRect(bounds, bounds, pitch),
      rotation,
    ),
    position.x,
    position.y,
  );
};

/** The cells of a grid, as rectangles on the space that do not overlap. */
export const gridRects = (grid: Frame, pitch: number): readonly Rect[] =>
  grid.cells.map((rect) => rectOfCells(grid, pitch, rect));

/** The cells of the grid nearest to a rectangle on the space. */
export const cellsAt = (
  { position, rotation, cells }: Frame,
  pitch: number,
  rect: Rect,
): CellRect => {
  const bounds = cellBounds(cells);
  const local = turnRect(
    shifted(rect, -position.x, -position.y),
    turnSize(cellsToRect(bounds, bounds, pitch), rotation),
    oppositeTurn(rotation),
  );
  return {
    x: bounds.x + Math.round(local.x / pitch),
    y: bounds.y + Math.round(local.y / pitch),
    columns: Math.round(local.width / pitch),
    rows: Math.round(local.height / pitch),
  };
};

/**
 * The same grid with the cells at these rectangles. The other cells keep their
 * numbers and their place, so the parts on the grid do not move.
 */
export const withGridRects = (
  grid: LayoutGrid,
  pitch: number,
  rects: readonly Rect[],
): LayoutGrid => ({
  ...grid,
  position: createUmPoint(
    micrometres(Math.min(...rects.map((rect) => rect.x))),
    micrometres(Math.min(...rects.map((rect) => rect.y))),
  ),
  cells: rects.map((rect) => cellsAt(grid, pitch, rect)),
});
