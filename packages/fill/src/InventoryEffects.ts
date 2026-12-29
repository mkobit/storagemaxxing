import type { ConstraintEffect } from "@storagemaxxing/domain/Effects";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";

/** The inventory counts that these spaces use and that are not met. */
export const inventoryEffects = (
  project: Project,
  spaceIds: readonly SpaceId[],
  systems: readonly System[],
): readonly ConstraintEffect[] =>
  listPartCounts(project, systems)
    .filter(
      ({ missing, spaces }) =>
        missing > 0 && spaces.some((space) => spaceIds.includes(space.spaceId)),
    )
    .map(({ partId }) => ({
      status: "violated",
      reason: "above-inventory-count",
      target: { kind: "inventory", partId },
      placedPartIds: project.spaces.flatMap(({ layout }) =>
        layout.placedParts
          .filter((item) => item.kind === "catalog" && item.partId === partId)
          .map((item) => item.id),
      ),
    }));
