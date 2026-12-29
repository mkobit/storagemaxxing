import type { ZoneId } from "@storagemaxxing/domain/Ids";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Rule } from "@storagemaxxing/domain/Rules";
import type { Zone } from "@storagemaxxing/domain/Zone";
import { hasHeightLimit } from "@storagemaxxing/domain/ZoneRules";
import type { Outline } from "@storagemaxxing/geometry/Outline";
import { fitOutline } from "@storagemaxxing/geometry/OutlineEdit";

type FittedZones = {
  readonly zones: readonly Zone[];
  /** The zones that have no area in the new outline. */
  readonly lost: readonly ZoneId[];
};

/**
 * The zones of a space that changes its size. A zone edge at the edge of the
 * space stays on it. A zone with a height limit keeps its size and position,
 * also when it goes outside the space.
 */
export const fitZones = (
  { id: spaceId, zones }: Space,
  rules: readonly Rule[],
  outlines: { readonly old: Outline; readonly next: Outline },
): FittedZones => {
  const fitted = zones.map((zone) => ({
    zone,
    outline: hasHeightLimit(rules, spaceId, zone.id)
      ? zone.outline
      : fitOutline(zone.outline, outlines),
  }));
  return {
    zones: fitted.flatMap(({ zone, outline }) =>
      outline === null ? [] : [{ ...zone, outline }],
    ),
    lost: fitted.flatMap(({ zone, outline }) =>
      outline === null ? [zone.id] : [],
    ),
  };
};
