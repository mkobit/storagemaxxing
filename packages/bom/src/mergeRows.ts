import type { BomRow } from "./BomRow";

const KIND_ORDER: readonly BomRow["kind"][] = [
  "part",
  "custom",
  "gridTile",
  "hardware",
  "unresolved",
];

/** By code unit, so that the order does not depend on the locale. */
const compareText = (a: string, b: string): number =>
  a < b ? -1 : Number(a > b);

const compareRows = (a: BomRow, b: BomRow): number =>
  KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
  compareText(a.name, b.name) ||
  compareText(a.key, b.key);

/** One row for each key with the total count, in a stable order. */
export const mergeRows = (rows: readonly BomRow[]): readonly BomRow[] =>
  [...Map.groupBy(rows, (row) => row.key).values()]
    .flatMap(([first, ...rest]) =>
      first === undefined
        ? []
        : [
            {
              ...first,
              count: rest.reduce((sum, row) => sum + row.count, first.count),
            },
          ],
    )
    .filter((row) => row.count > 0)
    .toSorted(compareRows);
