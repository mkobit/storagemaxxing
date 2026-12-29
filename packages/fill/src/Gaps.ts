import type { ContainerPart } from "@storagemaxxing/domain/Part";
import type { Gap, GapReason } from "@storagemaxxing/domain/Gap";
import type { Project } from "@storagemaxxing/domain/Project";
import { resolveHardChoice } from "@storagemaxxing/domain/Rules";
import { allowedContainers } from "./AllowedParts";
import {
  maximalEmptyBoxes,
  takeBoxes,
  toFillRect,
  type FillBox,
} from "./Boxes";
import type { FillCatalog, FillSettings } from "./FillInput";
import type { ResolvedPart } from "./KeptParts";
import { fullCells, latticesFor, type PlanGrid } from "./Lattice";
import { variantsOf, type PartVariant } from "./PartVariant";
import { reachableBoxes } from "./Positions";
import { overlapsRegion, type FillRegion } from "./Regions";
import { blockingCount, zoneContext, type SpaceModel } from "./SpaceModel";

type GapScene = {
  readonly project: Project;
  readonly model: SpaceModel;
  readonly input: {
    readonly catalog: FillCatalog;
    readonly settings: FillSettings;
  };
  readonly parts: readonly ResolvedPart[];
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
  barriers: SpaceModel["barriers"],
): boolean =>
  small.width <= large.width &&
  small.depth <= large.depth &&
  blockingCount(barriers, small.height) <=
    blockingCount(barriers, large.height) &&
  (small.cells === null || sameLattice(small, large));

const smallestVariants = (
  variants: readonly PartVariant[],
  barriers: SpaceModel["barriers"],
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
  { model, parts, grids }: GapScene,
  region: FillRegion,
  variants: readonly PartVariant[],
): readonly FillBox[] => {
  const occupied = parts
    .map((part) => part.nominal)
    .filter((box) => overlapsRegion(box, region));
  const smallest = smallestVariants(variants, model.barriers);
  const counts = new Set(
    smallest.map((v) => blockingCount(model.barriers, v.height)),
  );
  const empty = new Map(
    [...counts].map((count) => [
      count,
      maximalEmptyBoxes(region.bounds, [
        ...region.outside,
        ...model.barriers.slice(0, count).map((barrier) => barrier.box),
        ...occupied,
      ]),
    ]),
  );
  return smallest.flatMap((variant) => {
    const lattices =
      variant.cells === null ? [] : latticesFor(variant.cells, region, grids);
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
  region: FillRegion,
  variants: readonly PartVariant[],
): readonly FillBox[] => {
  const needs = variants.flatMap((variant) => variant.cells ?? []);
  const installed = needs.flatMap(({ gridId, pitch }) =>
    grids
      .filter(
        (grid) => grid.gridId === gridId && overlapsRegion(grid.extent, region),
      )
      .map((grid) => fullCells(grid.extent, pitch)),
  );
  if (installed.length > 0 || needs.length < variants.length) return installed;
  return needs.flatMap((cells) =>
    latticesFor(cells, region, grids).map((lattice) => lattice.limit),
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
const classifyRegion = (
  scene: GapScene,
  region: FillRegion,
  empty: readonly FillBox[],
): Sorted => {
  const { project, model, input } = scene;
  const parts = allowedContainers(project, model, region, input);
  const variants = parts.flatMap((part) =>
    variantsOf(part, input.catalog.grids),
  );
  const reserved = take(
    { gaps: [], rest: empty },
    "reserved",
    reservedCuts(scene, parts),
  );
  const clearance = take(
    reserved,
    "clearance",
    scene.parts.map((part) => part.nominal),
  );
  const choice = resolveHardChoice(
    project.rules,
    zoneContext(project, model.space, region.zoneIds),
  );
  // The user keeps this place free, so its size and its grid are not important.
  if (choice?.content.kind === "leaveOpen") {
    return take(clearance, "free", clearance.rest);
  }
  const free = take(clearance, "free", freeRegion(scene, region, variants));
  const cells = gridCells(scene, region, variants);
  if (cells.length === 0) return take(free, "too-small", free.rest);
  const onGrid = takeBoxes(free.rest, cells);
  const small = take(
    { ...free, rest: onGrid.taken },
    "too-small",
    onGrid.taken,
  );
  return take({ ...small, rest: onGrid.rest }, "off-grid", onGrid.rest);
};

/**
 * One reason for each empty region. The gaps and the clipped part bodies cover
 * the space exactly once.
 */
export const gapsOf = (scene: GapScene): readonly Gap[] => {
  const empty = takeBoxes(
    scene.model.boxes,
    scene.parts.map((part) => part.body),
  ).rest;
  return scene.model.regions
    .flatMap(
      (region) =>
        classifyRegion(scene, region, takeBoxes(empty, region.boxes).taken)
          .gaps,
    )
    .map(([reason, box]) => ({ reason, outline: toFillRect(box) }));
};
