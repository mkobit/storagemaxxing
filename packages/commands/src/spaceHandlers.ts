import {
  areaId,
  spaceId as toSpaceId,
  spaceTypeId,
  type GroupId,
  type SpaceId,
} from "@storagemaxxing/domain/Ids";
import {
  createEmptyLayout,
  type Space,
  type SpaceType,
} from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import type { Scope } from "@storagemaxxing/domain/Scope";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import {
  dissolveSmallGroups,
  dropUnusedSpaceType,
  findSpace,
  updateSpace,
} from "./editProject";
import { fitAreas } from "./fitAreas";
import type { SpaceSize } from "./PlanCommand";
import { failure, unknownTarget } from "./PlanFailure";

const hasGroup = (project: Project, id: GroupId | null | undefined): boolean =>
  id === null ||
  id === undefined ||
  project.groups.some((group) => group.id === id);

const resized = (spaceType: SpaceType, size: SpaceSize): SpaceType => ({
  ...spaceType,
  outline: createRect(
    spaceType.outline.x,
    spaceType.outline.y,
    size.width,
    size.depth,
  ),
  usableHeight: size.usableHeight,
});

const newSpaceType = (
  id: string,
  name: string,
  size: SpaceSize,
): SpaceType => ({
  id: spaceTypeId(id),
  name,
  outline: createRect(micrometres(0), micrometres(0), size.width, size.depth),
  usableHeight: size.usableHeight,
});

/** Give `spaces` the space type `next`, which replaces the space type with its ID. */
const applySpaceType = (
  project: Project,
  spaces: readonly Space[],
  old: SpaceType,
  next: SpaceType,
): Draft => {
  const fitted = spaces.map((space) => ({
    space,
    ...fitAreas(space.areas, old.outline, next.outline),
  }));
  const broken = fitted.find((item) => item.lost.length > 0);
  if (broken !== undefined) {
    return failure({
      reason: "area-would-disappear",
      spaceId: broken.space.id,
      areaIds: broken.lost,
    });
  }
  const isNew = project.spaceTypes.every(
    (spaceType) => spaceType.id !== next.id,
  );
  return draftOf({
    ...project,
    spaceTypes: isNew
      ? [...project.spaceTypes, next]
      : project.spaceTypes.map((spaceType) =>
          spaceType.id === next.id ? next : spaceType,
        ),
    spaces: project.spaces.map((space) => {
      const change = fitted.find((item) => item.space.id === space.id);
      return change === undefined
        ? space
        : { ...space, spaceTypeId: next.id, areas: change.areas };
    }),
  });
};

const isOnSpace = (scope: Scope, id: SpaceId): boolean =>
  (scope.kind === "space" || scope.kind === "area") && scope.spaceId === id;

export const spaceHandlers: Pick<
  CommandHandlers,
  | "addSpace"
  | "resizeSpace"
  | "renameSpace"
  | "setSpaceGroup"
  | "removeSpace"
  | "resizeSpaceType"
> = {
  addSpace: (project, command, { newIds }) => {
    const { name, spaceKind, groupId, spaceType: choice } = command;
    const [id, area, spaceTypeId] = newIds(3);
    const spaceType =
      choice.kind === "new"
        ? newSpaceType(spaceTypeId, name, choice.size)
        : project.spaceTypes.find((item) => item.id === choice.spaceTypeId);
    if (spaceType === undefined) {
      return unknownTarget(
        "spaceType",
        choice.kind === "existing" ? choice.spaceTypeId : spaceTypeId,
      );
    }
    if (!hasGroup(project, groupId)) {
      return unknownTarget("group", groupId ?? "");
    }
    const space: Space = {
      id: toSpaceId(id),
      ...(groupId === undefined ? {} : { groupId }),
      name,
      kind: spaceKind,
      spaceTypeId: spaceType.id,
      areas: [{ id: areaId(area), name: "All", outline: spaceType.outline }],
      obstructions: [],
      layout: createEmptyLayout(),
    };
    return draftOf({
      ...project,
      spaceTypes:
        choice.kind === "new"
          ? [...project.spaceTypes, spaceType]
          : project.spaceTypes,
      spaces: [...project.spaces, space],
    });
  },

  resizeSpace: (project, { spaceId, size }, { newIds }) => {
    const space = findSpace(project, spaceId);
    if (space === undefined) return unknownTarget("space", spaceId);
    const old = project.spaceTypes.find(
      (spaceType) => spaceType.id === space.spaceTypeId,
    );
    if (old === undefined) {
      return unknownTarget("spaceType", space.spaceTypeId);
    }
    const next = resized(old, size);
    if (isSameData(old, next)) return draftOf(project);
    const isShared = project.spaces.some(
      (other) => other.id !== spaceId && other.spaceTypeId === old.id,
    );
    return applySpaceType(
      project,
      [space],
      old,
      isShared
        ? { ...next, id: spaceTypeId(newIds(1)[0]), name: space.name }
        : next,
    );
  },

  resizeSpaceType: (project, { spaceTypeId, size }) => {
    const old = project.spaceTypes.find(
      (spaceType) => spaceType.id === spaceTypeId,
    );
    return old === undefined
      ? unknownTarget("spaceType", spaceTypeId)
      : applySpaceType(
          project,
          project.spaces.filter((space) => space.spaceTypeId === spaceTypeId),
          old,
          resized(old, size),
        );
  },

  renameSpace: (project, { spaceId, name }) =>
    findSpace(project, spaceId) === undefined
      ? unknownTarget("space", spaceId)
      : draftOf(
          updateSpace(project, spaceId, (space) => ({
            ...space,
            name,
          })),
        ),

  setSpaceGroup: (project, { spaceId, groupId }) => {
    if (findSpace(project, spaceId) === undefined) {
      return unknownTarget("space", spaceId);
    }
    if (!hasGroup(project, groupId)) {
      return unknownTarget("group", groupId ?? "");
    }
    return draftOf(
      updateSpace(project, spaceId, ({ groupId: _old, ...space }) =>
        groupId === null ? space : { ...space, groupId },
      ),
    );
  },

  removeSpace: (project, { spaceId }) => {
    const removed = findSpace(project, spaceId);
    if (removed === undefined) return unknownTarget("space", spaceId);
    const rest: Project = {
      ...project,
      spaces: project.spaces.filter((space) => space.id !== spaceId),
      rules: project.rules.filter((rule) => !isOnSpace(rule.scope, spaceId)),
    };
    return draftOf(
      dissolveSmallGroups(dropUnusedSpaceType(rest, removed.spaceTypeId)),
    );
  },
};
