import { findGridById } from "@storagemaxxing/catalog/catalogLookup";
import { gridRects } from "@storagemaxxing/domain/gridFrame";
import type { SpaceId } from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { listMaxHeights } from "@storagemaxxing/domain/Rules";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { gridNeedOf } from "@storagemaxxing/fill/PlanGrid";
import {
  intersectRegions,
  outlineRegion,
  regionContains,
  type Region,
} from "@storagemaxxing/geometry/Region";
import { findSpace } from "./editProject";
import { failure, type PlanFailure } from "./PlanFailure";

const cellRegion = (grid: LayoutGrid, { grids }: FillCatalog): Region => {
  const pitch = findGridById(grids, grid.gridId)?.pitch;
  return pitch === undefined ? [] : gridRects(grid, pitch);
};

const touches = (a: Region, b: Region): boolean =>
  intersectRegions(a, b).length > 0;

/** The zones that are lower than the base. Without a base, blocked zones. */
const lowZones = (
  project: Project,
  { id, zones }: Space,
  thickness: number,
) => {
  const limited = new Set(
    listMaxHeights(project.rules).flatMap(({ scope, content }) =>
      scope.kind === "zone" &&
      scope.spaceId === id &&
      content.maxHeight < Math.max(1, thickness)
        ? [scope.zoneId]
        : [],
    ),
  );
  return zones.filter((zone) => limited.has(zone.id));
};

const refuseObstacles = (
  project: Project,
  space: Space,
  grid: LayoutGrid,
  catalog: FillCatalog,
): PlanFailure | null => {
  const cells = cellRegion(grid, catalog);
  const thickness = gridNeedOf(grid, catalog)?.thickness ?? 0;
  const zoneIds = lowZones(project, space, thickness)
    .filter(({ outline }) => touches(cells, outlineRegion(outline)))
    .map((zone) => zone.id);
  if (zoneIds.length > 0) {
    return failure({ reason: "grid-in-blocked-zone", zoneIds });
  }
  const layoutGridIds = space.layout.grids
    .filter(
      (other) =>
        other.id !== grid.id && touches(cells, cellRegion(other, catalog)),
    )
    .map((other) => other.id);
  return layoutGridIds.length > 0
    ? failure({ reason: "grids-overlap", layoutGridIds })
    : null;
};

/** The reason why a grid with its base cannot be at its new place, or `null`. */
export const refuseGridPlace = (
  project: Project,
  spaceId: SpaceId,
  grid: LayoutGrid,
  catalog: FillCatalog,
): PlanFailure | null => {
  const space = findSpace(project, spaceId);
  const outline = project.spaceTypes.find(
    (item) => item.id === space?.spaceTypeId,
  )?.outline;
  if (space === undefined || outline === undefined) return null;
  return regionContains(outlineRegion(outline), cellRegion(grid, catalog))
    ? refuseObstacles(project, space, grid, catalog)
    : failure({ reason: "grid-outside-space", layoutGridId: grid.id });
};
