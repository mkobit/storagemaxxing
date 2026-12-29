import type { PartId } from "@storagemaxxing/domain/Ids";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { Project } from "@storagemaxxing/domain/Project";
import type { System } from "@storagemaxxing/domain/System";

/**
 * What fill can still take from the inventory. A part that is not in `left` has
 * no limit.
 */
export type Stock = {
  readonly left: ReadonlyMap<PartId, number>;
  /**
   * The part of `left` that "keep at least" rules need, here or in a later
   * space. Only these rules can use it.
   */
  readonly held: ReadonlyMap<PartId, number>;
};

/** `rule`: a "keep at least" rule asks for it. `space`: it fills free space. */
export type StockUse = "rule" | "space";

/** The inventory without the parts that are placed in `project`. */
export const stockOf = (
  project: Project,
  systems: readonly System[],
  held: Stock["held"] = new Map(),
): Stock => ({
  left: new Map(
    listPartCounts(project, systems).map(({ partId, left }) => [partId, left]),
  ),
  held,
});

export const isLimited = ({ left }: Stock, partId: PartId): boolean =>
  left.has(partId);

export const hasStock = (
  { left, held }: Stock,
  partId: PartId,
  use: StockUse,
): boolean => {
  const count = left.get(partId);
  if (count === undefined) return true;
  return count > (use === "space" ? (held.get(partId) ?? 0) : 0);
};

const oneLess = (
  counts: ReadonlyMap<PartId, number>,
  partId: PartId,
): ReadonlyMap<PartId, number> => {
  const count = counts.get(partId);
  return count === undefined
    ? counts
    : new Map([...counts, [partId, Math.max(0, count - 1)]]);
};

export const takeFromStock = (
  { left, held }: Stock,
  partId: PartId,
  use: StockUse,
): Stock => ({
  left: oneLess(left, partId),
  held: use === "rule" ? oneLess(held, partId) : held,
});
