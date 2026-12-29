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
  toFillRect,
  type FillBox,
} from "./Boxes";

/** A connected area, which can be an L or have a hole. */
export type FillArea = {
  /** Boxes that do not overlap. Do not fill them one by one. */
  readonly boxes: readonly FillBox[];
  readonly bounds: FillBox;
  /** The part of `bounds` that is not in the area. */
  readonly outside: readonly FillBox[];
};

const areaOf = (boxes: readonly FillBox[]): FillArea => {
  const bounds = boundsOf(boxes);
  return { boxes, bounds, outside: takeBoxes([bounds], boxes).rest };
};

/**
 * One connected piece of a space that is in the same zones. It can have any
 * shape, for example the L that an inner zone leaves of its outer zone.
 */
export type FillRegion = FillArea & {
  /** The zones around the region, with the inner zone first. */
  readonly zoneIds: readonly ZoneId[];
};

export const overlapsRegion = (box: FillBox, region: FillArea): boolean =>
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
      regionPieces(region).map((piece) => ({
        zoneIds,
        ...areaOf(piece.map(toFillBox)),
      })),
    );
};

const choiceKey = (rule: Rule | null): string => {
  if (rule === null) return "";
  const { content } = rule;
  return content.kind === "allowedSystems"
    ? `systems ${[...content.systemIds].toSorted().join(" ")}`
    : content.kind;
};

/**
 * The connected area with the same systems around each region. One base can
 * cover it, so a base can be below several zones.
 */
export const supportAreas = (
  regions: readonly FillRegion[],
  choiceOf: (region: FillRegion) => Rule | null,
): ReadonlyMap<FillRegion, FillArea> => {
  const keys = regions.map((region) => choiceKey(choiceOf(region)));
  return new Map(
    [...new Set(keys)].flatMap((key) => {
      const same = regions.filter((_, index) => keys[index] === key);
      return regionPieces(
        same.flatMap((region) => region.boxes.map(toFillRect)),
      ).flatMap((piece) => {
        const area = areaOf(piece.map(toFillBox));
        return same
          .filter((region) =>
            area.boxes.some((box) => overlapsRegion(box, region)),
          )
          .map((region) => [region, area] as const);
      });
    }),
  );
};
