import {
  obstructionId as toObstructionId,
  type ObstructionId,
  type SpaceId,
} from "@storagemaxxing/domain/Ids";
import type { Obstruction } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { createRect } from "@storagemaxxing/geometry/Outline";
import { draftOf, type CommandHandlers, type Draft } from "./CommandHandler";
import { findSpace, updateSpace } from "./editProject";
import { unknownTarget } from "./PlanFailure";

type Target = {
  readonly spaceId: SpaceId;
  readonly obstructionId: ObstructionId;
};

/** Replace one obstruction with the result of `change`: none or one. */
const editObstruction = (
  project: Project,
  { spaceId, obstructionId }: Target,
  change: (obstruction: Obstruction) => readonly Obstruction[],
): Draft => {
  const space = findSpace(project, spaceId);
  if (space === undefined) return unknownTarget("space", spaceId);
  if (space.obstructions.every((item) => item.id !== obstructionId)) {
    return unknownTarget("obstruction", obstructionId);
  }
  return draftOf(
    updateSpace(project, spaceId, (current) => ({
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
    const { spaceId, name, position, width, depth } = command;
    if (findSpace(project, spaceId) === undefined) {
      return unknownTarget("space", spaceId);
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
      updateSpace(project, spaceId, (space) => ({
        ...space,
        obstructions: [...space.obstructions, added],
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
