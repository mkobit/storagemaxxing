import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import { isKeptOnRefill } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";
import { isGridKept } from "@storagemaxxing/fill/SpaceModel";
import { failure, type PlanFailure } from "./PlanFailure";

/**
 * The counts of the parts and the bases that a refill keeps, and of the bases
 * that the user selected.
 */
const keptCounts = (
  project: Project,
  spaces: Project["spaces"],
  systems: readonly System[],
) =>
  listPartCounts(
    {
      ...project,
      spaces: spaces.map((space) => ({
        ...space,
        layout: {
          ...space.layout,
          placedParts: space.layout.placedParts.filter(isKeptOnRefill),
          grids: space.layout.grids.filter(
            (grid) =>
              grid.baseChoice !== undefined ||
              isGridKept(grid, space.layout.placedParts),
          ),
        },
      })),
    },
    systems,
  );

/**
 * Refuse a change that places more of a part than the inventory has. Automatic
 * parts do not count: the refill after the change removes one of them. A lower
 * count is a fact of the user, so it passes: the placed parts stay, and the
 * user cannot add one more.
 */
export const refuseAboveInventory = (
  before: Project,
  after: Project,
  systems: readonly System[],
): PlanFailure | null => {
  const old = new Map(
    keptCounts(after, before.spaces, systems).map(({ partId, used }) => [
      partId,
      used,
    ]),
  );
  const parts = keptCounts(after, after.spaces, systems)
    .filter(
      ({ partId, missing, used }) =>
        missing > 0 && used > (old.get(partId) ?? 0),
    )
    .map(({ partId, count, used }) => ({ partId, count, needed: used }));
  return parts.length === 0
    ? null
    : failure({ reason: "above-inventory-count", parts });
};
