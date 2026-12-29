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
import { latticesFor, settleGrids, type GridScene } from "./GridOptions";
import { variantsOf, type PartVariant } from "./PartVariant";
import { reachableBoxes } from "./Positions";
import { overlapsRegion, type FillArea, type FillRegion } from "./Regions";
import { blockingCount, zoneContext, type SpaceModel } from "./SpaceModel";

type GapScene = {
  readonly project: Project;
  readonly model: SpaceModel;
  readonly input: {
    readonly catalog: FillCatalog;
    readonly settings: FillSettings;
  };
  readonly parts: readonly ResolvedPart[];
  readonly scene: GridScene;
};

/** Loose parts and parts on cells have different free space. */
const isSameMount = (a: PartVariant, b: PartVariant): boolean =>
  a.cells?.gridId === b.cells?.gridId &&
  a.cells?.basePartId === b.cells?.basePartId;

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
  isSameMount(small, large);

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

/** The grids of one region, as they are when one more part goes there. */
type RegionGrids = {
  readonly scene: GridScene;
  /** The area that a new grid covers. */
  readonly area: FillArea;
};

const regionGrids = (
  { model, scene }: GapScene,
  region: FillRegion,
  variants: readonly PartVariant[],
): RegionGrids => {
  const needs = variants.flatMap((variant) => variant.cells ?? []);
  if (needs.length < variants.length) return { scene, area: region };
  const area = model.support.get(region) ?? region;
  return { scene: settleGrids(scene, area, needs), area };
};

/** Where an allowed part can still go. */
const freeRegion = (
  { model, parts }: GapScene,
  region: FillRegion,
  variants: readonly PartVariant[],
  { scene, area }: RegionGrids,
): readonly FillBox[] => {
  const occupied = parts
    .map((part) => part.occupied)
    .filter((box) => overlapsRegion(box, region));
  const cells = scene.grids.flatMap((grid) => grid.boxes);
  return smallestVariants(variants, model.barriers).flatMap((variant) => {
    const count = blockingCount(model.barriers, variant.height);
    const empty = maximalEmptyBoxes(region.bounds, [
      ...region.outside,
      ...model.barriers.slice(0, count).map((barrier) => barrier.box),
      ...occupied,
      ...(variant.cells === null ? cells : []),
    ]);
    const lattices =
      variant.cells === null
        ? []
        : latticesFor(variant.cells, region, area, scene);
    return empty.flatMap((box) => reachableBoxes(variant, box, lattices));
  });
};

/**
 * The whole cells that decide what is off grid: the grids of the allowed parts.
 * Without one, and when each allowed part needs a grid, the grid that fill
 * would install.
 */
const gridCells = (
  region: FillRegion,
  variants: readonly PartVariant[],
  { scene, area }: RegionGrids,
): readonly FillBox[] => {
  const needs = variants.flatMap((variant) => variant.cells ?? []);
  const lattices = needs.flatMap((need) =>
    latticesFor(need, region, area, scene),
  );
  const installed = lattices.filter(({ grid }) =>
    scene.grids.some((item) => item.key === grid.key),
  );
  if (installed.length > 0) return installed.map(({ limit }) => limit);
  return needs.length < variants.length
    ? []
    : lattices.map(({ limit }) => limit);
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
  const variants = parts.flatMap((part) => variantsOf(part, input.catalog));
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
  const grids = regionGrids(scene, region, variants);
  const open = take(
    clearance,
    "free",
    freeRegion(scene, region, variants, grids),
  );
  // The part of its cells that a body does not use.
  const free = take(
    open,
    "off-grid",
    scene.parts.map((part) => part.occupied),
  );
  const cells = gridCells(region, variants, grids);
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
