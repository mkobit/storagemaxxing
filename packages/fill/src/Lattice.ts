import type { GridId } from "@storagemaxxing/domain/Ids";
import { boxesOverlap, clipBox, isEmptyBox, type FillBox } from "./Boxes";
import type { VariantCells } from "./PartVariant";

export type PlanGrid = {
  readonly gridId: GridId;
  readonly extent: FillBox;
};

/** Cell positions from one grid. `added` is set when fill must install it. */
export type Lattice = {
  readonly originX: number;
  readonly originY: number;
  /** The full cells that are in the area. */
  readonly limit: FillBox;
  readonly added: PlanGrid | null;
};

/** The part of a grid extent that whole cells cover. */
export const fullCells = (extent: FillBox, pitch: number): FillBox => ({
  x0: extent.x0,
  y0: extent.y0,
  x1: extent.x0 + Math.floor((extent.x1 - extent.x0) / pitch) * pitch,
  y1: extent.y0 + Math.floor((extent.y1 - extent.y0) / pitch) * pitch,
});

const newLattice = (
  gridId: GridId,
  pitch: number,
  area: FillBox,
  grids: readonly PlanGrid[],
): readonly Lattice[] => {
  const extent = fullCells(area, pitch);
  if (isEmptyBox(extent)) return [];
  if (grids.some((grid) => boxesOverlap(grid.extent, extent))) return [];
  return [
    {
      originX: extent.x0,
      originY: extent.y0,
      limit: extent,
      added: { gridId, extent },
    },
  ];
};

/**
 * The cell positions for one grid in one area. Without an installation of the
 * grid, a new one can go at the corner of the area, if no other grid is there.
 */
export const latticesFor = (
  cells: Pick<VariantCells, "gridId" | "pitch">,
  area: FillBox,
  grids: readonly PlanGrid[],
): readonly Lattice[] => {
  const installed = grids.filter(
    (grid) => grid.gridId === cells.gridId && boxesOverlap(grid.extent, area),
  );
  if (installed.length === 0) {
    return newLattice(cells.gridId, cells.pitch, area, grids);
  }
  return installed.flatMap(({ extent }) => {
    const limit = clipBox(fullCells(extent, cells.pitch), area);
    return limit === null
      ? []
      : [{ originX: extent.x0, originY: extent.y0, limit, added: null }];
  });
};
