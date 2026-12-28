import type { CatalogPrice } from "@storagemaxxing/catalog/CatalogPrice";
import type { Bom } from "./Bom";
import type { BomScope } from "./BomScope";

export type BomCurrencyTotal = {
  readonly currency: CatalogPrice["currency"];
  readonly knownCents: number;
  readonly estimatedCents: number;
};

export type BomCostSummary = {
  readonly scope: BomScope;
  /** One entry for each currency. Amounts of two currencies are not added. */
  readonly totals: readonly BomCurrencyTotal[];
  readonly unknownRowCount: number;
  readonly unknownItemCount: number;
};

export const summarizeBomCost = ({ scope, rows }: Bom): BomCostSummary => {
  const priced = rows.flatMap(({ price, count }) =>
    price.status === "unknown"
      ? []
      : [{ ...price, cents: price.unitCents * count }],
  );
  const unknown = rows.filter((row) => row.price.status === "unknown");
  const sum = (items: typeof priced, status: CatalogPrice["status"]): number =>
    items
      .filter((item) => item.status === status)
      .reduce((total, item) => total + item.cents, 0);
  return {
    scope,
    totals: [...Map.groupBy(priced, (item) => item.currency)].map(
      ([currency, items]) => ({
        currency,
        knownCents: sum(items, "known"),
        estimatedCents: sum(items, "estimated"),
      }),
    ),
    unknownRowCount: unknown.length,
    unknownItemCount: unknown.reduce((total, row) => total + row.count, 0),
  };
};
