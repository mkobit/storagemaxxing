import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";
import { failure, type PlanFailure } from "./PlanFailure";

/**
 * Refuse a change that places more of a part than the inventory has. A lower
 * count is a fact of the user, so it passes: the placed parts stay, and the
 * user cannot add one more.
 */
export const refuseAboveInventory = (
  before: Project,
  after: Project,
  systems: readonly System[],
): PlanFailure | null => {
  const old = new Map(
    listPartCounts({ ...after, spaces: before.spaces }, systems).map(
      ({ partId, used }) => [partId, used],
    ),
  );
  const parts = listPartCounts(after, systems)
    .filter(
      ({ partId, missing, used }) =>
        missing > 0 && used > (old.get(partId) ?? 0),
    )
    .map(({ partId, count, used }) => ({ partId, count, needed: used }));
  return parts.length === 0
    ? null
    : failure({ reason: "above-inventory-count", parts });
};
