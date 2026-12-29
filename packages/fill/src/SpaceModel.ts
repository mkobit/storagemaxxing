import { isGridKeptOnRefill } from "@storagemaxxing/domain/GridInstallation";
import type { AreaId, SpaceId } from "@storagemaxxing/domain/Ids";
import { isKeptOnRefill } from "@storagemaxxing/domain/PlacedPart";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import type { ScopeContext } from "@storagemaxxing/domain/Scope";
import { clipBox, toFillBox, type FillBox } from "./Boxes";

/** An obstruction. A part with a height above `limit` cannot cover it. */
export type Barrier = {
  readonly box: FillBox;
  readonly limit: number;
};

export type FillArea = {
  readonly id: AreaId;
  readonly box: FillBox;
};

export type SpaceModel = {
  readonly space: Space;
  readonly bounds: FillBox;
  readonly usableHeight: number;
  readonly areas: readonly FillArea[];
  /** In the order of their limit, lowest first. */
  readonly barriers: readonly Barrier[];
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
  const bounds = toFillBox(spaceType.outline);
  return {
    space,
    bounds,
    usableHeight: spaceType.usableHeight,
    areas: space.areas.flatMap(({ id, outline }) => {
      const box = clipBox(toFillBox(outline), bounds);
      return box === null ? [] : [{ id, box }];
    }),
    barriers: space.obstructions
      .map(({ outline, maxAllowedHeight }) => ({
        box: toFillBox(outline),
        limit: maxAllowedHeight ?? 0,
      }))
      .sort((a, b) => a.limit - b.limit),
  };
};

/** The barriers that stop a part of `height` are the first of this count. */
export const blockingCount = (
  barriers: readonly Barrier[],
  height: number,
): number => barriers.filter((barrier) => barrier.limit < height).length;

export const areaContext = (
  project: Project,
  space: Space,
  areaId?: AreaId,
): ScopeContext => ({
  projectId: project.id,
  groupId: space.groupId,
  spaceId: space.id,
  areaId,
});

/** `project` without the parts and grids that a refill of these spaces replaces. */
export const withoutReplaced = (
  project: Project,
  spaceIds: readonly SpaceId[],
): Project => ({
  ...project,
  spaces: project.spaces.map((space) =>
    spaceIds.includes(space.id)
      ? {
          ...space,
          layout: {
            ...space.layout,
            placedParts: space.layout.placedParts.filter(isKeptOnRefill),
            gridInstallations:
              space.layout.gridInstallations.filter(isGridKeptOnRefill),
          },
        }
      : space,
  ),
});
