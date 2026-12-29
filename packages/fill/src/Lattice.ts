import type { GridId } from "@storagemaxxing/domain/Ids";
import {
  boxesOverlap,
  clipBox,
  isEmptyBox,
  maximalBoxesIn,
  takeBoxes,
  type FillBox,
} from "./Boxes";
import type { VariantCells } from "./PartVariant";
import { overlapsRegion, type FillRegion } from "./Regions";

export type PlanGrid = {
  readonly gridId: GridId;
  readonly extent: FillBox;
};

/** Cell positions in one rectangle of a region. */
export type Lattice = {
  readonly originX: number;
  readonly originY: number;
  /** A maximal rectangle of the full cells that are in the region. */
  readonly limit: FillBox;
  /** The grids that fill must install for this position, or none. */
  readonly added: readonly PlanGrid[];
};

/** The part of a grid extent that whole cells cover. */
export const fullCells = (extent: FillBox, pitch: number): FillBox => ({
  x0: extent.x0,
  y0: extent.y0,
  x1: extent.x0 + Math.floor((extent.x1 - extent.x0) / pitch) * pitch,
  y1: extent.y0 + Math.floor((extent.y1 - extent.y0) / pitch) * pitch,
});

/**
 * The grids that a region without a grid gets. The cells start at the corner of
 * the bounds of the region. A cell that is not fully in the region is left out,
 * so an L has two grids or more. Their cells align, thus they are one lattice.
 */
export const newGridExtents = (
  { bounds, outside }: FillRegion,
  pitch: number,
): readonly FillBox[] => {
  const cells = fullCells(bounds, pitch);
  if (isEmptyBox(cells)) return [];
  const down = (value: number, origin: number): number =>
    origin + Math.floor((value - origin) / pitch) * pitch;
  const up = (value: number, origin: number): number =>
    origin + Math.ceil((value - origin) / pitch) * pitch;
  return takeBoxes(
    [cells],
    outside.map(({ x0, y0, x1, y1 }) => ({
      x0: down(x0, cells.x0),
      y0: down(y0, cells.y0),
      x1: up(x1, cells.x0),
      y1: up(y1, cells.y0),
    })),
  ).rest;
};

const newLattices = (
  gridId: GridId,
  pitch: number,
  region: FillRegion,
  grids: readonly PlanGrid[],
): readonly Lattice[] => {
  const extents = newGridExtents(region, pitch);
  const isTaken = extents.some((extent) =>
    grids.some((grid) => boxesOverlap(grid.extent, extent)),
  );
  if (isTaken) return [];
  const added = extents.map((extent) => ({ gridId, extent }));
  return maximalBoxesIn(extents).map((limit) => ({
    originX: region.bounds.x0,
    originY: region.bounds.y0,
    limit,
    added,
  }));
};

const isAligned = (a: FillBox, b: FillBox, pitch: number): boolean =>
  (a.x0 - b.x0) % pitch === 0 && (a.y0 - b.y0) % pitch === 0;

/** Grids with aligned cells are one lattice, so a part can go across them. */
const alignedGroups = (
  extents: readonly FillBox[],
  pitch: number,
): readonly (readonly FillBox[])[] =>
  extents
    .filter(
      (extent, index) =>
        !extents
          .slice(0, index)
          .some((other) => isAligned(other, extent, pitch)),
    )
    .map((first) =>
      extents.filter((extent) => isAligned(first, extent, pitch)),
    );

/**
 * The cell positions for one grid in one region. Without an installation of the
 * grid, a new one can go at the corner of the region, if no other grid is there.
 */
export const latticesFor = (
  cells: Pick<VariantCells, "gridId" | "pitch">,
  region: FillRegion,
  grids: readonly PlanGrid[],
): readonly Lattice[] => {
  const installed = grids.filter(
    (grid) =>
      grid.gridId === cells.gridId && overlapsRegion(grid.extent, region),
  );
  if (installed.length === 0) {
    return newLattices(cells.gridId, cells.pitch, region, grids);
  }
  return alignedGroups(
    installed.map((grid) => grid.extent),
    cells.pitch,
  ).flatMap((extents) => {
    const usable = extents.flatMap((extent) =>
      region.boxes.flatMap(
        (box) => clipBox(fullCells(extent, cells.pitch), box) ?? [],
      ),
    );
    return maximalBoxesIn(usable).map((limit) => ({
      originX: extents[0].x0,
      originY: extents[0].y0,
      limit,
      added: [],
    }));
  });
};
