import { findPartById } from "@storagemaxxing/catalog/catalogLookup";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { ContainerPart } from "@storagemaxxing/domain/Part";
import {
  listPartCounts,
  type PartCount,
} from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSystemAllowed } from "@storagemaxxing/domain/Rules";
import { toFillBox } from "./Boxes";
import type { FillCatalog } from "./FillInput";
import { resolveParts } from "./KeptParts";
import { createPackState, hasSpot } from "./Pack";
import { variantsOf } from "./PartVariant";
import type { FillRegion } from "./Regions";
import { modelSpace, zoneContext, type SpaceModel } from "./SpaceModel";

/**
 * Why a part of the inventory is left over. The first one that is true for a
 * place in the project applies:
 *
 * - `not-filled`: a place is free, but no fill used it. For example, fill does
 *   not use parts with illustrative dimensions.
 * - `no-space`: the part is permitted, but no free place is large enough.
 * - `too-high`: a height limit stops the part, also in an empty space.
 * - `excluded-by-rule`: no place permits its system.
 */
export type LeftOverReason =
  "not-filled" | "no-space" | "too-high" | "excluded-by-rule";

/** For example, "2 of 3 used, 1 left". */
export type PartUsage = PartCount & {
  /** `null` when no part is left over. */
  readonly leftOverReason: LeftOverReason | null;
};

const REASONS: readonly LeftOverReason[] = [
  "not-filled",
  "no-space",
  "too-high",
  "excluded-by-rule",
];

const reasonInRegion = (
  model: SpaceModel,
  region: FillRegion,
  part: ContainerPart,
  catalog: FillCatalog,
): LeftOverReason => {
  const variants = variantsOf(part, catalog.grids);
  const { placedParts, gridInstallations } = model.space.layout;
  const fits = (
    barriers: SpaceModel["barriers"],
    occupied: Parameters<typeof createPackState>[2],
  ) => hasSpot(createPackState(region, barriers, occupied, variants), variants);
  const empty = { boxes: [], grids: [] };
  if (part.size.height > model.usableHeight || !fits(model.barriers, empty)) {
    return fits([], empty) ? "too-high" : "no-space";
  }
  const placed = {
    boxes: resolveParts(placedParts, catalog, gridInstallations).parts.map(
      (item) => item.nominal,
    ),
    grids: gridInstallations.map(({ gridId, extent }) => ({
      gridId,
      extent: toFillBox(extent),
    })),
  };
  return fits(model.barriers, placed) ? "not-filled" : "no-space";
};

const leftOverReason = (
  project: Project,
  partId: PartId,
  catalog: FillCatalog,
): LeftOverReason => {
  const part = findPartById(catalog.parts, partId);
  if (part?.kind !== "container") return "not-filled";
  const models = project.spaces.flatMap(
    (space) => modelSpace(project, space.id) ?? [],
  );
  if (models.length === 0) return "no-space";
  const found = new Set(
    models.flatMap((model) =>
      model.regions
        .filter(({ zoneIds }) =>
          isSystemAllowed(
            project.rules,
            zoneContext(project, model.space, zoneIds),
            part.systemId,
          ),
        )
        .map((region) => reasonInRegion(model, region, part, catalog)),
    ),
  );
  return REASONS.find((reason) => found.has(reason)) ?? "excluded-by-rule";
};

/**
 * For each part of the inventory: the count, the number placed in each space,
 * and the left-over number with its reason. It reads the saved layouts, without
 * a refill. Unused area is a different result: see `spaceGaps`.
 */
export const partUsage = (
  project: Project,
  catalog: FillCatalog,
): readonly PartUsage[] =>
  listPartCounts(project, catalog.systems).map((item) => ({
    ...item,
    leftOverReason:
      item.left === 0 ? null : leftOverReason(project, item.partId, catalog),
  }));
