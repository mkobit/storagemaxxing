import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { SpaceId, ZoneId } from "@storagemaxxing/domain/Ids";
import {
  isKeptOnRefill,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import type { Layout, Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import {
  listMaxHeights,
  resolveHardChoice,
} from "@storagemaxxing/domain/Rules";
import {
  scopeMatchesContext,
  type Scope,
  type ScopeContext,
} from "@storagemaxxing/domain/Scope";
import { outlineRegion, type Region } from "@storagemaxxing/geometry/Region";
import { toFillBox, type FillBox } from "./Boxes";
import {
  fillRegions,
  supportAreas,
  type FillArea,
  type FillRegion,
} from "./Regions";

/** A height limit. A part with a height above `limit` cannot touch the box. */
export type Barrier = {
  readonly box: FillBox;
  readonly limit: number;
};

export type SpaceModel = {
  readonly space: Space;
  /** The space, as boxes that do not overlap. */
  readonly boxes: readonly FillBox[];
  readonly usableHeight: number;
  /** They cover the space exactly once. */
  readonly regions: readonly FillRegion[];
  /** The area of each region that one base can cover. */
  readonly support: ReadonlyMap<FillRegion, FillArea>;
  /** In the order of their limit, lowest first. */
  readonly barriers: readonly Barrier[];
};

const regionOf = (space: Space, scope: Scope, spaceRegion: Region): Region => {
  if (scope.kind !== "zone") return spaceRegion;
  const zone = space.zones.find((item) => item.id === scope.zoneId);
  return zone === undefined ? [] : outlineRegion(zone.outline);
};

/** All height limits apply together, from each scope of the space. */
const barriersOf = (
  project: Project,
  space: Space,
  spaceRegion: Region,
): readonly Barrier[] => {
  const context = zoneContext(
    project,
    space,
    space.zones.map((zone) => zone.id),
  );
  return listMaxHeights(project.rules)
    .filter(({ scope }) => scopeMatchesContext(scope, context))
    .flatMap(({ scope, content }) =>
      regionOf(space, scope, spaceRegion).map((rect) => ({
        box: toFillBox(rect),
        limit: content.maxHeight,
      })),
    )
    .toSorted((a, b) => a.limit - b.limit);
};

export const modelSpace = (
  project: Project,
  spaceId: SpaceId,
): SpaceModel | null => {
  const space = project.spaces.find((item) => item.id === spaceId);
  const spaceType = project.spaceTypes.find(
    (item) => item.id === space?.spaceTypeId,
  );
  if (space === undefined || spaceType === undefined) return null;
  const region = outlineRegion(spaceType.outline);
  const regions = fillRegions(space, region, project.rules);
  return {
    space,
    boxes: region.map(toFillBox),
    usableHeight: spaceType.usableHeight,
    regions,
    support: supportAreas(regions, ({ zoneIds }) =>
      resolveHardChoice(project.rules, zoneContext(project, space, zoneIds)),
    ),
    barriers: barriersOf(project, space, region),
  };
};

/** The barriers that stop a part of `height` are the first of this count. */
export const blockingCount = (
  barriers: readonly Barrier[],
  height: number,
): number => barriers.filter((barrier) => barrier.limit < height).length;

/** The context of a location in these zones, with the inner zone first. */
export const zoneContext = (
  project: Project,
  space: Space,
  zoneIds: readonly ZoneId[],
): ScopeContext => ({
  projectId: project.id,
  groupId: space.groupId,
  spaceId: space.id,
  zoneIds,
});

/** True when a refill must keep the grid: the user moved it, or a part holds it. */
export const isGridKept = (
  grid: LayoutGrid,
  placedParts: readonly PlacedPart[],
): boolean =>
  grid.origin === "user" ||
  placedParts.some(
    (item) =>
      isKeptOnRefill(item) &&
      item.mount.kind !== "loose" &&
      item.mount.layoutGridId === grid.id,
  );

const withoutAuto = (layout: Layout): Layout => ({
  ...layout,
  placedParts: layout.placedParts.filter(isKeptOnRefill),
  grids: layout.grids.filter((grid) => isGridKept(grid, layout.placedParts)),
});

/** `project` without the parts and grids that a refill of these spaces replaces. */
export const withoutReplaced = (
  project: Project,
  spaceIds: readonly SpaceId[],
): Project => ({
  ...project,
  spaces: project.spaces.map((space) =>
    spaceIds.includes(space.id)
      ? { ...space, layout: withoutAuto(space.layout) }
      : space,
  ),
});
