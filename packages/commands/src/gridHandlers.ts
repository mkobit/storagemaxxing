import {
  findBaseById,
  findPartById,
} from "@storagemaxxing/catalog/catalogLookup";
import {
  placedPartId,
  type LayoutGridId,
  type PartId,
  type SpaceId,
} from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { Space } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { addUm } from "@storagemaxxing/geometry/Micrometres";
import {
  draftOf,
  type CommandHandlers,
  type CommandTools,
  type Draft,
} from "./CommandHandler";
import { findSpace, updateSpace } from "./editProject";
import { settleMount } from "./partMount";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";
import { refuseGridPlace } from "./refuseGridPlace";

type Target = {
  readonly spaceId: SpaceId;
  readonly layoutGridId: LayoutGridId;
};

type Edit = {
  readonly change: (grid: LayoutGrid) => LayoutGrid;
  readonly refuse?: (grid: LayoutGrid) => PlanFailure | null;
};

/** The mount of each part on a grid follows its base, if the part permits it. */
const withGrid = (
  space: Space,
  grid: LayoutGrid,
  catalog: FillCatalog,
): Space => {
  const { layout } = space;
  const grids = layout.grids.map((item) => (item.id === grid.id ? grid : item));
  return {
    ...space,
    layout: {
      ...layout,
      grids,
      placedParts: layout.placedParts.map((part) => ({
        ...part,
        mount: settleMount(part, part, grids, catalog) ?? part.mount,
      })),
    },
  };
};

const editGrid = (
  project: Project,
  { spaceId, layoutGridId }: Target,
  { catalog }: CommandTools,
  { change, refuse = () => null }: Edit,
): Draft => {
  const space = findSpace(project, spaceId);
  if (space === undefined) return unknownTarget("space", spaceId);
  const grid = space.layout.grids.find((item) => item.id === layoutGridId);
  if (grid === undefined) return unknownTarget("layoutGrid", layoutGridId);
  return (
    refuse(grid) ??
    draftOf(
      updateSpace(project, spaceId, (current) =>
        withGrid(current, change(grid), catalog),
      ),
    )
  );
};

/** The parts on the grid stay in their cells, also the parts from fill. */
const holding = (draft: Draft, { spaceId, layoutGridId }: Target): Draft =>
  draft.ok ? { ...draft, hold: { spaceId, layoutGridId } } : draft;

const moveGrid = (
  project: Project,
  target: Target,
  tools: CommandTools,
  change: (grid: LayoutGrid) => LayoutGrid,
): Draft => {
  const moved = (grid: LayoutGrid): LayoutGrid => ({
    ...change(grid),
    origin: "user",
  });
  return holding(
    editGrid(project, target, tools, {
      change: moved,
      refuse: (grid) =>
        refuseGridPlace(project, target.spaceId, moved(grid), tools.catalog),
    }),
    target,
  );
};

const refuseBase = (
  partId: PartId,
  { parts }: FillCatalog,
  { gridId }: LayoutGrid,
): PlanFailure | null => {
  const base = findBaseById(parts, partId);
  if (base === undefined) {
    return failure({
      reason:
        findPartById(parts, partId) === undefined
          ? "unknown-part"
          : "not-a-base",
      partId,
    });
  }
  return base.gridId === gridId
    ? null
    : failure({ reason: "base-of-other-grid", partId });
};

export const gridHandlers: Pick<
  CommandHandlers,
  "setBase" | "removeBase" | "slideGrid" | "rotateGrid" | "releaseGrid"
> = {
  setBase: (project, command, tools) => {
    const { partId, largestPlate } = command;
    const [id] = tools.newIds(1);
    const draft = editGrid(project, command, tools, {
      refuse: (grid) => refuseBase(partId, tools.catalog, grid),
      change: (grid) => {
        const { largestPlate: old, ...base } = grid.base ?? {
          id: placedPartId(id),
        };
        const next = largestPlate === undefined ? old : largestPlate;
        const baseChoice = { partId, ...(next && { largestPlate: next }) };
        return { ...grid, base: { id: base.id, ...baseChoice }, baseChoice };
      },
    });
    return holding(draft, command);
  },

  removeBase: (project, command, tools) =>
    holding(
      editGrid(project, command, tools, {
        change: ({ base: _, ...grid }) => ({ ...grid, baseChoice: "none" }),
      }),
      command,
    ),

  slideGrid: (project, command, tools) =>
    moveGrid(project, command, tools, (grid) => ({
      ...grid,
      position: createUmPoint(
        addUm(grid.position.x, command.by.x),
        addUm(grid.position.y, command.by.y),
      ),
    })),

  rotateGrid: (project, command, tools) =>
    moveGrid(project, command, tools, (grid) => ({
      ...grid,
      rotation: command.rotation,
    })),

  releaseGrid: (project, command, tools) =>
    editGrid(project, command, tools, {
      change: ({ baseChoice, ...grid }) => ({
        ...grid,
        origin: "auto",
        ...(baseChoice === undefined || baseChoice === "none"
          ? {}
          : { baseChoice }),
      }),
    }),
};
