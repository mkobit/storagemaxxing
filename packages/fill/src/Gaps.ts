import type { ContainerPart } from "@storagemaxxing/catalog/Part";
import type { Gap, GapReason } from "@storagemaxxing/domain/Gap";
import type { Project } from "@storagemaxxing/domain/Project";
import { allowedContainers } from "./AllowedParts";
import {
  boxesOverlap,
  maximalEmptyBoxes,
  takeBoxes,
  toFillRect,
  type FillBox,
} from "./Boxes";
import type { FillCatalog, FillSettings } from "./FillInput";
import type { ResolvedBox } from "./KeptBoxes";
import { fullCells, latticesFor, type PlanGrid } from "./Lattice";
import { variantsOf, type PartVariant } from "./PartVariant";
import { reachableBoxes } from "./Positions";
import {
  blockingCount,
  type FillArea,
  type SurfaceModel,
} from "./SurfaceModel";

type GapScene = {
  readonly project: Project;
  readonly model: SurfaceModel;
  readonly input: {
    readonly catalog: FillCatalog;
    readonly settings: FillSettings;
  };
  readonly boxes: readonly ResolvedBox[];
  readonly grids: readonly PlanGrid[];
};

const isWholeCells = ({ width, depth, cells }: PartVariant): boolean =>
  cells !== null &&
  width === cells.spanX &&
  depth === cells.spanY &&
  width % cells.pitch === 0 &&
  depth % cells.pitch === 0;

const sameLattice = (small: PartVariant, large: PartVariant): boolean =>
  small.cells?.gridId === large.cells?.gridId &&
  isWholeCells(small) &&
  isWholeCells(large);

/**
 * True when each position of `large` is made of positions of `small`, so that
 * `large` cannot add to the free region.
 */
const covers = (
  small: PartVariant,
  large: PartVariant,
  barriers: SurfaceModel["barriers"],
): boolean =>
  small.width <= large.width &&
  small.depth <= large.depth &&
  blockingCount(barriers, small.height) <=
    blockingCount(barriers, large.height) &&
  (small.cells === null || sameLattice(small, large));

const smallestVariants = (
  variants: readonly PartVariant[],
  barriers: SurfaceModel["barriers"],
): readonly PartVariant[] =>
  [...variants]
    .sort((a, b) => a.width * a.depth - b.width * b.depth)
    .reduce<readonly PartVariant[]>(
      (kept, variant) =>
        kept.some((other) => covers(other, variant, barriers))
          ? kept
          : [...kept, variant],
      [],
    );

/** Where an allowed part can still go. */
const freeRegion = (
  { model, boxes, grids }: GapScene,
  area: FillArea,
  variants: readonly PartVariant[],
): readonly FillBox[] => {
  const occupied = boxes
    .map((box) => box.nominal)
    .filter((box) => boxesOverlap(box, area.box));
  const smallest = smallestVariants(variants, model.barriers);
  const counts = new Set(
    smallest.map((v) => blockingCount(model.barriers, v.height)),
  );
  const empty = new Map(
    [...counts].map((count) => [
      count,
      maximalEmptyBoxes(area.box, [
        ...model.barriers.slice(0, count).map((barrier) => barrier.box),
        ...occupied,
      ]),
    ]),
  );
  return smallest.flatMap((variant) => {
    const lattices =
      variant.cells === null ? [] : latticesFor(variant.cells, area.box, grids);
    return (
      empty.get(blockingCount(model.barriers, variant.height)) ?? []
    ).flatMap((box) => reachableBoxes(variant, box, lattices));
  });
};

/**
 * The full cells that decide what is off grid: the installed grids of the
 * allowed parts. Without one, and when each allowed part needs a grid, the
 * grid that fill would install.
 */
const gridCells = (
  { grids }: GapScene,
  area: FillArea,
  variants: readonly PartVariant[],
): readonly FillBox[] => {
  const needs = variants.flatMap((variant) => variant.cells ?? []);
  const installed = needs.flatMap(({ gridId, pitch }) =>
    grids
      .filter(
        (grid) => grid.gridId === gridId && boxesOverlap(grid.extent, area.box),
      )
      .map((grid) => fullCells(grid.extent, pitch)),
  );
  if (installed.length > 0 || needs.length < variants.length) return installed;
  return needs.flatMap((cells) =>
    latticesFor(cells, area.box, grids).map((lattice) => lattice.limit),
  );
};

type Sorted = {
  readonly gaps: readonly (readonly [GapReason, FillBox])[];
  readonly rest: readonly FillBox[];
};

const take = (
  sorted: Sorted,
  reason: GapReason,
  cuts: readonly FillBox[],
): Sorted => {
  const { taken, rest } = takeBoxes(sorted.rest, cuts);
  return {
    gaps: [...sorted.gaps, ...taken.map((box) => [reason, box] as const)],
    rest,
  };
};

const reservedCuts = (
  { model }: GapScene,
  parts: readonly ContainerPart[],
): readonly FillBox[] => {
  const lowest =
    parts.length === 0 ? 1 : Math.min(...parts.map((p) => p.size.height));
  return model.barriers
    .filter((barrier) => barrier.limit < lowest)
    .map((barrier) => barrier.box);
};

/** Precedence: reserved, clearance, free, off grid, too small. */
const classifyArea = (
  scene: GapScene,
  area: FillArea,
  region: readonly FillBox[],
): Sorted => {
  const parts = allowedContainers(
    scene.project,
    scene.model,
    area.id,
    scene.input,
  );
  const variants = parts.flatMap((part) =>
    variantsOf(part, scene.input.catalog.grids),
  );
  const reserved = take(
    { gaps: [], rest: region },
    "reserved",
    reservedCuts(scene, parts),
  );
  const clearance = take(
    reserved,
    "clearance",
    scene.boxes.map((box) => box.nominal),
  );
  const free = take(clearance, "free", freeRegion(scene, area, variants));
  const cells = gridCells(scene, area, variants);
  if (cells.length === 0) return take(free, "too-small", free.rest);
  const onGrid = takeBoxes(free.rest, cells);
  const small = take(
    { ...free, rest: onGrid.taken },
    "too-small",
    onGrid.taken,
  );
  return take({ ...small, rest: onGrid.rest }, "off-grid", onGrid.rest);
};

/** Space that no area covers. It exists only in an inconsistent project. */
const classifyOutside = (
  scene: GapScene,
  region: readonly FillBox[],
): Sorted => {
  const reserved = take(
    { gaps: [], rest: region },
    "reserved",
    reservedCuts(scene, []),
  );
  const clearance = take(
    reserved,
    "clearance",
    scene.boxes.map((box) => box.nominal),
  );
  return take(clearance, "too-small", clearance.rest);
};

/**
 * One reason for each empty region. The gaps and the clipped box bodies cover
 * the surface exactly once.
 */
export const gapsOf = (scene: GapScene): readonly Gap[] => {
  const empty = takeBoxes(
    [scene.model.bounds],
    scene.boxes.map((box) => box.body),
  ).rest;
  const inAreas = scene.model.areas.reduce<Sorted>(
    (sorted, area) => {
      const { taken, rest } = takeBoxes(sorted.rest, [area.box]);
      return {
        gaps: [...sorted.gaps, ...classifyArea(scene, area, taken).gaps],
        rest,
      };
    },
    { gaps: [], rest: empty },
  );
  return [...inAreas.gaps, ...classifyOutside(scene, inAreas.rest).gaps].map(
    ([reason, box]) => ({ reason, outline: toFillRect(box) }),
  );
};
