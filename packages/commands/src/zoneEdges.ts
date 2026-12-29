import type { SpaceId, ZoneId } from "@storagemaxxing/domain/Ids";
import type { Rule } from "@storagemaxxing/domain/Rules";
import type { Zone } from "@storagemaxxing/domain/Zone";
import { hasOnlyHeightLimit } from "@storagemaxxing/domain/ZoneRules";
import type { Micrometres } from "@storagemaxxing/geometry/Micrometres";
import {
  moveOutlineEnd,
  outlineSpan,
  type Axis,
} from "@storagemaxxing/geometry/OutlineEdit";

const areNeighbors = (a: Zone, b: Zone, axis: Axis): boolean => {
  const across = axis === "x" ? "y" : "x";
  const first = outlineSpan(a.outline, across);
  const second = outlineSpan(b.outline, across);
  return first.from < second.to && second.from < first.to;
};

type Edge = { readonly axis: Axis; readonly at: Micrometres };

/**
 * The zones that change together when an edge of `start` moves: each zone that
 * has a part of this edge. Thus zones that a split made stay side by side.
 */
const zonesAtEdge = (
  zones: readonly Zone[],
  start: Zone,
  { axis, at }: Edge,
): readonly Zone[] => {
  const onLine = zones.filter(({ outline }) => {
    const { from, to } = outlineSpan(outline, axis);
    return from === at || to === at;
  });
  return onLine.reduce<readonly Zone[]>(
    (found) =>
      onLine.filter(
        (zone) =>
          found.includes(zone) ||
          found.some((other) => areNeighbors(zone, other, axis)),
      ),
    [start],
  );
};

type MovedEdge = {
  readonly zones: readonly Zone[];
  /** The zones that have no area after the move. */
  readonly lost: readonly ZoneId[];
};

/**
 * Move an edge of `start`, with each zone that has this edge. A zone that has
 * only a height limit is a physical limit, so it moves only by itself.
 */
export const moveEdge = (
  {
    zones,
    rules,
    spaceId,
  }: {
    readonly zones: readonly Zone[];
    readonly rules: readonly Rule[];
    readonly spaceId: SpaceId;
  },
  start: Zone,
  edge: Edge,
  to: Micrometres,
): MovedEdge => {
  const isLimit = ({ id }: Zone) => hasOnlyHeightLimit(rules, spaceId, id);
  const moving = isLimit(start)
    ? [start]
    : zonesAtEdge(
        zones.filter((zone) => !isLimit(zone)),
        start,
        edge,
      );
  const moved = new Map(
    moving.map(({ id, outline }) => {
      const end =
        outlineSpan(outline, edge.axis).from === edge.at ? "from" : "to";
      return [id, moveOutlineEnd(outline, edge.axis, { end, to })] as const;
    }),
  );
  return {
    zones: zones.map((zone) => {
      const outline = moved.get(zone.id) ?? null;
      return outline === null ? zone : { ...zone, outline };
    }),
    lost: [...moved].flatMap(([id, outline]) => (outline === null ? [id] : [])),
  };
};
