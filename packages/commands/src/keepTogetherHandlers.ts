import {
  keepTogetherGroupId,
  type KeepTogetherGroupId,
  type PlacementId,
} from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import {
  dissolveSmallGroups,
  mapPlacements,
  withoutKeepTogether,
} from "./editProject";
import { failure, unknownTarget } from "./PlanFailure";

type Member = {
  readonly id: PlacementId;
  readonly surfaceId: string;
  readonly groupId: KeepTogetherGroupId | undefined;
};

const membersOf = (project: Project): readonly Member[] =>
  project.surfaces.flatMap((surface) =>
    surface.layout.placements.map(({ id, constraints }) => ({
      id,
      surfaceId: surface.id,
      groupId: constraints.keepTogether?.groupId,
    })),
  );

const unknownBox = (
  members: readonly Member[],
  ids: readonly PlacementId[],
): PlacementId | undefined =>
  ids.find((id) => members.every((member) => member.id !== id));

/** True when these boxes, and no others, are one group now. */
const isGroup = (
  members: readonly Member[],
  chosen: readonly Member[],
): boolean => {
  const { groupId } = chosen[0];
  return (
    groupId !== undefined &&
    chosen.every((member) => member.groupId === groupId) &&
    members.filter((member) => member.groupId === groupId).length ===
      chosen.length
  );
};

export const keepTogetherHandlers: Pick<
  CommandHandlers,
  "keepBoxesTogether" | "stopKeepingTogether"
> = {
  /** A box that is in another group leaves it. */
  keepBoxesTogether: (project, { placementIds }, { newIds }) => {
    const members = membersOf(project);
    const unknown = unknownBox(members, placementIds);
    if (unknown !== undefined) return unknownTarget("placement", unknown);
    const chosen = members.filter((item) => placementIds.includes(item.id));
    if (chosen.some((item) => item.surfaceId !== chosen[0].surfaceId)) {
      return failure({ reason: "different-surfaces" });
    }
    if (isGroup(members, chosen)) return draftOf(project);
    const groupId = keepTogetherGroupId(newIds(1)[0]);
    return draftOf(
      dissolveSmallGroups(
        mapPlacements(project, (placement) =>
          placementIds.includes(placement.id)
            ? {
                ...placement,
                constraints: {
                  ...placement.constraints,
                  keepTogether: { groupId, mode: "adjacent" },
                },
              }
            : placement,
        ),
      ),
    );
  },

  stopKeepingTogether: (project, { placementIds }) => {
    const unknown = unknownBox(membersOf(project), placementIds);
    return unknown === undefined
      ? draftOf(
          dissolveSmallGroups(
            mapPlacements(project, (placement) =>
              placementIds.includes(placement.id)
                ? withoutKeepTogether(placement)
                : placement,
            ),
          ),
        )
      : unknownTarget("placement", unknown);
  },
};
