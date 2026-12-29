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
  /** Grids that the refill replaces. A new grid keeps the ID and the choice. */
  readonly old: readonly LayoutGrid[];
  readonly catalog: Pick<FillCatalog, "grids" | "parts">;
  /** True when the inventory has one more of this base for these cells. */
  readonly hasBase: (
    basePartId: PartId,
    grids: readonly PlanGrid[],
    cells: readonly FillBox[],
  ) => boolean;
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

/** The replaced grid of this kind that was on the cells, or `undefined`. */
const oldGridAt = (
  { old, grids }: GridScene,
  { gridId, pitch }: GridNeed,
  cells: readonly FillBox[],
): LayoutGrid | undefined =>
  old.find(
    (saved) =>
      saved.gridId === gridId &&
      !grids.some((grid) => grid.saved === saved) &&
      isOnBoxes(saved, pitch, cells),
  );

/** `part`: a part needs the grid now. `chosen`: only what the user decided. */
type NewGridMode = "part" | "chosen";

type NewGridRequest = {
  readonly need: GridNeed;
  /** All that the allowed parts can use. */
  readonly needs: readonly GridNeed[];
  readonly mode: NewGridMode;
};

/**
 * What a new grid is. The choice of the user decides, and a grid only aligns
 * while the base of the choice is not possible. Without a choice, it is what
 * the part needs.
 */
const kindOfNew = (
  { need, needs, mode }: NewGridRequest,
  choice: LayoutGrid["baseChoice"],
  isPossible: (need: GridNeed) => boolean,
): GridNeed | null => {
  if (choice === undefined) {
    return mode === "part" && isPossible(need) ? need : null;
  }
  const chosen = needs.find(
    (item) =>
      choice !== "none" &&
      item.gridId === need.gridId &&
      item.basePartId === choice.partId &&
      isPossible(item),
  );
  const kind = chosen ?? { ...need, basePartId: null, thickness: 0 };
  return mode === "chosen" || isSameNeed(kind, need) ? kind : null;
};

/** A new grid in all whole cells of an area, from the corner of its bounds. */
const newGrid = (
  request: NewGridRequest,
  area: FillArea,
  scene: GridScene,
): PlanGrid | null => {
  const key = `new-${scene.grids.length}`;
  if (isTaken(area, scene.grids, key)) return null;
  const { x0: x, y0: y } = area.bounds;
  const cellsFor = ({ pitch, thickness }: GridNeed) =>
    cellsIn(area, { x, y, pitch }, cutsFor(scene, thickness, key));
  const isPossible = (need: GridNeed): boolean => {
    const cells = cellsFor(need);
    return (
      cells.length > 0 &&
      (need.basePartId === null ||
        scene.hasBase(need.basePartId, scene.grids, cells))
    );
  };
  // The cells that a grid can have here, also where a base cannot be.
  const all = cellsFor({ ...request.need, thickness: 0 });
  const old = oldGridAt(scene, request.need, all);
  const own = kindOfNew(request, old?.baseChoice, isPossible);
  const boxes = own === null ? [] : cellsFor(own);
  if (own === null || boxes.length === 0) return null;
  return {
    ...own,
    key,
    x,
    y,
    boxes,
    saved: old ?? null,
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
  { need, needs }: Omit<NewGridRequest, "mode">,
  region: FillArea,
  area: FillArea,
  scene: GridScene,
): readonly Lattice[] => {
  const own = scene.grids.filter(
    (grid) => isSameNeed(grid, need) && isOnArea(grid, area),
  );
  const added =
    own.length > 0 ? null : newGrid({ need, needs, mode: "part" }, area, scene);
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
 * and each grid of the user gets the cells around it. A grid from the last refill
 * for which the user selected something stays, also when no part fits now.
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
    const added = newGrid({ need, needs, mode: "chosen" }, area, current);
    return added === null ? current : putGrid(current, added);
  }, grown);
};
