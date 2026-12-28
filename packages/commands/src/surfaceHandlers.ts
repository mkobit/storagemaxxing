import {
  areaId,
  surfaceId as toSurfaceId,
  surfaceShapeId,
  type GroupId,
  type SurfaceId,
} from "@storagemaxxing/domain/Ids";
import {
  createEmptyLayout,
  type Surface,
  type SurfaceShape,
} from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { isSameData } from "@storagemaxxing/domain/SameData";
import type { Scope } from "@storagemaxxing/domain/Scope";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import {
  dissolveSmallGroups,
  dropUnusedShape,
  findSurface,
  updateSurface,
} from "./editProject";
import { fitAreas } from "./fitAreas";
import type { SurfaceSize } from "./PlanCommand";
import { failure, unknownTarget } from "./PlanFailure";

const hasGroup = (project: Project, id: GroupId | null | undefined): boolean =>
  id === null ||
  id === undefined ||
  project.groups.some((group) => group.id === id);

const resized = (shape: SurfaceShape, size: SurfaceSize): SurfaceShape => ({
  ...shape,
  outline: createRect(shape.outline.x, shape.outline.y, size.width, size.depth),
  usableHeight: size.usableHeight,
});

const newShape = (
  id: string,
  name: string,
  size: SurfaceSize,
): SurfaceShape => ({
  id: surfaceShapeId(id),
  name,
  outline: createRect(micrometres(0), micrometres(0), size.width, size.depth),
  usableHeight: size.usableHeight,
});

/** Give `surfaces` the shape `next`, which replaces the shape with its ID. */
const applyShape = (
  project: Project,
  surfaces: readonly Surface[],
  old: SurfaceShape,
  next: SurfaceShape,
): Draft => {
  const fitted = surfaces.map((surface) => ({
    surface,
    ...fitAreas(surface.areas, old.outline, next.outline),
  }));
  const broken = fitted.find((item) => item.lost.length > 0);
  if (broken !== undefined) {
    return failure({
      reason: "area-would-disappear",
      surfaceId: broken.surface.id,
      areaIds: broken.lost,
    });
  }
  const isNew = project.surfaceShapes.every((shape) => shape.id !== next.id);
  return draftOf({
    ...project,
    surfaceShapes: isNew
      ? [...project.surfaceShapes, next]
      : project.surfaceShapes.map((shape) =>
          shape.id === next.id ? next : shape,
        ),
    surfaces: project.surfaces.map((surface) => {
      const change = fitted.find((item) => item.surface.id === surface.id);
      return change === undefined
        ? surface
        : { ...surface, shapeId: next.id, areas: change.areas };
    }),
  });
};

const isOnSurface = (scope: Scope, id: SurfaceId): boolean =>
  (scope.kind === "surface" || scope.kind === "area") && scope.surfaceId === id;

export const surfaceHandlers: Pick<
  CommandHandlers,
  | "addSurface"
  | "resizeSurface"
  | "renameSurface"
  | "setSurfaceGroup"
  | "removeSurface"
  | "resizeShape"
> = {
  addSurface: (project, command, { newIds }) => {
    const { name, surfaceKind, groupId, shape: choice } = command;
    const [id, area, shapeId] = newIds(3);
    const shape =
      choice.kind === "new"
        ? newShape(shapeId, name, choice.size)
        : project.surfaceShapes.find((item) => item.id === choice.shapeId);
    if (shape === undefined) {
      return unknownTarget(
        "surfaceShape",
        choice.kind === "existing" ? choice.shapeId : shapeId,
      );
    }
    if (!hasGroup(project, groupId)) {
      return unknownTarget("group", groupId ?? "");
    }
    const surface: Surface = {
      id: toSurfaceId(id),
      ...(groupId === undefined ? {} : { groupId }),
      name,
      kind: surfaceKind,
      shapeId: shape.id,
      areas: [{ id: areaId(area), name: "All", outline: shape.outline }],
      obstructions: [],
      layout: createEmptyLayout(),
    };
    return draftOf({
      ...project,
      surfaceShapes:
        choice.kind === "new"
          ? [...project.surfaceShapes, shape]
          : project.surfaceShapes,
      surfaces: [...project.surfaces, surface],
    });
  },

  resizeSurface: (project, { surfaceId, size }, { newIds }) => {
    const surface = findSurface(project, surfaceId);
    if (surface === undefined) return unknownTarget("surface", surfaceId);
    const old = project.surfaceShapes.find(
      (shape) => shape.id === surface.shapeId,
    );
    if (old === undefined) {
      return unknownTarget("surfaceShape", surface.shapeId);
    }
    const next = resized(old, size);
    if (isSameData(old, next)) return draftOf(project);
    const isShared = project.surfaces.some(
      (other) => other.id !== surfaceId && other.shapeId === old.id,
    );
    return applyShape(
      project,
      [surface],
      old,
      isShared
        ? { ...next, id: surfaceShapeId(newIds(1)[0]), name: surface.name }
        : next,
    );
  },

  resizeShape: (project, { shapeId, size }) => {
    const old = project.surfaceShapes.find((shape) => shape.id === shapeId);
    return old === undefined
      ? unknownTarget("surfaceShape", shapeId)
      : applyShape(
          project,
          project.surfaces.filter((surface) => surface.shapeId === shapeId),
          old,
          resized(old, size),
        );
  },

  renameSurface: (project, { surfaceId, name }) =>
    findSurface(project, surfaceId) === undefined
      ? unknownTarget("surface", surfaceId)
      : draftOf(
          updateSurface(project, surfaceId, (surface) => ({
            ...surface,
            name,
          })),
        ),

  setSurfaceGroup: (project, { surfaceId, groupId }) => {
    if (findSurface(project, surfaceId) === undefined) {
      return unknownTarget("surface", surfaceId);
    }
    if (!hasGroup(project, groupId)) {
      return unknownTarget("group", groupId ?? "");
    }
    return draftOf(
      updateSurface(project, surfaceId, ({ groupId: _old, ...surface }) =>
        groupId === null ? surface : { ...surface, groupId },
      ),
    );
  },

  removeSurface: (project, { surfaceId }) => {
    const removed = findSurface(project, surfaceId);
    if (removed === undefined) return unknownTarget("surface", surfaceId);
    const rest: Project = {
      ...project,
      surfaces: project.surfaces.filter((surface) => surface.id !== surfaceId),
      constraints: project.constraints.filter(
        (constraint) => !isOnSurface(constraint.scope, surfaceId),
      ),
    };
    return draftOf(dissolveSmallGroups(dropUnusedShape(rest, removed.shapeId)));
  },
};
