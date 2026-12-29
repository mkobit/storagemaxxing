import { gridRects } from "@storagemaxxing/domain/gridFrame";
import type { PartId } from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import {
  boxesOverlap,
  clipBox,
  maximalBoxesIn,
  takeBoxes,
  toFillBox,
  totalBoxArea,
  type FillBox,
} from "./Boxes";
import type { FillCatalog } from "./FillInput";
import {
  blockedBoxes,
  cellsIn,
  gridNeedOf,
  isOnArea,
  type GridNeed,
  type PlanGrid,
} from "./PlanGrid";
import type { FillArea } from "./Regions";
import type { Barrier } from "./SpaceModel";

/** Cell positions in one rectangle of a region. */
export type Lattice = {
  /** The grid as it is when a part uses this position. It can be new. */
  readonly grid: PlanGrid;
  /** A maximal rectangle of the whole cells that are in the region. */
  readonly limit: FillBox;
};

/** What decides where a grid can go. */
export type GridScene = {
  readonly barriers: readonly Barrier[];
  readonly grids: readonly PlanGrid[];
  /** The loose parts. A grid does not grow below them. */
  readonly loose: readonly FillBox[];
  /** Grids that the refill replaces. A new grid keeps the ID and the base. */
  readonly old: readonly LayoutGrid[];
  readonly catalog: Pick<FillCatalog, "grids" | "parts">;
  /** True when the inventory has one more of this base. */
  readonly hasBase: (basePartId: PartId, grids: readonly PlanGrid[]) => boolean;
};

const isSameNeed = (a: GridNeed, b: GridNeed): boolean =>
  a.gridId === b.gridId && a.basePartId === b.basePartId;

/** A grid that has its final cells there, so no other grid can grow there. */
const isTaken = (
  area: FillArea,
  grids: readonly PlanGrid[],
  except: string,
): boolean =>
  grids.some(
    (grid) =>
      grid.key !== except &&
      (grid.within !== null || grid.areas.includes(area)) &&
      isOnArea(grid, area),
  );

const cutsFor = (
  { barriers, grids, loose }: GridScene,
  thickness: number,
  except: string,
): readonly FillBox[] => [
  ...blockedBoxes(barriers, thickness),
  ...loose,
  ...grids.flatMap((grid) => (grid.key === except ? [] : grid.boxes)),
];

/** The grid with all cells of an area, or the same grid if none is missing. */
const grow = (grid: PlanGrid, area: FillArea, scene: GridScene): PlanGrid => {
  if (grid.areas.includes(area) || isTaken(area, scene.grids, grid.key)) {
    return grid;
  }
  const cells = cellsIn(
    area,
    grid,
    cutsFor(scene, grid.thickness, grid.key),
  ).flatMap((box) =>
    grid.within === null ? box : (clipBox(box, grid.within) ?? []),
  );
  const rest = takeBoxes(grid.boxes, cells).rest;
  const isSame =
    totalBoxArea(cells) + totalBoxArea(rest) === totalBoxArea(grid.boxes);
  return {
    ...grid,
    boxes: isSame ? grid.boxes : [...cells, ...rest],
    areas: [...grid.areas, area],
  };
};

const withGrid = (
  grids: readonly PlanGrid[],
  grid: PlanGrid,
): readonly PlanGrid[] =>
  grids.some((item) => item.key === grid.key)
    ? grids.map((item) => (item.key === grid.key ? grid : item))
    : [...grids, grid];

/** The scene after a part uses this grid. */
export const putGrid = (scene: GridScene, grid: PlanGrid): GridScene =>
  scene.grids.includes(grid)
    ? scene
    : { ...scene, grids: withGrid(scene.grids, grid) };

const isOnBoxes = (
  saved: LayoutGrid,
  pitch: number,
  cells: readonly FillBox[],
): boolean =>
  gridRects(saved, pitch)
    .map(toFillBox)
    .some((box) => cells.some((cell) => boxesOverlap(box, cell)));

type OldGrid = { readonly saved: LayoutGrid; readonly need: GridNeed };

/** The replaced grid of this kind that was on the cells, or `null`. */
const oldGridAt = (
  { old, grids, catalog, hasBase }: GridScene,
  need: Pick<GridNeed, "gridId">,
  cells: readonly FillBox[],
): OldGrid | null => {
  const found = old.flatMap((saved) => {
    const own = gridNeedOf(saved, catalog);
    const isFree =
      own !== null &&
      own.gridId === need.gridId &&
      !grids.some((grid) => grid.saved === saved) &&
      (own.basePartId === null || hasBase(own.basePartId, grids));
    return isFree && isOnBoxes(saved, own.pitch, cells)
      ? [{ saved, need: own }]
      : [];
  });
  return found[0] ?? null;
};

/** `part`: a part needs the grid now. `old`: only a grid that was there. */
type NewGridMode = "part" | "old";

/**
 * What a new grid is. The user can remove the base of a grid from fill, or
 * select another one, so an old grid decides the base.
 */
const kindOfNew = (
  need: GridNeed,
  old: OldGrid | null,
  mode: NewGridMode,
  { grids, hasBase }: GridScene,
): GridNeed | null => {
  if (old !== null) {
    return mode === "old" || isSameNeed(old.need, need) ? old.need : null;
  }
  const { basePartId } = need;
  return mode === "part" && (basePartId === null || hasBase(basePartId, grids))
    ? need
    : null;
};

/** A new grid in all whole cells of an area, from the corner of its bounds. */
const newGrid = (
  need: GridNeed,
  area: FillArea,
  scene: GridScene,
  mode: NewGridMode,
): PlanGrid | null => {
  const key = `new-${scene.grids.length}`;
  if (isTaken(area, scene.grids, key)) return null;
  const { x0: x, y0: y } = area.bounds;
  const cellsFor = ({ pitch, thickness }: GridNeed) =>
    cellsIn(area, { x, y, pitch }, cutsFor(scene, thickness, key));
  const old = oldGridAt(scene, need, cellsFor(need));
  const own = kindOfNew(need, old, mode, scene);
  const boxes = own === null ? [] : cellsFor(own);
  if (own === null || boxes.length === 0) return null;
  return {
    ...own,
    key,
    x,
    y,
    boxes,
    saved: old?.saved ?? null,
    isNew: true,
    within: area.bounds,
    areas: [area],
  };
};

/**
 * The cell positions for one need in one region. Without a grid of this kind in
 * the area, a new one can go there, if no other grid is there.
 */
export const latticesFor = (
  need: GridNeed,
  region: FillArea,
  area: FillArea,
  scene: GridScene,
): readonly Lattice[] => {
  const own = scene.grids.filter(
    (grid) => isSameNeed(grid, need) && isOnArea(grid, area),
  );
  const added = own.length > 0 ? null : newGrid(need, area, scene, "part");
  const grids =
    added === null ? own.map((grid) => grow(grid, area, scene)) : [added];
  return grids.flatMap((grid) => {
    const inside = cellsIn(region, grid, []);
    const cells = grid.boxes.flatMap((box) =>
      inside.flatMap((item) => clipBox(box, item) ?? []),
    );
    return maximalBoxesIn(cells).map((limit) => ({ grid, limit }));
  });
};

/**
 * Give an area that has only parts on cells its complete grids: each kept part
 * and each grid of the user gets the cells around it, and a grid from the last
 * refill stays, also when no part fits now.
 */
export const settleGrids = (
  scene: GridScene,
  area: FillArea,
  needs: readonly GridNeed[],
): GridScene => {
  const gridIds = new Set(needs.map((need) => need.gridId));
  const grown = scene.grids
    .filter((grid) => gridIds.has(grid.gridId) && isOnArea(grid, area))
    .reduce(
      (current, grid) => putGrid(current, grow(grid, area, current)),
      scene,
    );
  return needs.reduce((current, need) => {
    const added = newGrid(need, area, current, "old");
    return added === null ? current : putGrid(current, added);
  }, grown);
};
