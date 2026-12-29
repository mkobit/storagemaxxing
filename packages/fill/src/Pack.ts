import type { PartId, SystemId } from "@storagemaxxing/domain/Ids";
import {
  maximalEmptyBoxes,
  splitFree,
  totalBoxArea,
  type FillBox,
} from "./Boxes";
import { latticesFor, type PlanGrid } from "./Lattice";
import type { PartVariant } from "./PartVariant";
import { firstSpot, type Spot } from "./Positions";
import { overlapsRegion, type FillRegion } from "./Regions";
import { blockingCount, type Barrier } from "./SpaceModel";

/** The free space of one region while fill puts parts in it. */
export type PackState = {
  readonly region: FillRegion;
  readonly barriers: readonly Barrier[];
  /** Maximal empty rectangles, by the count of barriers that apply. */
  readonly free: ReadonlyMap<number, readonly FillBox[]>;
  readonly grids: readonly PlanGrid[];
  readonly spots: readonly Spot[];
};

export const createPackState = (
  region: FillRegion,
  barriers: readonly Barrier[],
  occupied: {
    readonly boxes: readonly FillBox[];
    readonly grids: readonly PlanGrid[];
  },
  variants: readonly PartVariant[],
): PackState => {
  const counts = new Set(
    variants.map((variant) => blockingCount(barriers, variant.height)),
  );
  const near = occupied.boxes.filter((box) => overlapsRegion(box, region));
  return {
    region,
    barriers,
    free: new Map(
      [...counts].map((count) => [
        count,
        maximalEmptyBoxes(region.bounds, [
          ...region.outside,
          ...barriers.slice(0, count).map((barrier) => barrier.box),
          ...near,
        ]),
      ]),
    ),
    grids: occupied.grids,
    spots: [],
  };
};

const spotFor = (state: PackState, variant: PartVariant): Spot | null =>
  firstSpot(
    variant,
    state.free.get(blockingCount(state.barriers, variant.height)) ?? [],
    variant.cells === null
      ? []
      : latticesFor(variant.cells, state.region, state.grids),
  );

/** Tallest first, then the earliest position, the rotation, and the part ID. */
const bySpotPreference = (a: Spot, b: Spot): number =>
  b.variant.height - a.variant.height ||
  a.y - b.y ||
  a.x - b.x ||
  a.variant.rotation - b.variant.rotation ||
  a.variant.part.id.localeCompare(b.variant.part.id);

const bestSpot = (
  state: PackState,
  variants: readonly PartVariant[],
): Spot | undefined =>
  [...variants.flatMap((variant) => spotFor(state, variant) ?? [])].sort(
    bySpotPreference,
  )[0];

const place = (state: PackState, spot: Spot): PackState => {
  const { x, y, variant, added } = spot;
  const box = { x0: x, y0: y, x1: x + variant.width, y1: y + variant.depth };
  return {
    ...state,
    free: new Map(
      [...state.free].map(([count, free]) => [count, splitFree(free, box)]),
    ),
    grids: [...state.grids, ...added],
    spots: [...state.spots, spot],
  };
};

/** A number of one part that a "keep at least" rule asks for. */
export type PartDemand = {
  readonly partId: PartId;
  readonly count: number;
};

const footprintArea = ({ width, depth }: PartVariant): number => width * depth;

/** A bound on the number of these parts that the region can hold. */
const roomFor = (state: PackState, variants: readonly PartVariant[]): number =>
  Math.floor(
    totalBoxArea(state.region.boxes) / Math.min(...variants.map(footprintArea)),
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
    const spot = bestSpot(current, wanted);
    return spot === undefined ? current : place(current, spot);
  }, state);
};

const longSide = ({ width, depth }: PartVariant): number =>
  Math.max(width, depth);

const sizeKey = ({ width, depth }: PartVariant): string =>
  `${Math.min(width, depth)}x${Math.max(width, depth)}`;

/** Variants of one size in either orientation, with the largest size first. */
const groupBySize = (
  variants: readonly PartVariant[],
): readonly (readonly PartVariant[])[] => {
  const sorted = [...variants].sort(
    (a, b) =>
      footprintArea(b) - footprintArea(a) ||
      longSide(b) - longSide(a) ||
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

/** One part of each size that still fits. A size that does not fit drops out. */
const runRound = ({ state, groups }: Round): Round =>
  groups.reduce<Round>(
    (round, group) => {
      const spot = bestSpot(round.state, group);
      return spot === undefined
        ? round
        : {
            state: place(round.state, spot),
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

/** Put the required parts first, then mix each system in the order given. */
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
  return plan.systemIds.reduce(
    (current, systemId) =>
      placeMix(
        current,
        variants.filter((variant) => variant.part.systemId === systemId),
      ),
    required,
  );
};
