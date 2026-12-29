import type { ZoneId } from "@storagemaxxing/domain/Ids";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Rule } from "@storagemaxxing/domain/Rules";
import { nearestZonesFirst } from "@storagemaxxing/domain/Zone";
import { hasOnlyHeightLimit } from "@storagemaxxing/domain/ZoneRules";
import {
  intersectRegions,
  outlineRegion,
  regionPieces,
  subtractRegion,
  type Region,
} from "@storagemaxxing/geometry/Region";
import {
  boundsOf,
  boxesOverlap,
  takeBoxes,
  toFillBox,
  type FillBox,
} from "./Boxes";

/**
 * One connected piece of a space that is in the same zones. It can have any
 * shape, for example the L that an inner zone leaves of its outer zone.
 */
export type FillRegion = {
  /** The zones around the region, with the inner zone first. */
  readonly zoneIds: readonly ZoneId[];
  /** The region, as boxes that do not overlap. Do not fill them one by one. */
  readonly boxes: readonly FillBox[];
  readonly bounds: FillBox;
  /** The part of `bounds` that is not in the region. */
  readonly outside: readonly FillBox[];
};

export const overlapsRegion = (box: FillBox, region: FillRegion): boolean =>
  region.boxes.some((item) => boxesOverlap(box, item));

type Piece = { readonly zoneIds: readonly ZoneId[]; readonly region: Region };

/**
 * Divide a space at the edges of its zones. A zone that has only a height limit
 * does not divide it. The regions cover the space exactly once.
 */
export const fillRegions = (
  space: Space,
  spaceRegion: Region,
  rules: readonly Rule[],
): readonly FillRegion[] => {
  const zones = nearestZonesFirst(space.zones).filter(
    (zone) => !hasOnlyHeightLimit(rules, space.id, zone.id),
  );
  // Drop the empty pieces in each step. If not, their number doubles.
  const pieces = zones.reduce<readonly Piece[]>(
    (current, { id, outline }) =>
      current
        .flatMap(({ zoneIds, region }) => [
          {
            zoneIds: [...zoneIds, id],
            region: intersectRegions(region, outlineRegion(outline)),
          },
          { zoneIds, region: subtractRegion(region, outlineRegion(outline)) },
        ])
        .filter(({ region }) => region.length > 0),
    [{ zoneIds: [], region: spaceRegion }],
  );
  // The order of the zones, and then the rest of the space.
  const order = ({ zoneIds }: Piece): number =>
    zoneIds.length === 0
      ? space.zones.length
      : space.zones.findIndex((zone) => zone.id === zoneIds[0]);
  return pieces
    .toSorted((a, b) => order(a) - order(b))
    .flatMap(({ zoneIds, region }) =>
      regionPieces(region).map((piece) => {
        const boxes = piece.map(toFillBox);
        const bounds = boundsOf(boxes);
        return {
          zoneIds,
          boxes,
          bounds,
          outside: takeBoxes([bounds], boxes).rest,
        };
      }),
    );
};
