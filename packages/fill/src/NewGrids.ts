import {
  layoutGridId,
  placedPartId,
  type LayoutGridId,
  type PlacedPartId,
} from "@storagemaxxing/domain/Ids";
import type { Base, LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { boundsOf } from "./Boxes";
import type { GridScene } from "./GridOptions";
import { newIds } from "./NewIds";
import { gridNeedOf, savedGridOf, type PlanGrid } from "./PlanGrid";
import type { FillCatalog } from "./FillInput";

/** Fill does not add a base when the inventory has no more of it. */
export const baseLimit = (
  project: Project,
  systems: readonly System[],
): GridScene["hasBase"] => {
  const left = new Map(
    listPartCounts(project, systems).map((item) => [item.partId, item.left]),
  );
  return (basePartId, grids) => {
    const added = grids.filter(
      (grid) => grid.isNew && grid.basePartId === basePartId,
    ).length;
    return added < (left.get(basePartId) ?? Infinity);
  };
};

const baseOf = (
  { basePartId, saved }: PlanGrid,
  id: PlacedPartId,
): Base | undefined => {
  if (basePartId === null) return undefined;
  return saved?.base ?? { id, partId: basePartId };
};

/** The cell 0, 0 of a new grid is at the corner of its area. */
const newGridOf = (
  grid: PlanGrid,
  ids: { readonly grid: LayoutGridId; readonly base: PlacedPartId },
): LayoutGrid => {
  const { gridId, pitch, x, y, boxes, saved } = grid;
  const bounds = boundsOf(boxes);
  const base = baseOf(grid, ids.base);
  return {
    id: saved?.id ?? ids.grid,
    origin: "auto",
    gridId,
    position: createUmPoint(micrometres(bounds.x0), micrometres(bounds.y0)),
    rotation: 0,
    cells: boxes.map(({ x0, y0, x1, y1 }) => ({
      x: (x0 - x) / pitch,
      y: (y0 - y) / pitch,
      columns: (x1 - x0) / pitch,
      rows: (y1 - y0) / pitch,
    })),
    ...(base === undefined ? {} : { base }),
  };
};

/**
 * The layout grids of a space after a refill, by the key of their plan. A saved
 * grid without a cell goes away. A grid that the catalog does not have stays.
 */
export const layoutGridsOf = (
  saved: readonly LayoutGrid[],
  grids: readonly PlanGrid[],
  names: { readonly idSeed: string; readonly taken: ReadonlySet<string> },
  catalog: FillCatalog,
): ReadonlyMap<string, LayoutGrid> => {
  const added = grids.filter((grid) => grid.isNew);
  const { idSeed, taken } = names;
  const gridIds = newIds(`${idSeed}-g`, added.length, taken);
  const baseIds = newIds(`${idSeed}-b`, added.length, taken);
  return new Map([
    ...saved.flatMap((item): readonly (readonly [string, LayoutGrid])[] => {
      const plan = grids.find((grid) => !grid.isNew && grid.key === item.id);
      if (plan !== undefined) return [[item.id, savedGridOf(plan, item)]];
      return gridNeedOf(item, catalog) === null ? [[item.id, item]] : [];
    }),
    ...added.map((grid, index): readonly [string, LayoutGrid] => [
      grid.key,
      newGridOf(grid, {
        grid: layoutGridId(gridIds[index]),
        base: placedPartId(baseIds[index]),
      }),
    ]),
  ]);
};
