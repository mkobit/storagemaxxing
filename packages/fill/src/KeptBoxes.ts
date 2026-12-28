import { placementFootprint } from "@storagemaxxing/catalog/placementFootprint";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import type { PartId, PlacementId } from "@storagemaxxing/domain/Ids";
import type { Placement } from "@storagemaxxing/domain/Placement";
import { toFillBox, type FillBox } from "./Boxes";
import type { FillCatalog } from "./FillInput";

export type ResolvedBox = {
  readonly placement: Placement;
  readonly nominal: FillBox;
  readonly body: FillBox;
  readonly height: number;
};

/** A placement that has no known footprint. Fill cannot avoid its space. */
export type UnresolvedPlacement = {
  readonly placementId: PlacementId;
  readonly partId: PartId;
  readonly reason: "unknown-part" | "not-a-container";
};

export type ResolvedLayout = {
  readonly boxes: readonly ResolvedBox[];
  readonly unresolved: readonly UnresolvedPlacement[];
};

export const resolveBoxes = (
  placements: readonly Placement[],
  catalog: FillCatalog,
  installations: readonly GridInstallation[],
): ResolvedLayout => {
  const results = placements.map((placement) => ({
    placement,
    footprint: placementFootprint(placement, catalog, installations),
  }));
  return {
    boxes: results.flatMap(({ placement, footprint }) =>
      footprint.ok
        ? [
            {
              placement,
              nominal: toFillBox(footprint.nominal),
              body: toFillBox(footprint.body),
              height: footprint.height,
            },
          ]
        : [],
    ),
    unresolved: results.flatMap(({ placement, footprint }) =>
      footprint.ok
        ? []
        : [
            {
              placementId: placement.id,
              partId: footprint.partId,
              reason: footprint.reason,
            },
          ],
    ),
  };
};
