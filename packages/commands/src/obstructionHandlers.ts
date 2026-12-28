import {
  obstructionId as toObstructionId,
  type ObstructionId,
  type SurfaceId,
} from "@storagemaxxing/domain/Ids";
import type { Obstruction } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { createRect } from "@storagemaxxing/geometry/Outline";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import { findSurface, updateSurface } from "./editProject";
import { unknownTarget } from "./PlanFailure";

type Target = {
  readonly surfaceId: SurfaceId;
  readonly obstructionId: ObstructionId;
};

/** Replace one obstruction with the result of `change`: none or one. */
const editObstruction = (
  project: Project,
  { surfaceId, obstructionId }: Target,
  change: (obstruction: Obstruction) => readonly Obstruction[],
): Draft => {
  const surface = findSurface(project, surfaceId);
  if (surface === undefined) return unknownTarget("surface", surfaceId);
  if (surface.obstructions.every((item) => item.id !== obstructionId)) {
    return unknownTarget("obstruction", obstructionId);
  }
  return draftOf(
    updateSurface(project, surfaceId, (current) => ({
      ...current,
      obstructions: current.obstructions.flatMap((item) =>
        item.id === obstructionId ? change(item) : [item],
      ),
    })),
  );
};

/** `undefined` keeps the limit, and `null` removes it. */
const withLimit = (
  { maxAllowedHeight: old, ...rest }: Obstruction,
  limit: Obstruction["maxAllowedHeight"] | null,
): Obstruction => {
  const next = limit === undefined ? old : limit;
  return next === undefined || next === null
    ? rest
    : { ...rest, maxAllowedHeight: next };
};

export const obstructionHandlers: Pick<
  CommandHandlers,
  | "addObstruction"
  | "moveObstruction"
  | "resizeObstruction"
  | "removeObstruction"
> = {
  addObstruction: (project, command, { newIds }) => {
    const { surfaceId, name, position, width, depth } = command;
    if (findSurface(project, surfaceId) === undefined) {
      return unknownTarget("surface", surfaceId);
    }
    const added = withLimit(
      {
        id: toObstructionId(newIds(1)[0]),
        name,
        outline: createRect(position.x, position.y, width, depth),
      },
      command.maxAllowedHeight,
    );
    return draftOf(
      updateSurface(project, surfaceId, (surface) => ({
        ...surface,
        obstructions: [...surface.obstructions, added],
      })),
    );
  },

  moveObstruction: (project, command) =>
    editObstruction(project, command, (item) => [
      {
        ...item,
        outline: createRect(
          command.position.x,
          command.position.y,
          item.outline.width,
          item.outline.height,
        ),
      },
    ]),

  resizeObstruction: (project, command) =>
    editObstruction(project, command, (item) => [
      withLimit(
        {
          ...item,
          outline: createRect(
            item.outline.x,
            item.outline.y,
            command.width,
            command.depth,
          ),
        },
        command.maxAllowedHeight,
      ),
    ]),

  removeObstruction: (project, command) =>
    editObstruction(project, command, () => []),
};
