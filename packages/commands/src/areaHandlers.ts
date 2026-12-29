import {
  areaId as toAreaId,
  type AreaId,
  type SpaceId,
} from "@storagemaxxing/domain/Ids";
import type { Area, Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { joinRects, moveEdge, spanOf, withSpan } from "./areaEdges";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import { findSpace, updateSpace } from "./editProject";
import { failure, unknownTarget } from "./PlanFailure";

type Target = { readonly spaceId: SpaceId; readonly areaId: AreaId };

const findArea = ({ areas }: Space, id: AreaId): Area | undefined =>
  areas.find((area) => area.id === id);

const withAreas = (
  project: Project,
  { id }: Space,
  areas: readonly Area[],
): Draft => draftOf(updateSpace(project, id, (space) => ({ ...space, areas })));

const editArea = (
  project: Project,
  { spaceId, areaId }: Target,
  edit: (space: Space, area: Area) => Draft,
): Draft => {
  const space = findSpace(project, spaceId);
  if (space === undefined) return unknownTarget("space", spaceId);
  const area = findArea(space, areaId);
  return area === undefined ? unknownTarget("area", areaId) : edit(space, area);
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
    editArea(project, command, (space, area) => {
      const { across, at, name } = command;
      const axis = across === "width" ? "x" : "y";
      const { from, to } = spanOf(area.outline, axis);
      if (at <= from || at >= to) {
        return failure({
          reason: "area-would-disappear",
          spaceId: space.id,
          areaIds: [area.id],
        });
      }
      const first = withSpan(area.outline, axis, { from, to: at });
      const second = withSpan(area.outline, axis, { from: at, to });
      return withAreas(project, space, [
        ...space.areas.map((item) =>
          item === area ? { ...area, outline: first } : item,
        ),
        { id: toAreaId(newIds(1)[0]), name, outline: second },
      ]);
    }),

  moveAreaEdge: (project, command) =>
    editArea(project, command, (space, area) => {
      const { axis, end } = SIDES[command.side];
      const edge = spanOf(area.outline, axis)[end];
      const isInside = space.areas.some(
        ({ outline }) =>
          spanOf(outline, axis)[end === "from" ? "to" : "from"] === edge,
      );
      if (!isInside) {
        return failure({ reason: "edge-at-border", areaId: area.id });
      }
      const { areas, lost } = moveEdge(space.areas, area, {
        axis,
        edge,
        to: command.to,
      });
      return lost.length > 0
        ? failure({
            reason: "area-would-disappear",
            spaceId: space.id,
            areaIds: lost,
          })
        : withAreas(project, space, areas);
    }),

  /** The rules of the removed area go away. */
  joinAreas: (project, { spaceId, keepAreaId, removeAreaId }) =>
    editArea(project, { spaceId, areaId: keepAreaId }, (space, kept) => {
      const removed = findArea(space, removeAreaId);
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
          rules: project.rules.filter(
            ({ scope }) =>
              scope.kind !== "area" ||
              scope.spaceId !== spaceId ||
              scope.areaId !== removeAreaId,
          ),
        },
        space,
        space.areas.flatMap((area) => {
          if (area === removed) return [];
          return area === kept ? [{ ...kept, outline }] : [area];
        }),
      );
    }),

  renameArea: (project, command) =>
    editArea(project, command, (space, area) =>
      withAreas(
        project,
        space,
        space.areas.map((item) =>
          item === area ? { ...area, name: command.name } : item,
        ),
      ),
    ),
};
