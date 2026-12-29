import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";

/**
 * Edges of a rectangle in integer micrometres. Fill does many thousands of
 * rectangle operations for each change, so it validates a {@link Rect} only at
 * its input and output.
 */
export type FillBox = {
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
};

export const toFillBox = (rect: Rect): FillBox => ({
  x0: rect.x,
  y0: rect.y,
  x1: rect.x + rect.width,
  y1: rect.y + rect.height,
});

export const toFillRect = ({ x0, y0, x1, y1 }: FillBox): Rect =>
  createRect(
    micrometres(x0),
    micrometres(y0),
    micrometres(x1 - x0),
    micrometres(y1 - y0),
  );

export const boxArea = ({ x0, y0, x1, y1 }: FillBox): number =>
  (x1 - x0) * (y1 - y0);

export const totalBoxArea = (boxes: readonly FillBox[]): number =>
  boxes.reduce((total, box) => total + boxArea(box), 0);

export const isEmptyBox = ({ x0, y0, x1, y1 }: FillBox): boolean =>
  x1 <= x0 || y1 <= y0;

export const boxesOverlap = (a: FillBox, b: FillBox): boolean =>
  a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

const boxContains = (outer: FillBox, inner: FillBox): boolean =>
  inner.x0 >= outer.x0 &&
  inner.y0 >= outer.y0 &&
  inner.x1 <= outer.x1 &&
  inner.y1 <= outer.y1;

export const clipBox = (a: FillBox, b: FillBox): FillBox | null =>
  boxesOverlap(a, b)
    ? {
        x0: Math.max(a.x0, b.x0),
        y0: Math.max(a.y0, b.y0),
        x1: Math.min(a.x1, b.x1),
        y1: Math.min(a.y1, b.y1),
      }
    : null;

const clipAll = (
  boxes: readonly FillBox[],
  bounds: FillBox,
): readonly FillBox[] =>
  boxes.flatMap((box) => {
    const clipped = clipBox(box, bounds);
    return clipped === null ? [] : [clipped];
  });

/** `base` without `cut`, as disjoint strips. The top and bottom own corners. */
const cutBox = (base: FillBox, cut: FillBox): readonly FillBox[] => {
  const inner = clipBox(base, cut);
  if (inner === null) return [base];
  return [
    { ...base, y1: inner.y0 },
    { ...base, y0: inner.y1 },
    { x0: base.x0, x1: inner.x0, y0: inner.y0, y1: inner.y1 },
    { x0: inner.x1, x1: base.x1, y0: inner.y0, y1: inner.y1 },
  ].filter((box) => !isEmptyBox(box));
};

/** Two disjoint parts of the disjoint `regions`: inside `cuts`, and the rest. */
export const takeBoxes = (
  regions: readonly FillBox[],
  cuts: readonly FillBox[],
): { readonly taken: readonly FillBox[]; readonly rest: readonly FillBox[] } =>
  cuts.reduce<{
    readonly taken: readonly FillBox[];
    readonly rest: readonly FillBox[];
  }>(
    (state, cut) => {
      const inside = clipAll(state.rest, cut);
      return inside.length === 0
        ? state
        : {
            taken: [...state.taken, ...inside],
            rest: state.rest.flatMap((box) => cutBox(box, cut)),
          };
    },
    { taken: [], rest: regions },
  );

/** The pieces of `free` on each side of `cut`, at full length. */
const sidesOf = (free: FillBox, cut: FillBox): readonly FillBox[] =>
  [
    { ...free, x1: cut.x0 },
    { ...free, x0: cut.x1 },
    { ...free, y1: cut.y0 },
    { ...free, y0: cut.y1 },
  ].filter((box) => !isEmptyBox(box) && boxContains(free, box));

/**
 * Update a set of maximal empty rectangles with one more obstacle. The result
 * is again the set of all maximal empty rectangles, which can overlap.
 */
export const splitFree = (
  free: readonly FillBox[],
  cut: FillBox,
): readonly FillBox[] => {
  const hit = free.filter((box) => boxesOverlap(box, cut));
  if (hit.length === 0) return free;
  const kept = free.filter((box) => !boxesOverlap(box, cut));
  const pieces = hit.flatMap((box) => sidesOf(box, cut));
  const maximal = pieces.filter(
    (piece, index) =>
      !kept.some((box) => boxContains(box, piece)) &&
      !pieces.some(
        (other, at) =>
          at !== index &&
          boxContains(other, piece) &&
          (at < index || !boxContains(piece, other)),
      ),
  );
  return [...kept, ...maximal];
};

/** All maximal rectangles of `container` that no obstacle overlaps. */
export const maximalEmptyBoxes = (
  container: FillBox,
  obstacles: readonly FillBox[],
): readonly FillBox[] =>
  obstacles.reduce(splitFree, isEmptyBox(container) ? [] : [container]);

/** True when the disjoint or overlapping `boxes` together contain `box`. */
export const coverBox = (boxes: readonly FillBox[], box: FillBox): boolean =>
  takeBoxes([box], boxes).rest.length === 0;

/** The smallest box around one or more boxes. */
export const boundsOf = (boxes: readonly FillBox[]): FillBox => ({
  x0: Math.min(...boxes.map((box) => box.x0)),
  y0: Math.min(...boxes.map((box) => box.y0)),
  x1: Math.max(...boxes.map((box) => box.x1)),
  y1: Math.max(...boxes.map((box) => box.y1)),
});

/** All maximal rectangles in the union of `boxes`. */
export const maximalBoxesIn = (
  boxes: readonly FillBox[],
): readonly FillBox[] => {
  if (boxes.length < 2) return boxes;
  const bounds = boundsOf(boxes);
  return maximalEmptyBoxes(bounds, takeBoxes([bounds], boxes).rest);
};

/** True when the two boxes have a part of an edge in common and do not overlap. */
export const sharesEdge = (a: FillBox, b: FillBox): boolean => {
  const overlapX = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0);
  const overlapY = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
  return (overlapX === 0 && overlapY > 0) || (overlapY === 0 && overlapX > 0);
};
