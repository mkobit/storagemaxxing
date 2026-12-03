import {
  BOM,
  BOMItem,
  BOMItemPrice,
  BOMTotal,
  BinSpecIdSchema,
} from "./BaseTypes";
import type { PackingResult } from "./PackingResult";
import type { BinSpec } from "@storagemaxxing/catalog/bin";
import type { SpaceInstance } from "./SpaceInstance";

export type LookupBinFunction = (id: string) => BinSpec | undefined;

const isPackingResult = (
  result: PackingResult | Readonly<Record<string, number>>,
): result is PackingResult => {
  return (
    typeof result === "object" &&
    result !== null &&
    "metrics" in result &&
    "placedBins" in result
  );
};

const getCounts = (
  result: PackingResult | Readonly<Record<string, number>>,
): Readonly<Record<string, number>> => {
  if (isPackingResult(result)) {
    return result.metrics.placedCounts;
  }
  return result;
};

const hasNumberProperty = (
  obj: object,
  prop: string,
): obj is Readonly<Record<string, unknown>> & {
  readonly [K in typeof prop]: number;
} => {
  return (
    prop in obj &&
    typeof Object.getOwnPropertyDescriptor(obj, prop)?.value === "number"
  );
};

const getFinitePrice = (spec: unknown): number | undefined => {
  if (
    typeof spec === "object" &&
    spec !== null &&
    hasNumberProperty(spec, "price")
  ) {
    const value = Object.getOwnPropertyDescriptor(spec, "price")?.value;
    if (typeof value === "number" && Number.isFinite(value) && value >= 0) {
      return value;
    }
  }
  return undefined;
};

const hasBooleanProperty = (
  obj: object,
  prop: string,
): obj is Readonly<Record<string, unknown>> & {
  readonly [K in typeof prop]: boolean;
} => {
  return (
    prop in obj &&
    typeof Object.getOwnPropertyDescriptor(obj, prop)?.value === "boolean"
  );
};

const isPriceApproximate = (spec: unknown): boolean => {
  if (
    typeof spec === "object" &&
    spec !== null &&
    hasBooleanProperty(spec, "priceApproximate")
  ) {
    const value = Object.getOwnPropertyDescriptor(
      spec,
      "priceApproximate",
    )?.value;
    return typeof value === "boolean" ? value : false;
  }
  return false;
};

/**
 * Resolves a catalog entry's price semantics for a given quantity,
 * keeping known zero, estimated, and missing/unknown prices distinct.
 */
export const resolveSpecPrice = (
  spec: unknown,
  quantity: number,
): BOMItemPrice => {
  const unitPrice = getFinitePrice(spec);
  if (unitPrice === undefined) {
    return { kind: "unknown" };
  }
  const lineTotal = unitPrice * quantity;
  return isPriceApproximate(spec)
    ? { kind: "estimated", unitPrice, lineTotal }
    : { kind: "exact", unitPrice, lineTotal };
};

const computeBomTotal = (items: readonly BOMItem[]): BOMTotal => {
  const knownSubtotal = items.reduce((acc, item) => {
    if (item.price.kind === "unknown") {
      return acc;
    }
    return acc + item.price.lineTotal;
  }, 0);

  const unknownItemCount = items.filter(
    (item) => item.price.kind === "unknown",
  ).length;
  const hasEstimatedPrices = items.some(
    (item) => item.price.kind === "estimated",
  );

  if (unknownItemCount > 0) {
    return {
      kind: "incomplete",
      knownSubtotal,
      unknownItemCount,
      hasEstimatedPrices,
    };
  }

  if (hasEstimatedPrices) {
    return {
      kind: "estimated",
      amount: knownSubtotal,
    };
  }

  return {
    kind: "exact",
    amount: knownSubtotal,
  };
};

export const computeBom = (
  result: PackingResult | Readonly<Record<string, number>>,
  lookupBin: LookupBinFunction,
): BOM => {
  const metricsCounts = getCounts(result);

  const entries: readonly (readonly [string, number])[] = Object.entries(
    metricsCounts,
  ).filter(([, quantity]) => typeof quantity === "number" && quantity > 0);

  const items: readonly BOMItem[] = entries.map(([binId, quantity]) => ({
    binId: BinSpecIdSchema.parse(binId),
    quantity,
    price: resolveSpecPrice(lookupBin(binId), quantity),
  }));

  return {
    items,
    total: computeBomTotal(items),
  };
};

export const computeAggregateBom = (
  spaces: readonly SpaceInstance[],
  packingResultsBySpace: Readonly<
    Record<string, PackingResult | Readonly<Record<string, number>>>
  >,
  lookupBin: LookupBinFunction,
): BOM => {
  const aggregatedCounts = spaces.reduce<Readonly<Record<string, number>>>(
    (acc, space) => {
      const result = packingResultsBySpace[space.id];
      const spaceCounts = result
        ? getCounts(result)
        : space.placedBins?.reduce<Readonly<Record<string, number>>>(
            (counts, bin) => {
              const existing = counts[bin.binId] || 0;
              return { ...counts, [bin.binId]: existing + 1 };
            },
            {},
          ) || {};

      return Object.entries(spaceCounts).reduce<
        Readonly<Record<string, number>>
      >((innerAcc, [binId, quantity]) => {
        const existing = innerAcc[binId] || 0;
        return {
          ...innerAcc,
          [binId]: existing + quantity * space.count,
        };
      }, acc);
    },
    {},
  );

  return computeBom(aggregatedCounts, lookupBin);
};
