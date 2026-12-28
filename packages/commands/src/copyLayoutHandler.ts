import {
  gridInstallationId,
  keepTogetherGroupId,
  placementId,
} from "@storagemaxxing/domain/Ids";
import type { Placement } from "@storagemaxxing/domain/Placement";
import type { Layout, Surface } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { dissolveSmallGroups, findSurface, updateSurface } from "./editProject";
import { failure, unknownTarget } from "./PlanFailure";

const groupIdsOf = ({ placements }: Layout): readonly string[] => [
  ...new Set(
    placements.flatMap((item) => item.constraints.keepTogether?.groupId ?? []),
  ),
];

/**
 * A refill builds automatic grids again, each at the corner of an area. If the
 * areas of the target are different, a grid could move away from its boxes.
 */
const hasGridCorners = (
  { areas }: Surface,
  { gridInstallations }: Layout,
): boolean =>
  gridInstallations.every(({ extent }) =>
    areas.some(
      ({ outline }) => outline.x === extent.x && outline.y === extent.y,
    ),
  );

const copyBox = (
  box: Placement,
  id: string,
  groupIds: ReadonlyMap<string, string>,
): Placement => {
  const { keepTogether } = box.constraints;
  const groupId =
    keepTogether === undefined ? undefined : groupIds.get(keepTogether.groupId);
  return {
    ...box,
    id: placementId(id),
    // A refill keeps the copy because it is a decision of the user.
    origin: "user",
    ...(groupId === undefined
      ? {}
      : {
          constraints: {
            ...box.constraints,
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
  layout.placements.length +
  groupIdsOf(layout).length;

const copyTo = (
  target: Surface,
  layout: Layout,
  ids: readonly string[],
): Surface => {
  const { gridInstallations, placements } = layout;
  const boxIds = ids.slice(gridInstallations.length);
  const newGroupIds = boxIds.slice(placements.length);
  const groupIds = new Map(
    groupIdsOf(layout).map((id, index) => [id, newGroupIds[index]] as const),
  );
  return {
    ...target,
    layout: {
      gridInstallations: gridInstallations.map((grid, index) => ({
        ...grid,
        id: gridInstallationId(ids[index]),
        origin: hasGridCorners(target, layout) ? grid.origin : "user",
      })),
      placements: placements.map((item, index) =>
        copyBox(item, boxIds[index], groupIds),
      ),
      dividers: layout.dividers,
      connections: [],
      cableRoutes: [],
    },
  };
};

export const copyLayoutHandler: Pick<CommandHandlers, "copyLayout"> = {
  copyLayout: (project, { fromSurfaceId, toSurfaceIds }, { newIds }) => {
    const source = findSurface(project, fromSurfaceId);
    if (source === undefined) return unknownTarget("surface", fromSurfaceId);
    const targets = [...new Set(toSurfaceIds)];
    if (targets.includes(fromSurfaceId)) {
      return failure({ reason: "copy-to-itself", surfaceId: fromSurfaceId });
    }
    const unknown = targets.find((id) => !findSurface(project, id));
    if (unknown !== undefined) return unknownTarget("surface", unknown);
    const count = idCount(source.layout);
    const ids = newIds(count * targets.length);
    const copied = targets.reduce<Project>(
      (current, id, index) =>
        updateSurface(current, id, (target) =>
          copyTo(
            target,
            source.layout,
            ids.slice(index * count, (index + 1) * count),
          ),
        ),
      project,
    );
    return draftOf(dissolveSmallGroups(copied));
  },
};
