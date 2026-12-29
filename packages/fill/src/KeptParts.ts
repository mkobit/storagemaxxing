import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import type { PartId, PlacedPartId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import { toFillBox, type FillBox } from "./Boxes";
import type { FillCatalog } from "./FillInput";

export type ResolvedPart = {
  readonly placedPart: PlacedPart;
  readonly nominal: FillBox;
  readonly body: FillBox;
  readonly height: number;
};

/** A placed part that has no known footprint. Fill cannot avoid its space. */
export type UnresolvedPlacedPart = {
  readonly placedPartId: PlacedPartId;
  readonly partId: PartId;
  readonly reason: "unknown-part" | "not-a-container";
};

export type ResolvedLayout = {
  readonly parts: readonly ResolvedPart[];
  readonly unresolved: readonly UnresolvedPlacedPart[];
};

export const resolveParts = (
  placedParts: readonly PlacedPart[],
  catalog: FillCatalog,
  installations: readonly GridInstallation[],
): ResolvedLayout => {
  const results = placedParts.map((placedPart) => ({
    placedPart,
    footprint: placedPartFootprint(placedPart, catalog, installations),
  }));
  return {
    parts: results.flatMap(({ placedPart, footprint }) =>
      footprint.ok
        ? [
            {
              placedPart,
              nominal: toFillBox(footprint.nominal),
              body: toFillBox(footprint.body),
              height: footprint.height,
            },
          ]
        : [],
    ),
    unresolved: results.flatMap(({ placedPart, footprint }) =>
      footprint.ok
        ? []
        : [
            {
              placedPartId: placedPart.id,
              partId: footprint.partId,
              reason: footprint.reason,
            },
          ],
    ),
  };
};
