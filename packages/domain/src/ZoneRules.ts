import {
  outlineContains,
  outlinesOverlap,
} from "@storagemaxxing/geometry/Region";
import type { SpaceId, ZoneId } from "./Ids";
import type { Space } from "./Planning";
import type { Rule } from "./Rules";
import type { Zone } from "./Zone";

const contentsOf = (
  rules: readonly Rule[],
  spaceId: SpaceId,
  zoneId: ZoneId,
): readonly Rule["content"][] =>
  rules
    .filter(
      ({ scope }) =>
        scope.kind === "zone" &&
        scope.spaceId === spaceId &&
        scope.zoneId === zoneId,
    )
    .map((rule) => rule.content);

/** True when the zone has a maximum height. It can also have other rules. */
export const hasHeightLimit = (
  rules: readonly Rule[],
  spaceId: SpaceId,
  zoneId: ZoneId,
): boolean =>
  contentsOf(rules, spaceId, zoneId).some(({ kind }) => kind === "maxHeight");

/**
 * True when a maximum height is the only rule of the zone. Such a zone can
 * overlap each other zone, and a part can go across its edge.
 */
export const hasOnlyHeightLimit = (
  rules: readonly Rule[],
  spaceId: SpaceId,
  zoneId: ZoneId,
): boolean => {
  const contents = contentsOf(rules, spaceId, zoneId);
  return (
    contents.length > 0 && contents.every(({ kind }) => kind === "maxHeight")
  );
};

const partlyOverlap = (a: Zone, b: Zone): boolean =>
  outlinesOverlap(a.outline, b.outline) &&
  !outlineContains(a.outline, b.outline) &&
  !outlineContains(b.outline, a.outline);

/**
 * The pairs of zones that have a choice rule and partly overlap. For the
 * common region, no zone is the inner one, so the choice is not clear.
 */
export const listZoneConflicts = (
  rules: readonly Rule[],
  { id, zones }: Space,
): readonly (readonly [ZoneId, ZoneId])[] => {
  const choosing = zones.filter((zone) =>
    contentsOf(rules, id, zone.id).some(
      ({ kind }) => kind === "allowedSystems" || kind === "leaveOpen",
    ),
  );
  return choosing.flatMap((zone, index) =>
    choosing
      .slice(index + 1)
      .filter((other) => partlyOverlap(zone, other))
      .map((other) => [zone.id, other.id] as const),
  );
};
