import type { AreaId } from "@storagemaxxing/domain/Ids";
import type { Area } from "@storagemaxxing/domain/Planning";
import {
  micrometres,
  type Micrometres,
} from "@storagemaxxing/geometry/Micrometres";
import {
  createRect,
  rectBottom,
  rectRight,
  type Rect,
} from "@storagemaxxing/geometry/Outline";

export type Axis = "x" | "y";

type Span = { readonly from: Micrometres; readonly to: Micrometres };

export const spanOf = (rect: Rect, axis: Axis): Span =>
  axis === "x"
    ? { from: rect.x, to: rectRight(rect) }
    : { from: rect.y, to: rectBottom(rect) };

export const withSpan = (rect: Rect, axis: Axis, { from, to }: Span): Rect => {
  const length = micrometres(to - from);
  return axis === "x"
    ? createRect(from, rect.y, length, rect.height)
    : createRect(rect.x, from, rect.width, length);
};

const acrossOf = (axis: Axis): Axis => (axis === "x" ? "y" : "x");

const areNeighbors = (a: Area, b: Area, axis: Axis): boolean => {
  const first = spanOf(a.outline, acrossOf(axis));
  const second = spanOf(b.outline, acrossOf(axis));
  return first.from < second.to && second.from < first.to;
};

/**
 * The areas that must change together when an edge of `start` moves. The areas
 * on the two sides of the edge cover the same length of it, so the areas
 * continue to cover the surface.
 */
const areasAtEdge = (
  areas: readonly Area[],
  start: Area,
  axis: Axis,
  edge: Micrometres,
): readonly Area[] => {
  const onLine = areas.filter(({ outline }) => {
    const { from, to } = spanOf(outline, axis);
    return from === edge || to === edge;
  });
  return onLine.reduce<readonly Area[]>(
    (found) =>
      onLine.filter(
        (area) =>
          found.includes(area) ||
          found.some((other) => areNeighbors(area, other, axis)),
      ),
    [start],
  );
};

type MovedEdge = {
  readonly areas: readonly Area[];
  /** The areas that have no space after the move. */
  readonly lost: readonly AreaId[];
};

/** Move the edge of `start` at `edge`, with each area that has this edge. */
export const moveEdge = (
  areas: readonly Area[],
  start: Area,
  {
    axis,
    edge,
    to,
  }: {
    readonly axis: Axis;
    readonly edge: Micrometres;
    readonly to: Micrometres;
  },
): MovedEdge => {
  const moved = areasAtEdge(areas, start, axis, edge).map((area) => {
    const span = spanOf(area.outline, axis);
    return {
      area,
      span: span.from === edge ? { ...span, from: to } : { ...span, to },
    };
  });
  const lost = moved.filter(({ span }) => span.from >= span.to);
  if (lost.length > 0) {
    return { areas, lost: lost.map(({ area }) => area.id) };
  }
  return {
    areas: areas.map((area) => {
      const change = moved.find((item) => item.area === area);
      return change === undefined
        ? area
        : { ...area, outline: withSpan(area.outline, axis, change.span) };
    }),
    lost: [],
  };
};

const isSameSpan = (a: Rect, b: Rect, axis: Axis): boolean =>
  spanOf(a, axis).from === spanOf(b, axis).from &&
  spanOf(a, axis).to === spanOf(b, axis).to;

/** The rectangle that two rectangles make, or `null`. */
export const joinRects = (a: Rect, b: Rect): Rect | null => {
  const axis = (["x", "y"] as const).find((item) => {
    const first = spanOf(a, item);
    const second = spanOf(b, item);
    return (
      isSameSpan(a, b, acrossOf(item)) &&
      (first.to === second.from || second.to === first.from)
    );
  });
  if (axis === undefined) return null;
  const [first, second] = [spanOf(a, axis), spanOf(b, axis)];
  return withSpan(
    a,
    axis,
    first.to === second.from
      ? { from: first.from, to: second.to }
      : { from: second.from, to: first.to },
  );
};
