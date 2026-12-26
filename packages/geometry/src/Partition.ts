import { maxUm, minUm, subUm } from "./Micrometres";
import {
  createRect,
  rectArea,
  rectBottom,
  rectRight,
  type Rect,
} from "./Outline";

/** Exact 100% partition of a container {@link Rect} into disjoint cuts and remainder strips. */
export type SpacePartition = {
  readonly container: Rect;
  readonly cuts: readonly Rect[];
  readonly remainder: readonly Rect[];
  readonly coveredArea: number;
  readonly remainderArea: number;
  readonly totalArea: number;
};

const isNonEmptyRect = (rect: Rect): boolean =>
  rect.width > 0 && rect.height > 0;

/** True when two rectangles share positive interior area (touching edges return `false`). */
export const rectsOverlap = (a: Rect, b: Rect): boolean =>
  a.x < rectRight(b) &&
  b.x < rectRight(a) &&
  a.y < rectBottom(b) &&
  b.y < rectBottom(a);

/** True when `inner` lies completely within `outer` (closed boundary). */
export const rectContains = (outer: Rect, inner: Rect): boolean =>
  inner.x >= outer.x &&
  inner.y >= outer.y &&
  rectRight(inner) <= rectRight(outer) &&
  rectBottom(inner) <= rectBottom(outer);

/** Positive-area intersection of two rectangles, or `null` when disjoint or touching. */
export const intersectRects = (a: Rect, b: Rect): Rect | null => {
  const x = maxUm(a.x, b.x);
  const y = maxUm(a.y, b.y);
  const right = minUm(rectRight(a), rectRight(b));
  const bottom = minUm(rectBottom(a), rectBottom(b));
  return x < right && y < bottom
    ? createRect(x, y, subUm(right, x), subUm(bottom, y))
    : null;
};

/**
 * Subtract `cut` from `base` using deterministic **horizontal-owns-corner** ownership.
 *
 * Returns up to 4 pairwise-disjoint non-empty strips whose areas sum exactly to
 * `rectArea(base) - rectArea(intersectRects(base, cut))`:
 * 1. Top strip (full width of `base`, owns top corners)
 * 2. Bottom strip (full width of `base`, owns bottom corners)
 * 3. Left strip (height trimmed to the intersection)
 * 4. Right strip (height trimmed to the intersection)
 */
export const subtractRect = (base: Rect, cut: Rect): readonly Rect[] => {
  if (!isNonEmptyRect(base)) return [];
  const inter = intersectRects(base, cut);
  if (inter === null) return [base];

  const top = createRect(base.x, base.y, base.width, subUm(inter.y, base.y));
  const bottom = createRect(
    base.x,
    rectBottom(inter),
    base.width,
    subUm(rectBottom(base), rectBottom(inter)),
  );
  const left = createRect(
    base.x,
    inter.y,
    subUm(inter.x, base.x),
    inter.height,
  );
  const right = createRect(
    rectRight(inter),
    inter.y,
    subUm(rectRight(base), rectRight(inter)),
    inter.height,
  );

  return [top, bottom, left, right].filter(isNonEmptyRect);
};

/** Subtract all `cuts` from `base`, keeping pairwise-disjoint non-empty remainder strips. */
export const subtractRects = (
  base: Rect,
  cuts: readonly Rect[],
): readonly Rect[] =>
  cuts.reduce<readonly Rect[]>(
    (remaining, cut) => remaining.flatMap((rect) => subtractRect(rect, cut)),
    isNonEmptyRect(base) ? [base] : [],
  );

const sumAreas = (rects: readonly Rect[]): number =>
  rects.reduce((total, rect) => total + rectArea(rect), 0);

const applyCutToRemainder = (
  state: {
    readonly applied: readonly Rect[];
    readonly remainder: readonly Rect[];
  },
  cut: Rect,
): {
  readonly applied: readonly Rect[];
  readonly remainder: readonly Rect[];
} => {
  const newCuts = state.remainder
    .map((free) => intersectRects(free, cut))
    .filter((rect): rect is Rect => rect !== null);
  if (newCuts.length === 0) return state;
  return {
    applied: [...state.applied, ...newCuts],
    remainder: state.remainder.flatMap((free) => subtractRect(free, cut)),
  };
};

/**
 * Partition `container` into pairwise-disjoint `cuts` and `remainder` strips.
 *
 * Guarantees:
 * - Every rect in `[...cuts, ...remainder]` has positive area and lies inside `container`.
 * - Every pair of rects in `[...cuts, ...remainder]` has `0 µm²` overlap.
 * - `coveredArea + remainderArea === totalArea` (exact 100%).
 * - Remainder strips follow deterministic horizontal-owns-corner ownership.
 */
export const partitionSpace = (
  container: Rect,
  cuts: readonly Rect[],
): SpacePartition => {
  const initialRemainder = isNonEmptyRect(container) ? [container] : [];
  const { applied, remainder } = cuts.reduce(applyCutToRemainder, {
    applied: [],
    remainder: initialRemainder,
  });
  const coveredArea = sumAreas(applied);
  const remainderArea = sumAreas(remainder);
  const totalArea = rectArea(container);
  return {
    container,
    cuts: applied,
    remainder,
    coveredArea,
    remainderArea,
    totalArea,
  };
};
