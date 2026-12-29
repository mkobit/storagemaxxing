import type { Micrometres } from "./Micrometres";
import {
  rectArea,
  rectBottom,
  rectRight,
  type Outline,
  type Rect,
} from "./Outline";
import { intersectRects, subtractRects } from "./Partition";

/**
 * A set of points: rectangles that do not overlap each other. It can have any
 * shape that rectangles can make, for example an L, and more than one piece.
 */
export type Region = readonly Rect[];

/** The points of an outline. A new kind of outline must be added here. */
export const outlineRegion = (outline: Outline): Region => {
  switch (outline.kind) {
    case "rect":
      return rectArea(outline) === 0 ? [] : [outline];
  }
};

export const regionArea = (region: Region): number =>
  region.reduce((total, rect) => total + rectArea(rect), 0);

export const intersectRegions = (a: Region, b: Region): Region =>
  a.flatMap((first) =>
    b.flatMap((second) => intersectRects(first, second) ?? []),
  );

/** The points of `base` that are not in `cut`. */
export const subtractRegion = (base: Region, cut: Region): Region =>
  base.flatMap((rect) => subtractRects(rect, cut));

/** True when each point of `inner` is in `outer`. The edges can touch. */
export const regionContains = (outer: Region, inner: Region): boolean =>
  subtractRegion(inner, outer).length === 0;

const shareEdge = (a: Rect, b: Rect): boolean => {
  const acrossX =
    Math.min(rectRight(a), rectRight(b)) > Math.max(a.x, b.x) &&
    (rectBottom(a) === b.y || rectBottom(b) === a.y);
  const acrossY =
    Math.min(rectBottom(a), rectBottom(b)) > Math.max(a.y, b.y) &&
    (rectRight(a) === b.x || rectRight(b) === a.x);
  return acrossX || acrossY;
};

/** The piece of `region` that contains its first rectangle. */
const firstPiece = (region: Region): Region =>
  region.reduce<Region>(
    (piece) => [
      ...piece,
      ...region.filter(
        (rect) =>
          !piece.includes(rect) &&
          piece.some((other) => shareEdge(rect, other)),
      ),
    ],
    region.slice(0, 1),
  );

/** The connected pieces of a region. Pieces that touch at a corner are apart. */
export const regionPieces = (region: Region): readonly Region[] => {
  if (region.length === 0) return [];
  const piece = firstPiece(region);
  return [piece, ...regionPieces(region.filter((r) => !piece.includes(r)))];
};

/** True when the two outlines have an area in common, not only an edge. */
export const outlinesOverlap = (a: Outline, b: Outline): boolean =>
  intersectRegions(outlineRegion(a), outlineRegion(b)).length > 0;

/** True when `inner` is fully inside `outer`. The edges can touch. */
export const outlineContains = (outer: Outline, inner: Outline): boolean =>
  regionContains(outlineRegion(outer), outlineRegion(inner));

/**
 * True when the point is in the outline. A point on the right or the bottom
 * edge is outside, so that a point on a shared edge is in only one of the two.
 */
export const outlineContainsPoint = (
  outline: Outline,
  { x, y }: { readonly x: Micrometres; readonly y: Micrometres },
): boolean =>
  outlineRegion(outline).some(
    (rect) =>
      x >= rect.x && x < rectRight(rect) && y >= rect.y && y < rectBottom(rect),
  );
