import {
  keepTogetherGroupId,
  type KeepTogetherGroupId,
  type PlacedPartId,
} from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import {
  dissolveSmallGroups,
  mapPlacedParts,
  withoutKeepTogether,
} from "./editProject";
import { failure, unknownTarget } from "./PlanFailure";

type Member = {
  readonly id: PlacedPartId;
  readonly spaceId: string;
  readonly groupId: KeepTogetherGroupId | undefined;
};

const membersOf = (project: Project): readonly Member[] =>
  project.spaces.flatMap((space) =>
    space.layout.placedParts.map(({ id, settings }) => ({
      id,
      spaceId: space.id,
      groupId: settings.keepTogether?.groupId,
    })),
  );

const unknownPart = (
  members: readonly Member[],
  ids: readonly PlacedPartId[],
): PlacedPartId | undefined =>
  ids.find((id) => members.every((member) => member.id !== id));

/** True when these parts, and no others, are one group now. */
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
  "keepPartsTogether" | "stopKeepingTogether"
> = {
  /** A part that is in another group leaves it. */
  keepPartsTogether: (project, { placedPartIds }, { newIds }) => {
    const members = membersOf(project);
    const unknown = unknownPart(members, placedPartIds);
    if (unknown !== undefined) return unknownTarget("placedPart", unknown);
    const chosen = members.filter((item) => placedPartIds.includes(item.id));
    if (chosen.some((item) => item.spaceId !== chosen[0].spaceId)) {
      return failure({ reason: "different-spaces" });
    }
    if (isGroup(members, chosen)) return draftOf(project);
    const groupId = keepTogetherGroupId(newIds(1)[0]);
    return draftOf(
      dissolveSmallGroups(
        mapPlacedParts(project, (placedPart) =>
          placedPartIds.includes(placedPart.id)
            ? {
                ...placedPart,
                settings: {
                  ...placedPart.settings,
                  keepTogether: { groupId, mode: "adjacent" },
                },
              }
            : placedPart,
        ),
      ),
    );
  },

  stopKeepingTogether: (project, { placedPartIds }) => {
    const unknown = unknownPart(membersOf(project), placedPartIds);
    return unknown === undefined
      ? draftOf(
          dissolveSmallGroups(
            mapPlacedParts(project, (placedPart) =>
              placedPartIds.includes(placedPart.id)
                ? withoutKeepTogether(placedPart)
                : placedPart,
            ),
          ),
        )
      : unknownTarget("placedPart", unknown);
  },
};
