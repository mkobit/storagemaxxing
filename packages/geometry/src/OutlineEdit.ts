import { maxUm, minUm, subUm, type Micrometres } from "./Micrometres";
import {
  createRect,
  outlineBounds,
  rectArea,
  rectBottom,
  rectRight,
  type Outline,
  type Rect,
} from "./Outline";
import { intersectRects } from "./Partition";

/**
 * Changes of an outline. The functions for `Rect` are complete only for a
 * rectangle, so a new kind of outline does not compile until it is added here.
 */
export type Axis = "x" | "y";

/** The two ends of an outline on one axis. */
export type AxisSpan = {
  readonly from: Micrometres;
  readonly to: Micrometres;
};

export const outlineSpan = (outline: Outline, axis: Axis): AxisSpan => {
  const bounds = outlineBounds(outline);
  return axis === "x"
    ? { from: bounds.x, to: rectRight(bounds) }
    : { from: bounds.y, to: rectBottom(bounds) };
};

const rectFrom = (x: AxisSpan, y: AxisSpan): Rect | null =>
  x.from < x.to && y.from < y.to
    ? createRect(x.from, y.from, subUm(x.to, x.from), subUm(y.to, y.from))
    : null;

const withSpan = (rect: Rect, axis: Axis, span: AxisSpan): Rect | null =>
  axis === "x"
    ? rectFrom(span, outlineSpan(rect, "y"))
    : rectFrom(outlineSpan(rect, "x"), span);

const splitRect = (
  rect: Rect,
  axis: Axis,
  at: Micrometres,
): readonly [Rect, Rect] | null => {
  const { from, to } = outlineSpan(rect, axis);
  const first = withSpan(rect, axis, { from, to: at });
  const second = withSpan(rect, axis, { from: at, to });
  return first === null || second === null ? null : [first, second];
};

/**
 * The parts of an outline on the two sides of a line, or `null` when the line
 * does not go through it.
 */
export const splitOutline = (
  outline: Outline,
  axis: Axis,
  at: Micrometres,
): readonly [Outline, Outline] | null => splitRect(outline, axis, at);

const moveRectEnd = (
  rect: Rect,
  axis: Axis,
  { end, to }: { readonly end: keyof AxisSpan; readonly to: Micrometres },
): Rect | null =>
  withSpan(rect, axis, { ...outlineSpan(rect, axis), [end]: to });

/** Move one end of an outline. `null` when nothing of the outline is left. */
export const moveOutlineEnd = (
  outline: Outline,
  axis: Axis,
  move: { readonly end: keyof AxisSpan; readonly to: Micrometres },
): Outline | null => moveRectEnd(outline, axis, move);

type Point = { readonly x: Micrometres; readonly y: Micrometres };

const placeRect = ({ width, height }: Rect, { x, y }: Point): Rect =>
  createRect(x, y, width, height);

/** The same outline with the first corner of its bounds at `position`. */
export const placeOutline = (outline: Outline, position: Point): Outline =>
  placeRect(outline, position);

const uniteRects = (a: Rect, b: Rect): Rect | null => {
  const x = minUm(a.x, b.x);
  const y = minUm(a.y, b.y);
  const both = createRect(
    x,
    y,
    subUm(maxUm(rectRight(a), rectRight(b)), x),
    subUm(maxUm(rectBottom(a), rectBottom(b)), y),
  );
  const common = intersectRects(a, b);
  const covered =
    rectArea(a) + rectArea(b) - (common === null ? 0 : rectArea(common));
  return covered === rectArea(both) ? both : null;
};

/**
 * One outline with exactly the points of the two, or `null` when no kind of
 * outline can have this shape.
 */
export const uniteOutlines = (a: Outline, b: Outline): Outline | null =>
  uniteRects(a, b);

/** The container before and after a change of its size. */
type Containers<T> = { readonly old: T; readonly next: T };

const fitRect = (rect: Rect, { old, next }: Containers<Rect>): Rect | null => {
  const fitSpan = (axis: Axis): AxisSpan => {
    const oldEnd = outlineSpan(old, axis).to;
    const newEnd = outlineSpan(next, axis).to;
    const fit = (edge: Micrometres): Micrometres =>
      edge === oldEnd ? newEnd : minUm(edge, newEnd);
    const { from, to } = outlineSpan(rect, axis);
    return { from: fit(from), to: fit(to) };
  };
  return rectFrom(fitSpan("x"), fitSpan("y"));
};

/**
 * Change an outline when its container changes its size. The two containers
 * have the same first corner. An edge at the far edge of the old container
 * goes to the far edge of the new one. Another edge stays, but not past the new
 * container. `null` when nothing of the outline is left.
 */
export const fitOutline = (
  outline: Outline,
  containers: Containers<Outline>,
): Outline | null => fitRect(outline, containers);
