import {
  gridInstallationId,
  keepTogetherGroupId,
  placedPartId,
} from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Layout, Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { dissolveSmallGroups, findSpace, updateSpace } from "./editProject";
import { failure, unknownTarget } from "./PlanFailure";

const groupIdsOf = ({ placedParts }: Layout): readonly string[] => [
  ...new Set(
    placedParts.flatMap((item) => item.settings.keepTogether?.groupId ?? []),
  ),
];

/**
 * A refill builds automatic grids again, each at the corner of an area. If the
 * areas of the target are different, a grid could move away from its parts.
 */
const hasGridCorners = (
  { areas }: Space,
  { gridInstallations }: Layout,
): boolean =>
  gridInstallations.every(({ extent }) =>
    areas.some(
      ({ outline }) => outline.x === extent.x && outline.y === extent.y,
    ),
  );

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
        origin: hasGridCorners(target, layout) ? grid.origin : "user",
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
  copyLayout: (project, { fromSpaceId, toSpaceIds }, { newIds }) => {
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
          ),
        ),
      project,
    );
    return draftOf(dissolveSmallGroups(copied));
  },
};
