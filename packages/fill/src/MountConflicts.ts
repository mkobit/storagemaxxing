import { findGridById } from "@storagemaxxing/catalog/catalogLookup";
import { findContainer, mountKindOn } from "@storagemaxxing/catalog/mounting";
import { gridRects } from "@storagemaxxing/domain/gridFrame";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import { clipBox, coverBox, toFillBox, type FillBox } from "./Boxes";
import type { FillCatalog } from "./FillInput";
import type { ResolvedPart } from "./KeptParts";

const boxesOf = (
  grid: LayoutGrid,
  { grids }: FillCatalog,
): readonly FillBox[] => {
  const pitch = findGridById(grids, grid.gridId)?.pitch;
  return pitch === undefined ? [] : gridRects(grid, pitch).map(toFillBox);
};

const gridOf = (
  { placedPart: { mount } }: ResolvedPart,
  grids: readonly LayoutGrid[],
): LayoutGrid | undefined =>
  mount.kind === "loose"
    ? undefined
    : grids.find((grid) => grid.id === mount.layoutGridId);

/** False for a part that needs a base when its base is gone, for example. */
export const isMountPermitted = (
  part: ResolvedPart,
  grids: readonly LayoutGrid[],
  { parts }: FillCatalog,
): boolean => {
  const { placedPart } = part;
  const found = findContainer(placedPart, parts);
  if (!found.ok) return true;
  const { container } = found;
  const grid = gridOf(part, grids);
  if (grid !== undefined) {
    return mountKindOn(container, grid) === placedPart.mount.kind;
  }
  return (
    container.mounts?.some((mount) => mount.kind === placedPart.mount.kind) ??
    true
  );
};

/** True when each cell of the part is a cell of its grid. */
export const isInGrid = (
  part: ResolvedPart,
  grids: readonly LayoutGrid[],
  catalog: FillCatalog,
): boolean => {
  const grid = gridOf(part, grids);
  return grid === undefined || coverBox(boxesOf(grid, catalog), part.occupied);
};

/** The bases at the place of a loose part, which must be on the space itself. */
export const basesBelow = (
  part: ResolvedPart,
  grids: readonly LayoutGrid[],
  catalog: FillCatalog,
) =>
  part.placedPart.mount.kind !== "loose"
    ? []
    : grids.flatMap((grid) => {
        const { base } = grid;
        if (base === undefined) return [];
        const [region] = boxesOf(grid, catalog).flatMap(
          (box) => clipBox(box, part.occupied) ?? [],
        );
        return region === undefined ? [] : [{ base, region }];
      });
