import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { PartId, PlacedPartId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { RotationQuarterTurns } from "@storagemaxxing/domain/Rotation";
import { toFillBox, type FillBox } from "./Boxes";
import type { FillCatalog } from "./FillInput";

export type ResolvedPart = {
  readonly placedPart: PlacedPart;
  /** The full cells of a part on a grid. If not, equal to `nominal`. */
  readonly occupied: FillBox;
  readonly nominal: FillBox;
  readonly body: FillBox;
  readonly height: number;
  /** Relative to the space. */
  readonly rotation: RotationQuarterTurns;
};

/** A placed part that has no known footprint. Fill cannot avoid its space. */
export type UnresolvedPlacedPart = {
  readonly placedPartId: PlacedPartId;
  /** Absent for a custom container. */
  readonly partId?: PartId;
  readonly reason: "unknown-part" | "not-a-container" | "unknown-grid";
};

export type ResolvedLayout = {
  readonly parts: readonly ResolvedPart[];
  readonly unresolved: readonly UnresolvedPlacedPart[];
};

export const resolveParts = (
  placedParts: readonly PlacedPart[],
  catalog: FillCatalog,
  grids: readonly LayoutGrid[],
): ResolvedLayout => {
  const results = placedParts.map((placedPart) => ({
    placedPart,
    footprint: placedPartFootprint(placedPart, catalog, grids),
  }));
  return {
    parts: results.flatMap(({ placedPart, footprint }) =>
      footprint.ok
        ? [
            {
              placedPart,
              occupied: toFillBox(footprint.occupied),
              nominal: toFillBox(footprint.nominal),
              body: toFillBox(footprint.body),
              height: footprint.height,
              rotation: footprint.rotation,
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
              ...(footprint.partId === undefined
                ? {}
                : { partId: footprint.partId }),
              reason: footprint.reason,
            },
          ],
    ),
  };
};
