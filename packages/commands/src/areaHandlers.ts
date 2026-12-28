import {
  areaId as toAreaId,
  type AreaId,
  type SurfaceId,
} from "@storagemaxxing/domain/Ids";
import type { Area, Surface } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { joinRects, moveEdge, spanOf, withSpan } from "./areaEdges";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import { findSurface, updateSurface } from "./editProject";
import { failure, unknownTarget } from "./PlanFailure";

type Target = { readonly surfaceId: SurfaceId; readonly areaId: AreaId };

const findArea = ({ areas }: Surface, id: AreaId): Area | undefined =>
  areas.find((area) => area.id === id);

const withAreas = (
  project: Project,
  { id }: Surface,
  areas: readonly Area[],
): Draft =>
  draftOf(updateSurface(project, id, (surface) => ({ ...surface, areas })));

const editArea = (
  project: Project,
  { surfaceId, areaId }: Target,
  edit: (surface: Surface, area: Area) => Draft,
): Draft => {
  const surface = findSurface(project, surfaceId);
  if (surface === undefined) return unknownTarget("surface", surfaceId);
  const area = findArea(surface, areaId);
  return area === undefined
    ? unknownTarget("area", areaId)
    : edit(surface, area);
};

const SIDES = {
  left: { axis: "x", end: "from" },
  right: { axis: "x", end: "to" },
  front: { axis: "y", end: "from" },
  back: { axis: "y", end: "to" },
} as const;

export const areaHandlers: Pick<
  CommandHandlers,
  "divideArea" | "moveAreaEdge" | "joinAreas" | "renameArea"
> = {
  /** The first part keeps the ID and the rules. The second part has no rule. */
  divideArea: (project, command, { newIds }) =>
    editArea(project, command, (surface, area) => {
      const { across, at, name } = command;
      const axis = across === "width" ? "x" : "y";
      const { from, to } = spanOf(area.outline, axis);
      if (at <= from || at >= to) {
        return failure({
          reason: "area-would-disappear",
          surfaceId: surface.id,
          areaIds: [area.id],
        });
      }
      const first = withSpan(area.outline, axis, { from, to: at });
      const second = withSpan(area.outline, axis, { from: at, to });
      return withAreas(project, surface, [
        ...surface.areas.map((item) =>
          item === area ? { ...area, outline: first } : item,
        ),
        { id: toAreaId(newIds(1)[0]), name, outline: second },
      ]);
    }),

  moveAreaEdge: (project, command) =>
    editArea(project, command, (surface, area) => {
      const { axis, end } = SIDES[command.side];
      const edge = spanOf(area.outline, axis)[end];
      const isInside = surface.areas.some(
        ({ outline }) =>
          spanOf(outline, axis)[end === "from" ? "to" : "from"] === edge,
      );
      if (!isInside) {
        return failure({ reason: "edge-at-border", areaId: area.id });
      }
      const { areas, lost } = moveEdge(surface.areas, area, {
        axis,
        edge,
        to: command.to,
      });
      return lost.length > 0
        ? failure({
            reason: "area-would-disappear",
            surfaceId: surface.id,
            areaIds: lost,
          })
        : withAreas(project, surface, areas);
    }),

  /** The rules of the removed area go away. */
  joinAreas: (project, { surfaceId, keepAreaId, removeAreaId }) =>
    editArea(project, { surfaceId, areaId: keepAreaId }, (surface, kept) => {
      const removed = findArea(surface, removeAreaId);
      if (removed === undefined) return unknownTarget("area", removeAreaId);
      const outline = joinRects(kept.outline, removed.outline);
      if (outline === null) {
        return failure({
          reason: "areas-not-a-rectangle",
          areaIds: [keepAreaId, removeAreaId],
        });
      }
      return withAreas(
        {
          ...project,
          constraints: project.constraints.filter(
            ({ scope }) =>
              scope.kind !== "area" ||
              scope.surfaceId !== surfaceId ||
              scope.areaId !== removeAreaId,
          ),
        },
        surface,
        surface.areas.flatMap((area) => {
          if (area === removed) return [];
          return area === kept ? [{ ...kept, outline }] : [area];
        }),
      );
    }),

  renameArea: (project, command) =>
    editArea(project, command, (surface, area) =>
      withAreas(
        project,
        surface,
        surface.areas.map((item) =>
          item === area ? { ...area, name: command.name } : item,
        ),
      ),
    ),
};
