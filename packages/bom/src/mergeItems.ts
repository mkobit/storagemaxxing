import type { BomItem } from "./BomItem";

const KIND_ORDER: readonly BomItem["kind"][] = [
  "pack",
  "part",
  "custom",
  "gridTile",
  "hardware",
  "unresolved",
];

/** By code unit, so that the order does not depend on the locale. */
const compareText = (a: string, b: string): number =>
  a < b ? -1 : Number(a > b);

const compareItems = (a: BomItem, b: BomItem): number =>
  KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
  compareText(a.name, b.name) ||
  compareText(a.key, b.key);

/** One item for each key with the total count, in a stable order. */
export const mergeItems = (items: readonly BomItem[]): readonly BomItem[] =>
  [...Map.groupBy(items, (item) => item.key).values()]
    .flatMap(([first, ...rest]) =>
      first === undefined
        ? []
        : [
            {
              ...first,
              count: rest.reduce((sum, item) => sum + item.count, first.count),
            },
          ],
    )
    .filter((item) => item.count > 0)
    .toSorted(compareItems);
