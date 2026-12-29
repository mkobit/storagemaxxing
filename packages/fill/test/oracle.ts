import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import { findGridById } from "@storagemaxxing/catalog/catalogLookup";
import { gridRects } from "@storagemaxxing/domain/gridFrame";
import type { Gap } from "@storagemaxxing/domain/Gap";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import {
  outlineArea,
  rectRight,
  rectBottom,
  type Rect,
} from "@storagemaxxing/geometry/Outline";
import { rectContains, rectsOverlap } from "@storagemaxxing/geometry/Partition";
import type { SpaceFill } from "../src/FillLayout";
import { CATALOG } from "./fixtures";

export const footprint = (
  placedPart: PlacedPart,
  fill: SpaceFill,
  catalog = CATALOG,
) => {
  const result = placedPartFootprint(placedPart, catalog, fill.grids);
  if (!result.ok) throw new Error(result.reason);
  return result;
};

/** The cells of each grid, as rectangles on the space. */
export const gridCells = ({
  grids,
}: Pick<SpaceFill, "grids">): readonly (readonly Rect[])[] =>
  grids.map((grid) => {
    const pitch = findGridById(CATALOG.grids, grid.gridId)?.pitch;
    if (pitch === undefined) throw new Error("unknown grid");
    return gridRects(grid, pitch);
  });

/**
 * Cut the space at each edge and count what covers each piece. Each piece
 * must have part bodies and no gap, or exactly one gap.
 */
export const badPieces = (
  bounds: Rect,
  bodies: readonly Rect[],
  gaps: readonly Gap[],
): number => {
  const rects = [bounds, ...bodies, ...gaps.map((gap) => gap.outline)];
  const edges = (values: readonly number[], from: number, to: number) =>
    [...new Set(values)]
      .filter((v) => v >= from && v <= to)
      .sort((a, b) => a - b);
  const xs = edges(
    rects.flatMap((r) => [r.x, rectRight(r)]),
    bounds.x,
    rectRight(bounds),
  );
  const ys = edges(
    rects.flatMap((r) => [r.y, rectBottom(r)]),
    bounds.y,
    rectBottom(bounds),
  );
  const covers = (r: Rect, x: number, y: number) =>
    x >= r.x && x < rectRight(r) && y >= r.y && y < rectBottom(r);
  return xs.slice(0, -1).reduce(
    (bad, x) =>
      bad +
      ys.slice(0, -1).filter((y) => {
        const gapCount = gaps.filter((g) => covers(g.outline, x, y)).length;
        const used = bodies.some((body) => covers(body, x, y));
        return gapCount !== (used ? 0 : 1);
      }).length,
    0,
  );
};

export const gapArea = (gaps: readonly Gap[], reason: Gap["reason"]): number =>
  gaps
    .filter((gap) => gap.reason === reason)
    .reduce((total, gap) => total + outlineArea(gap.outline), 0);

export const overlapsAny = (rect: Rect, others: readonly Rect[]): boolean =>
  others.some((other) => rectsOverlap(rect, other));

export const isInside = rectContains;
