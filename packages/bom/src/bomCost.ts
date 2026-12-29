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
  readonly unknownItemCount: number;
  readonly unknownPieceCount: number;
};

export const summarizeBomCost = ({ scope, items }: Bom): BomCostSummary => {
  const priced = items.flatMap(({ price, count }) =>
    price.status === "unknown"
      ? []
      : [{ ...price, cents: price.unitCents * count }],
  );
  const unknown = items.filter((item) => item.price.status === "unknown");
  const sum = (prices: typeof priced, status: CatalogPrice["status"]): number =>
    prices
      .filter((price) => price.status === status)
      .reduce((total, price) => total + price.cents, 0);
  return {
    scope,
    totals: [...Map.groupBy(priced, (price) => price.currency)].map(
      ([currency, prices]) => ({
        currency,
        knownCents: sum(prices, "known"),
        estimatedCents: sum(prices, "estimated"),
      }),
    ),
    unknownItemCount: unknown.length,
    unknownPieceCount: unknown.reduce((total, item) => total + item.count, 0),
  };
};
