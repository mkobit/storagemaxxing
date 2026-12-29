import { findGridById } from "@storagemaxxing/catalog/catalogLookup";
import type { Grid } from "@storagemaxxing/catalog/Grid";
import {
  gridInstallationId,
  keepTogetherGroupId,
  placedPartId,
} from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Layout, Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { newGridExtents } from "@storagemaxxing/fill/Lattice";
import { modelSpace } from "@storagemaxxing/fill/SpaceModel";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { dissolveSmallGroups, findSpace, updateSpace } from "./editProject";
import { failure, unknownTarget } from "./PlanFailure";

const groupIdsOf = ({ placedParts }: Layout): readonly string[] => [
  ...new Set(
    placedParts.flatMap((item) => item.settings.keepTogether?.groupId ?? []),
  ),
];

/**
 * A refill builds automatic grids again, each at a corner that the zones of the
 * space give. If the target gives other corners, a grid could move away from
 * its parts.
 */
const hasGridCorners = (
  project: Project,
  target: Space,
  { gridInstallations }: Layout,
  grids: readonly Grid[],
): boolean => {
  const regions = modelSpace(project, target.id)?.regions ?? [];
  return gridInstallations.every(({ gridId, extent }) => {
    const pitch = findGridById(grids, gridId)?.pitch;
    return (
      pitch !== undefined &&
      regions.some((region) =>
        newGridExtents(region, pitch).some(
          ({ x0, y0 }) => x0 === extent.x && y0 === extent.y,
        ),
      )
    );
  });
};

const copyPart = (
  part: PlacedPart,
  id: string,
  groupIds: ReadonlyMap<string, string>,
): PlacedPart => {
  const { keepTogether } = part.settings;
  const groupId =
    keepTogether === undefined ? undefined : groupIds.get(keepTogether.groupId);
  return {
    ...part,
    id: placedPartId(id),
    // A refill keeps the copy because it is a decision of the user.
    origin: "user",
    ...(groupId === undefined
      ? {}
      : {
          settings: {
            ...part.settings,
            keepTogether: {
              groupId: keepTogetherGroupId(groupId),
              mode: "adjacent",
            },
          },
        }),
  };
};

const idCount = (layout: Layout): number =>
  layout.gridInstallations.length +
  layout.placedParts.length +
  groupIdsOf(layout).length;

const copyTo = (
  target: Space,
  layout: Layout,
  ids: readonly string[],
  keepsGridOrigin: boolean,
): Space => {
  const { gridInstallations, placedParts } = layout;
  const partIds = ids.slice(gridInstallations.length);
  const newGroupIds = partIds.slice(placedParts.length);
  const groupIds = new Map(
    groupIdsOf(layout).map((id, index) => [id, newGroupIds[index]] as const),
  );
  return {
    ...target,
    layout: {
      gridInstallations: gridInstallations.map((grid, index) => ({
        ...grid,
        id: gridInstallationId(ids[index]),
        origin: keepsGridOrigin ? grid.origin : "user",
      })),
      placedParts: placedParts.map((item, index) =>
        copyPart(item, partIds[index], groupIds),
      ),
      dividers: layout.dividers,
      connections: [],
      cableRoutes: [],
    },
  };
};

export const copyLayoutHandler: Pick<CommandHandlers, "copyLayout"> = {
  copyLayout: (project, { fromSpaceId, toSpaceIds }, { catalog, newIds }) => {
    const source = findSpace(project, fromSpaceId);
    if (source === undefined) return unknownTarget("space", fromSpaceId);
    const targets = [...new Set(toSpaceIds)];
    if (targets.includes(fromSpaceId)) {
      return failure({ reason: "copy-to-itself", spaceId: fromSpaceId });
    }
    const unknown = targets.find((id) => !findSpace(project, id));
    if (unknown !== undefined) return unknownTarget("space", unknown);
    const count = idCount(source.layout);
    const ids = newIds(count * targets.length);
    const copied = targets.reduce<Project>(
      (current, id, index) =>
        updateSpace(current, id, (target) =>
          copyTo(
            target,
            source.layout,
            ids.slice(index * count, (index + 1) * count),
            hasGridCorners(project, target, source.layout, catalog.grids),
          ),
        ),
      project,
    );
    return draftOf(dissolveSmallGroups(copied));
  },
};
