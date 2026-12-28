import { groupId as toGroupId } from "@storagemaxxing/domain/Ids";
import { draftOf, type CommandHandlers } from "./CommandHandler";
import { unknownTarget } from "./PlanFailure";

export const groupHandlers: Pick<
  CommandHandlers,
  "addGroup" | "renameGroup" | "removeGroup"
> = {
  addGroup: (project, { name }, { newIds }) =>
    draftOf({
      ...project,
      groups: [...project.groups, { id: toGroupId(newIds(1)[0]), name }],
    }),

  renameGroup: (project, { groupId, name }) =>
    project.groups.some((group) => group.id === groupId)
      ? draftOf({
          ...project,
          groups: project.groups.map((group) =>
            group.id === groupId ? { ...group, name } : group,
          ),
        })
      : unknownTarget("group", groupId),

  /** The surfaces stay and have no group. */
  removeGroup: (project, { groupId }) =>
    project.groups.some((group) => group.id === groupId)
      ? draftOf({
          ...project,
          groups: project.groups.filter((group) => group.id !== groupId),
          surfaces: project.surfaces.map((surface) => {
            const { groupId: current, ...rest } = surface;
            return current === groupId ? rest : surface;
          }),
          constraints: project.constraints.filter(
            ({ scope }) => scope.kind !== "group" || scope.groupId !== groupId,
          ),
        })
      : unknownTarget("group", groupId),
};
