import { describe, expect, test } from "bun:test";
import { toCardMetrics, toCostLabel } from "./toCardMetrics";
import {
  createPackingResult,
  createPackingMetrics,
} from "@storagemaxxing/assembly/PackingResult";
import { binId, type BinSpec } from "@storagemaxxing/catalog/bin";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";

const makeSyntheticSpec = (id: string, kind: "bin" | "accessory"): BinSpec => {
  const base = {
    id: binId(id),
    name: id,
    sku: id,
    vendor: "Test",
    system: "gridfinity" as const,
    catalogSource: "builtin" as const,
    nominal: createDimensions3D(2, 2, 1),
    actual: createDimensions3D(2, 2, 1),
    tolerance: createDimensions3D(0, 0, 0),
  };
  return kind === "accessory"
    ? { ...base, kind: "accessory", accessoryType: "hook" }
    : { ...base, kind: "bin" };
};

describe("toCardMetrics", () => {
  test("derives utilization percent, bin count, and SKU count from placedCounts", () => {
    const result = createPackingResult(
      [],
      createPackingMetrics({ "sku-a": 3, "sku-b": 2 }, 0.75, []),
      "valid",
    );

    expect(toCardMetrics(result)).toEqual({
      utilizationPct: 75,
      binCount: 5,
      accessoryCount: 0,
      skuCount: 2,
    });
  });

  test("zero placements yields zero metrics without throwing", () => {
    const result = createPackingResult(
      [],
      createPackingMetrics({}, 0, []),
      "valid",
    );

    expect(toCardMetrics(result)).toEqual({
      utilizationPct: 0,
      binCount: 0,
      accessoryCount: 0,
      skuCount: 0,
    });
  });

  test("a zero-count SKU entry is excluded from skuCount", () => {
    const result = createPackingResult(
      [],
      createPackingMetrics({ "sku-a": 0, "sku-b": 4 }, 0.5, []),
      "valid",
    );

    expect(toCardMetrics(result).skuCount).toBe(1);
  });

  test("accessory-only layout reports zero bins and counts accessories separately", () => {
    const catalog: readonly BinSpec[] = [
      makeSyntheticSpec("hook-1", "accessory"),
    ];
    const result = createPackingResult(
      [],
      createPackingMetrics({ "hook-1": 4 }, 0.6, []),
      "valid",
    );

    expect(toCardMetrics(result, catalog)).toEqual({
      utilizationPct: 60,
      binCount: 0,
      accessoryCount: 4,
      skuCount: 1,
    });
  });

  test("mixed layout separates bin and accessory counts", () => {
    const result = createPackingResult(
      [],
      createPackingMetrics(
        {
          "gridfinity-1x1x2": 3,
          "gridfinity-hook-1x1": 2,
          "gridfinity-label-2x1": 0,
        },
        0.85,
        [],
      ),
      "valid",
    );

    expect(toCardMetrics(result)).toEqual({
      utilizationPct: 85,
      binCount: 3,
      accessoryCount: 2,
      skuCount: 2,
    });
  });
});

describe("toCostLabel", () => {
  test("distinguishes exact, estimated, partial, and unknown cost", () => {
    expect(toCostLabel({ kind: "exact", amount: 12 })).toBe("$12.00");
    expect(toCostLabel({ kind: "estimated", amount: 12 })).toBe("~$12.00");
    expect(
      toCostLabel({
        kind: "incomplete",
        knownSubtotal: 12,
        unknownItemCount: 1,
        hasEstimatedPrices: false,
      }),
    ).toBe("$12.00 + unpriced items");
    expect(
      toCostLabel({
        kind: "incomplete",
        knownSubtotal: 0,
        unknownItemCount: 2,
        hasEstimatedPrices: false,
      }),
    ).toBe("Unknown");
  });
});
