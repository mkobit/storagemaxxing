import { findGridById } from "@storagemaxxing/catalog/catalogLookup";
import { occupiedLength } from "@storagemaxxing/catalog/Clearance";
import type { Grid } from "@storagemaxxing/catalog/Grid";
import type { ContainerPart } from "@storagemaxxing/catalog/Part";
import type { GridId } from "@storagemaxxing/domain/Ids";

/** The grid need of one orientation. A span is the room that its cells need. */
export type VariantCells = {
  readonly gridId: GridId;
  readonly pitch: number;
  readonly spanX: number;
  readonly spanY: number;
};

/** One part in one orientation, with its nominal footprint. */
export type PartVariant = {
  readonly part: ContainerPart;
  readonly rotation: 0 | 90;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly cells: VariantCells | null;
};

const cellsOf = (
  part: ContainerPart,
  rotation: 0 | 90,
  footprint: { readonly width: number; readonly depth: number },
  grid: Grid,
): VariantCells => {
  const { cellsX, cellsY } = part.gridFootprint ?? { cellsX: 1, cellsY: 1 };
  const [across, along] = rotation === 90 ? [cellsY, cellsX] : [cellsX, cellsY];
  return {
    gridId: grid.id,
    pitch: grid.pitch,
    spanX: Math.max(footprint.width, across * grid.pitch),
    spanY: Math.max(footprint.depth, along * grid.pitch),
  };
};

const orient = (
  part: ContainerPart,
  rotation: 0 | 90,
  grid: Grid | null,
): PartVariant => {
  const across = occupiedLength(part.size.width, part.clearancePerSide);
  const along = occupiedLength(part.size.depth, part.clearancePerSide);
  const [width, depth] = rotation === 90 ? [along, across] : [across, along];
  return {
    part,
    rotation,
    width,
    depth,
    height: part.size.height,
    cells:
      grid === null ? null : cellsOf(part, rotation, { width, depth }, grid),
  };
};

/** Both orientations of a part. A part on an unknown grid has none. */
export const variantsOf = (
  part: ContainerPart,
  grids: readonly Grid[],
): readonly PartVariant[] => {
  const gridId = part.gridFootprint?.gridId;
  const grid = gridId === undefined ? null : findGridById(grids, gridId);
  if (grid === undefined) return [];
  const first = orient(part, 0, grid);
  const second = orient(part, 90, grid);
  return first.width === second.width && first.depth === second.depth
    ? [first]
    : [first, second];
};
