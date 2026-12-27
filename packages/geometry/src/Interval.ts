import { maxUm, minUm, subUm, type Micrometres } from "./Micrometres";

/** Half-open 1D integer interval `[start, end)` in {@link Micrometres}. */
export type Interval = {
  readonly start: Micrometres;
  readonly end: Micrometres;
};

/** Create a half-open {@link Interval} `[start, end)`. */
export const createInterval = (
  start: Micrometres,
  end: Micrometres,
): Interval => ({ start, end });

/** Length of the interval (`end - start`), or `0 µm` if empty/inverted. */
export const intervalLength = (interval: Interval): Micrometres =>
  interval.end > interval.start
    ? subUm(interval.end, interval.start)
    : subUm(interval.start, interval.start);

/** True when two half-open intervals share positive length. */
export const intervalsOverlap = (a: Interval, b: Interval): boolean =>
  a.start < b.end && b.start < a.end;

/** Intersection of two intervals, or `null` if disjoint or touching. */
export const intersectIntervals = (
  a: Interval,
  b: Interval,
): Interval | null => {
  const start = maxUm(a.start, b.start);
  const end = minUm(a.end, b.end);
  return start < end ? createInterval(start, end) : null;
};

/** True when `inner` lies completely within `outer`. */
export const intervalContains = (outer: Interval, inner: Interval): boolean =>
  inner.start >= outer.start && inner.end <= outer.end;

/** Subtract `cut` from `base`, returning 0, 1, or 2 non-empty disjoint intervals. */
export const subtractInterval = (
  base: Interval,
  cut: Interval,
): readonly Interval[] => {
  const overlap = intersectIntervals(base, cut);
  if (overlap === null) {
    return base.end > base.start ? [base] : [];
  }
  const left: readonly Interval[] =
    base.start < overlap.start
      ? [createInterval(base.start, overlap.start)]
      : [];
  const right: readonly Interval[] =
    overlap.end < base.end ? [createInterval(overlap.end, base.end)] : [];
  return [...left, ...right];
};
