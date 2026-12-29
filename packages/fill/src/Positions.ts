import type { FillBox } from "./Boxes";
import type { Lattice, PlanGrid } from "./Lattice";
import type { PartVariant, VariantCells } from "./PartVariant";

/** One feasible minimum corner for a variant. */
export type Spot = {
  readonly variant: PartVariant;
  readonly x: number;
  readonly y: number;
  /** The grids that fill must install for this position, or none. */
  readonly added: readonly PlanGrid[];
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
  cells: VariantCells,
  empty: FillBox,
  { originX, originY, limit }: Lattice,
) => {
  const x = cellRange(
    originX,
    cells.pitch,
    Math.max(empty.x0, limit.x0),
    Math.min(empty.x1 - variant.width, limit.x1 - cells.spanX),
  );
  const y = cellRange(
    originY,
    cells.pitch,
    Math.max(empty.y0, limit.y0),
    Math.min(empty.y1 - variant.depth, limit.y1 - cells.spanY),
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
  const { cells } = variant;
  if (cells === null) {
    return [{ variant, x: empty.x0, y: empty.y0, added: [] }];
  }
  return lattices.flatMap((lattice) => {
    const range = cellRanges(variant, cells, empty, lattice);
    return range === null
      ? []
      : [{ variant, x: range.x[0], y: range.y[0], added: lattice.added }];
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

/** Spans that the footprints of equally spaced positions cover. */
const covered = (
  [first, last]: readonly [number, number],
  length: number,
  pitch: number,
): readonly (readonly [number, number])[] =>
  length >= pitch
    ? [[first, last + length]]
    : Array.from(
        { length: (last - first) / pitch + 1 },
        (_, index): readonly [number, number] => [
          first + index * pitch,
          first + index * pitch + length,
        ],
      );

/** The union of all feasible footprints of a variant in one empty rectangle. */
export const reachableBoxes = (
  variant: PartVariant,
  empty: FillBox,
  lattices: readonly Lattice[],
): readonly FillBox[] => {
  if (!fits(variant, empty)) return [];
  const { cells } = variant;
  if (cells === null) return [empty];
  return lattices.flatMap((lattice) => {
    const range = cellRanges(variant, cells, empty, lattice);
    if (range === null) return [];
    return covered(range.x, variant.width, cells.pitch).flatMap(([x0, x1]) =>
      covered(range.y, variant.depth, cells.pitch).map(([y0, y1]) => ({
        x0,
        x1,
        y0,
        y1,
      })),
    );
  });
};
