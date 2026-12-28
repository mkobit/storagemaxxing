import { findGridTileById } from "@storagemaxxing/catalog/catalogLookup";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import type { GridInstallationId, SurfaceId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import type { CommandHandlers, Draft } from "./CommandHandler";
import { findSurface, updateSurface } from "./editProject";
import { failure, unknownTarget, type PlanFailure } from "./PlanFailure";

type Target = {
  readonly surfaceId: SurfaceId;
  readonly installationId: GridInstallationId;
};

/** Change one grid. No box moves, so no refill is necessary. */
const editGrid = (
  project: Project,
  { surfaceId, installationId }: Target,
  change: Partial<Pick<GridInstallation, "tilePartId" | "splitStrategy">>,
  refuse: (grid: GridInstallation) => PlanFailure | null = () => null,
): Draft => {
  const surface = findSurface(project, surfaceId);
  if (surface === undefined) return unknownTarget("surface", surfaceId);
  const { gridInstallations } = surface.layout;
  const grid = gridInstallations.find((item) => item.id === installationId);
  if (grid === undefined) {
    return unknownTarget("gridInstallation", installationId);
  }
  return (
    refuse(grid) ?? {
      ok: true,
      refill: "none",
      project: updateSurface(project, surfaceId, (current) => ({
        ...current,
        layout: {
          ...current.layout,
          gridInstallations: gridInstallations.map((item) =>
            item === grid ? { ...grid, ...change } : item,
          ),
        },
      })),
    }
  );
};

export const gridHandlers: Pick<
  CommandHandlers,
  "setGridTile" | "setGridSplit"
> = {
  setGridTile: (project, command, { catalog }) => {
    const { tilePartId } = command;
    const tile = findGridTileById(catalog.gridTiles, tilePartId);
    if (tile === undefined) {
      return failure({ reason: "unknown-part", partId: tilePartId });
    }
    return editGrid(project, command, { tilePartId }, ({ gridId }) =>
      tile.gridId === gridId
        ? null
        : failure({ reason: "tile-of-other-grid", partId: tilePartId }),
    );
  },

  setGridSplit: (project, command) =>
    editGrid(project, command, { splitStrategy: command.split }),
};
