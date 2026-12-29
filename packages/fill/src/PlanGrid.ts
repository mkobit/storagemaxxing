import {
  findBaseById,
  findGridById,
} from "@storagemaxxing/catalog/catalogLookup";
import { gridRects, withGridRects } from "@storagemaxxing/domain/gridFrame";
import type { GridId, PartId } from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import {
  boundsOf,
  boxesOverlap,
  isEmptyBox,
  takeBoxes,
  toFillBox,
  toFillRect,
  type FillBox,
} from "./Boxes";
import type { FillCatalog } from "./FillInput";
import type { ResolvedPart } from "./KeptParts";
import type { FillArea } from "./Regions";
import type { SpaceModel } from "./SpaceModel";

/** The grid that a part needs, and the base on it. */
export type GridNeed = {
  readonly gridId: GridId;
  readonly pitch: number;
  /** `null`: a grid without a base. */
  readonly basePartId: PartId | null;
  /** Of the base, or 0. */
  readonly thickness: number;
};

/** A layout grid while fill works. The cells are boxes on the space. */
export type PlanGrid = GridNeed & {
  /** Unique in the space. */
  readonly key: string;
  /** The corner of a cell. */
  readonly x: number;
  readonly y: number;
  readonly boxes: readonly FillBox[];
  /** The saved grid, or for a new grid the one that it replaces. */
  readonly saved: LayoutGrid | null;
  readonly isNew: boolean;
  /** New cells can only go in this box. `null`: no limit. */
  readonly within: FillBox | null;
  /** The areas that have all their cells. */
  readonly areas: readonly FillArea[];
};

type Pattern = Pick<PlanGrid, "x" | "y" | "pitch">;

/** The box of all cells that `box` touches. */
const roundOut = (box: FillBox, { x, y, pitch }: Pattern): FillBox => ({
  x0: x + Math.floor((box.x0 - x) / pitch) * pitch,
  y0: y + Math.floor((box.y0 - y) / pitch) * pitch,
  x1: x + Math.ceil((box.x1 - x) / pitch) * pitch,
  y1: y + Math.ceil((box.y1 - y) / pitch) * pitch,
});

/** The box of the cells that are fully in `box`. It can be empty. */
const roundIn = (box: FillBox, { x, y, pitch }: Pattern): FillBox => ({
  x0: x + Math.ceil((box.x0 - x) / pitch) * pitch,
  y0: y + Math.ceil((box.y0 - y) / pitch) * pitch,
  x1: x + Math.floor((box.x1 - x) / pitch) * pitch,
  y1: y + Math.floor((box.y1 - y) / pitch) * pitch,
});

/** `boxes` without each cell that a cut touches. */
const withoutCells = (
  boxes: readonly FillBox[],
  pattern: Pattern,
  cuts: readonly FillBox[],
): readonly FillBox[] =>
  takeBoxes(
    boxes,
    cuts.map((cut) => roundOut(cut, pattern)),
  ).rest;

/** The whole cells in an area that no cut touches. */
export const cellsIn = (
  area: FillArea,
  pattern: Pattern,
  cuts: readonly FillBox[],
): readonly FillBox[] => {
  const cells = roundIn(area.bounds, pattern);
  return isEmptyBox(cells)
    ? []
    : withoutCells([cells], pattern, [...area.outside, ...cuts]);
};

/** The places where a base cannot be, or without a base, where no part can. */
export const blockedBoxes = (
  barriers: SpaceModel["barriers"],
  thickness: number,
): readonly FillBox[] =>
  barriers
    .filter((barrier) => barrier.limit < Math.max(1, thickness))
    .map((barrier) => barrier.box);

export const isOnArea = (grid: PlanGrid, area: FillArea): boolean =>
  grid.boxes.some((box) => area.boxes.some((item) => boxesOverlap(box, item)));

export const gridNeedOf = (
  {
    gridId,
    base,
  }: {
    readonly gridId: GridId;
    readonly base?: { readonly partId: PartId };
  },
  catalog: Pick<FillCatalog, "grids" | "parts">,
): GridNeed | null => {
  const pitch = findGridById(catalog.grids, gridId)?.pitch;
  if (pitch === undefined) return null;
  const thickness =
    base === undefined
      ? 0
      : (findBaseById(catalog.parts, base.partId)?.thickness ?? 0);
  return { gridId, pitch, basePartId: base?.partId ?? null, thickness };
};

/**
 * The cells of a saved grid. A grid from fill is built again around its kept
 * parts. A grid of the user loses only the cells that are blocked now.
 */
const cellsOfSaved = (
  saved: LayoutGrid,
  need: GridNeed,
  model: SpaceModel,
  parts: readonly ResolvedPart[],
): readonly FillBox[] => {
  if (saved.origin === "auto") {
    return parts.reduce<readonly FillBox[]>(
      (boxes, { occupied }) => [...boxes, ...takeBoxes([occupied], boxes).rest],
      [],
    );
  }
  const boxes = gridRects(saved, need.pitch).map(toFillBox);
  const [{ x0: x, y0: y }] = boxes;
  const cells = withoutCells(boxes, { x, y, pitch: need.pitch }, [
    ...takeBoxes(boxes, model.boxes).rest,
    ...blockedBoxes(model.barriers, need.thickness),
  ]);
  return cells.length === 0 && parts.length > 0 ? boxes : cells;
};

/** `null` for a grid that the catalog does not have or that has no cell left. */
export const planGridOf = (
  saved: LayoutGrid,
  model: SpaceModel,
  kept: readonly ResolvedPart[],
  catalog: FillCatalog,
): PlanGrid | null => {
  const need = gridNeedOf(saved, catalog);
  if (need === null) return null;
  const parts = kept.filter(
    ({ placedPart: { mount } }) =>
      mount.kind !== "loose" && mount.layoutGridId === saved.id,
  );
  const all = gridRects(saved, need.pitch).map(toFillBox);
  const boxes = cellsOfSaved(saved, need, model, parts);
  if (boxes.length === 0) return null;
  return {
    ...need,
    key: saved.id,
    x: all[0].x0,
    y: all[0].y0,
    boxes,
    saved,
    isNew: false,
    within: saved.origin === "auto" ? null : boundsOf(all),
    areas: [],
  };
};

/** The saved form of a grid that is not new. It keeps its cell numbers. */
export const savedGridOf = ({ boxes, pitch }: PlanGrid, saved: LayoutGrid) => {
  const old = gridRects(saved, pitch).map(toFillBox);
  const isSame =
    takeBoxes(old, boxes).rest.length === 0 &&
    takeBoxes(boxes, old).rest.length === 0;
  return isSame ? saved : withGridRects(saved, pitch, boxes.map(toFillRect));
};
