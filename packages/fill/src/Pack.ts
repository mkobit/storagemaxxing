import type { PartId, SystemId } from "@storagemaxxing/domain/Ids";
import {
  maximalEmptyBoxes,
  splitFree,
  totalBoxArea,
  type FillBox,
} from "./Boxes";
import {
  latticesFor,
  settleGrids,
  putGrid,
  type GridScene,
  type Lattice,
} from "./GridOptions";
import { partArea, partLongSide, type PartVariant } from "./PartVariant";
import type { GridNeed } from "./PlanGrid";
import { firstSpot, type Spot } from "./Positions";
import { overlapsRegion, type FillArea, type FillRegion } from "./Regions";
import { blockingCount, type Barrier } from "./SpaceModel";
import {
  hasStock,
  isLimited,
  takeFromStock,
  type Stock,
  type StockUse,
} from "./Stock";

/** Maximal empty rectangles, by the count of barriers that apply. */
type FreeBoxes = ReadonlyMap<number, readonly FillBox[]>;

/** The free space of one region while fill puts parts in it. */
export type PackState = {
  readonly region: FillRegion;
  /** The area that a new grid of this region covers. */
  readonly area: FillArea;
  /** For parts on cells. */
  readonly free: FreeBoxes;
  /** For loose parts, which cannot be on the cells of a grid. */
  readonly freeLoose: FreeBoxes;
  readonly scene: GridScene;
  readonly needs: ReadonlyMap<string, GridNeed>;
  /** By the key of the need. */
  readonly lattices: ReadonlyMap<string, readonly Lattice[]>;
  readonly spots: readonly Spot[];
  readonly stock: Stock;
};

const NO_LIMITS: Stock = { left: new Map(), held: new Map() };

const needKey = ({ gridId, basePartId }: GridNeed): string =>
  `${gridId} ${basePartId ?? ""}`;

const without = (free: FreeBoxes, cuts: readonly FillBox[]): FreeBoxes =>
  new Map(
    [...free].map(([count, boxes]) => [count, cuts.reduce(splitFree, boxes)]),
  );

const withLattices = (state: Omit<PackState, "lattices">): PackState => ({
  ...state,
  lattices: new Map(
    [...state.needs].map(([key, need]) => [
      key,
      latticesFor(
        { need, needs: [...state.needs.values()] },
        state.region,
        state.area,
        state.scene,
      ),
    ]),
  ),
});

const cellBoxes = ({ grids }: GridScene): readonly FillBox[] =>
  grids.flatMap((grid) => grid.boxes);

const barriersOf = (
  barriers: readonly Barrier[],
  variants: readonly PartVariant[],
): readonly (readonly [number, readonly FillBox[]])[] =>
  [
    ...new Set(variants.map(({ height }) => blockingCount(barriers, height))),
  ].map((count) => [
    count,
    barriers.slice(0, count).map((barrier) => barrier.box),
  ]);

/**
 * Start a region. If each allowed part needs a grid, its grid also covers the
 * regions around it that have the same systems, and it is complete at the
 * start. If not, the grid is only in this region, and only when a part uses it.
 */
export const createPackState = (
  region: FillRegion,
  support: FillArea,
  start: {
    /** The space that is not free. */
    readonly boxes: readonly FillBox[];
    readonly scene: GridScene;
    /** Without it, no part has a limit. */
    readonly stock?: Stock;
  },
  variants: readonly PartVariant[],
): PackState => {
  const needs = new Map(
    variants.flatMap(({ cells }) =>
      cells === null ? [] : [[needKey(cells), cells] as const],
    ),
  );
  const needsGrid = variants.every(({ cells }) => cells !== null);
  const area = needsGrid ? support : region;
  const scene = needsGrid
    ? settleGrids(start.scene, area, [...needs.values()])
    : start.scene;
  const near = start.boxes.filter((box) => overlapsRegion(box, region));
  const free = new Map(
    barriersOf(scene.barriers, variants).map(([count, blocked]) => [
      count,
      maximalEmptyBoxes(region.bounds, [
        ...region.outside,
        ...blocked,
        ...near,
      ]),
    ]),
  );
  const cells = cellBoxes(scene).filter((box) => overlapsRegion(box, region));
  return withLattices({
    region,
    area,
    free,
    freeLoose: without(free, cells),
    scene,
    needs,
    spots: [],
    stock: start.stock ?? NO_LIMITS,
  });
};

const spotFor = (state: PackState, variant: PartVariant): Spot | null => {
  const { cells, height } = variant;
  const free = cells === null ? state.freeLoose : state.free;
  return firstSpot(
    variant,
    free.get(blockingCount(state.scene.barriers, height)) ?? [],
    cells === null ? [] : (state.lattices.get(needKey(cells)) ?? []),
  );
};

/** True when one of these variants can go in the free space. */
export const hasSpot = (
  state: PackState,
  variants: readonly PartVariant[],
): boolean => variants.some((variant) => spotFor(state, variant) !== null);

/** Tallest first, then the earliest position, the rotation, and the part ID. */
const bySpotPreference = (a: Spot, b: Spot): number =>
  b.variant.height - a.variant.height ||
  a.y - b.y ||
  a.x - b.x ||
  a.variant.rotation - b.variant.rotation ||
  a.variant.part.id.localeCompare(b.variant.part.id);

/** A mount of a part is possible only when no earlier mount of it is. */
const onFirstMount = (spots: readonly Spot[]): readonly Spot[] =>
  spots.filter(
    ({ variant }) =>
      !spots.some(
        (other) =>
          other.variant.part === variant.part &&
          other.variant.mountRank < variant.mountRank,
      ),
  );

const bestSpot = (
  state: PackState,
  variants: readonly PartVariant[],
  use: StockUse,
): Spot | undefined =>
  onFirstMount(
    variants
      .filter(({ part }) => hasStock(state.stock, part.id, use))
      .flatMap((variant) => spotFor(state, variant) ?? []),
  ).toSorted(bySpotPreference)[0];

const boxOf = ({ x, y, variant }: Spot): FillBox => ({
  x0: x,
  y0: y,
  x1: x + variant.width,
  y1: y + variant.depth,
});

const place = (state: PackState, spot: Spot, use: StockUse): PackState => {
  const box = boxOf(spot);
  const { grid } = spot;
  const scene =
    grid === null
      ? { ...state.scene, loose: [...state.scene.loose, box] }
      : putGrid(state.scene, grid);
  const isNewGrid = grid !== null && scene !== state.scene;
  const next = {
    ...state,
    scene,
    free: without(state.free, [box]),
    freeLoose: without(state.freeLoose, [
      box,
      ...(isNewGrid ? grid.boxes : []),
    ]),
    spots: [...state.spots, spot],
    stock: takeFromStock(state.stock, spot.variant.part.id, use),
  };
  // Only a new grid or a loose part changes where a grid can go.
  return scene === state.scene ? next : withLattices(next);
};

/** A number of one part that a "keep at least" rule asks for. */
export type PartDemand = {
  readonly partId: PartId;
  readonly count: number;
};

/** A bound on the number of these parts that the region can hold. */
const roomFor = (state: PackState, variants: readonly PartVariant[]): number =>
  Math.floor(
    totalBoxArea(state.region.boxes) /
      Math.min(...variants.map(({ part }) => partArea(part))),
  ) + 1;

const placeDemand = (
  state: PackState,
  { partId, count }: PartDemand,
  variants: readonly PartVariant[],
): PackState => {
  const wanted = variants.filter((variant) => variant.part.id === partId);
  if (wanted.length === 0) return state;
  const most = Math.min(count, roomFor(state, wanted));
  return Array.from({ length: most }).reduce<PackState>((current) => {
    const spot = bestSpot(current, wanted, "rule");
    return spot === undefined ? current : place(current, spot, "rule");
  }, state);
};

const sizeKey = ({ part }: PartVariant): string =>
  `${partArea(part)} ${partLongSide(part)}`;

/**
 * Variants of parts with one size, with the largest size first. The size is of
 * the part itself, so that all mounts of a part are in one group.
 */
const groupBySize = (
  variants: readonly PartVariant[],
): readonly (readonly PartVariant[])[] => {
  const sorted = [...variants].sort(
    (a, b) =>
      partArea(b.part) - partArea(a.part) ||
      partLongSide(b.part) - partLongSide(a.part) ||
      a.part.id.localeCompare(b.part.id),
  );
  return [...new Set(sorted.map(sizeKey))].map((key) =>
    sorted.filter((variant) => sizeKey(variant) === key),
  );
};

type Round = {
  readonly state: PackState;
  readonly groups: readonly (readonly PartVariant[])[];
};

/**
 * One part of each size that still fits. A size that does not fit, or that the
 * inventory has no more of, drops out.
 */
const runRound = ({ state, groups }: Round): Round =>
  groups.reduce<Round>(
    (round, group) => {
      const spot = bestSpot(round.state, group, "space");
      return spot === undefined
        ? round
        : {
            state: place(round.state, spot, "space"),
            groups: [...round.groups, group],
          };
    },
    { state, groups: [] },
  );

/**
 * The mix rule: go from the largest size to the smallest, put one part of each
 * size, and repeat until no part fits.
 */
const placeMix = (
  state: PackState,
  variants: readonly PartVariant[],
): PackState => {
  if (variants.length === 0) return state;
  return Array.from({ length: roomFor(state, variants) }).reduce<Round>(
    (round) => (round.groups.length === 0 ? round : runRound(round)),
    { state, groups: groupBySize(variants) },
  ).state;
};

/**
 * Parts with a count go from the largest size to the smallest, each until the
 * inventory has no more or no space fits it. With a fixed number of parts, the
 * small ones can still go in the space that is left.
 */
const placeLimited = (
  state: PackState,
  variants: readonly PartVariant[],
): PackState => groupBySize(variants).reduce(placeMix, state);

/**
 * Put the required parts first. Then, for each system in the order given, use
 * the parts that have a count, and mix the others.
 */
export const packRegion = (
  state: PackState,
  variants: readonly PartVariant[],
  plan: {
    readonly demands: readonly PartDemand[];
    readonly systemIds: readonly SystemId[];
  },
): PackState => {
  const required = plan.demands.reduce(
    (current, demand) => placeDemand(current, demand, variants),
    state,
  );
  return plan.systemIds.reduce((current, systemId) => {
    const own = variants.filter((item) => item.part.systemId === systemId);
    const hasCount = ({ part }: PartVariant) => isLimited(state.stock, part.id);
    return placeMix(
      placeLimited(current, own.filter(hasCount)),
      own.filter((item) => !hasCount(item)),
    );
  }, required);
};
