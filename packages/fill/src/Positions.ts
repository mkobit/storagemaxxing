import type { FillBox } from "./Boxes";
import type { Lattice } from "./GridOptions";
import type { PartVariant } from "./PartVariant";
import type { PlanGrid } from "./PlanGrid";

/** One feasible minimum corner for a variant. */
export type Spot = {
  readonly variant: PartVariant;
  readonly x: number;
  readonly y: number;
  /** The grid that the part is on. It can be new. `null`: loose. */
  readonly grid: PlanGrid | null;
};

/** The first and last cell position on one axis, or `null` when none fits. */
const cellRange = (
  origin: number,
  pitch: number,
  from: number,
  to: number,
): readonly [number, number] | null => {
  const first = origin + Math.ceil((from - origin) / pitch) * pitch;
  const last = origin + Math.floor((to - origin) / pitch) * pitch;
  return first <= last ? [first, last] : null;
};

const cellRanges = (
  variant: PartVariant,
  empty: FillBox,
  { grid, limit }: Lattice,
) => {
  const x = cellRange(
    grid.x,
    grid.pitch,
    Math.max(empty.x0, limit.x0),
    Math.min(empty.x1, limit.x1) - variant.width,
  );
  const y = cellRange(
    grid.y,
    grid.pitch,
    Math.max(empty.y0, limit.y0),
    Math.min(empty.y1, limit.y1) - variant.depth,
  );
  return x === null || y === null ? null : { x, y };
};

const fits = (variant: PartVariant, box: FillBox): boolean =>
  box.x1 - box.x0 >= variant.width && box.y1 - box.y0 >= variant.depth;

const spotsIn = (
  variant: PartVariant,
  empty: FillBox,
  lattices: readonly Lattice[],
): readonly Spot[] => {
  if (!fits(variant, empty)) return [];
  if (variant.cells === null) {
    return [{ variant, x: empty.x0, y: empty.y0, grid: null }];
  }
  return lattices.flatMap((lattice) => {
    const range = cellRanges(variant, empty, lattice);
    return range === null
      ? []
      : [{ variant, x: range.x[0], y: range.y[0], grid: lattice.grid }];
  });
};

const earlier = (a: Spot | null, b: Spot): Spot =>
  a === null || b.y < a.y || (b.y === a.y && b.x < a.x) ? b : a;

/** The position nearest to the front, then nearest to the left. */
export const firstSpot = (
  variant: PartVariant,
  free: readonly FillBox[],
  lattices: readonly Lattice[],
): Spot | null =>
  free
    .flatMap((empty) => spotsIn(variant, empty, lattices))
    .reduce<Spot | null>(earlier, null);

/** The union of all feasible footprints of a variant in one empty rectangle. */
export const reachableBoxes = (
  variant: PartVariant,
  empty: FillBox,
  lattices: readonly Lattice[],
): readonly FillBox[] => {
  if (!fits(variant, empty)) return [];
  if (variant.cells === null) return [empty];
  // A part has one cell or more, so the positions leave nothing between them.
  return lattices.flatMap((lattice) => {
    const range = cellRanges(variant, empty, lattice);
    return range === null
      ? []
      : [
          {
            x0: range.x[0],
            x1: range.x[1] + variant.width,
            y0: range.y[0],
            y1: range.y[1] + variant.depth,
          },
        ];
  });
};
