import type { BOMTotal } from "@storagemaxxing/assembly/BaseTypes";
import { PackingResult } from "@storagemaxxing/assembly/PackingResult";
import { binId, type BinSpec } from "@storagemaxxing/catalog/bin";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";

export type StrategyCardMetrics = {
  readonly utilizationPct: number;
  readonly binCount: number;
  readonly accessoryCount: number;
  readonly skuCount: number;
};

export const ZERO_CARD_METRICS: StrategyCardMetrics = {
  utilizationPct: 0,
  binCount: 0,
  accessoryCount: 0,
  skuCount: 0,
};

export const toCardMetrics = (
  result: PackingResult,
  catalog: ReadonlyArray<BinSpec> = ALL_BINS,
): StrategyCardMetrics => {
  const entries = Object.entries(result.metrics.placedCounts);
  const counts = entries.reduce(
    (acc, [id, count]) => {
      if (count <= 0) {
        return acc;
      }
      const spec = findBinById(catalog, binId(id));
      return spec?.kind === "accessory"
        ? { ...acc, accessoryCount: acc.accessoryCount + count }
        : { ...acc, binCount: acc.binCount + count };
    },
    { binCount: 0, accessoryCount: 0 },
  );

  return {
    utilizationPct: result.metrics.areaUtilization * 100,
    binCount: counts.binCount,
    accessoryCount: counts.accessoryCount,
    skuCount: entries.filter(([, count]) => count > 0).length,
  };
};

export const toCostLabel = (total: BOMTotal): string => {
  switch (total.kind) {
    case "exact":
      return `$${total.amount.toFixed(2)}`;
    case "estimated":
      return `~$${total.amount.toFixed(2)}`;
    case "incomplete":
      return total.knownSubtotal > 0
        ? `$${total.knownSubtotal.toFixed(2)} + unpriced items`
        : "Unknown";
  }
};
