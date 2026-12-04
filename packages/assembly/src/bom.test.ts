import { describe, expect, test } from "bun:test";
import { computeBom, computeAggregateBom } from "./bom";
import type { BinSpec } from "@storagemaxxing/catalog/bin";
import type { PackingResult } from "./PackingResult";
import { binId } from "@storagemaxxing/catalog/bin";
import { BinSpecIdSchema } from "./BaseTypes";
import type { Dimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import type { SpaceInstance } from "./SpaceInstance";
import type { PlacedBin } from "./PlacedBin";

const parseId = (id: string) => BinSpecIdSchema.parse(id);

const mockDimensions = { w: 1, l: 1, h: 1 } as unknown as Dimensions3D<number>;

const mockCatalog: Readonly<
  Record<
    string,
    Readonly<
      BinSpec & { readonly price?: number; readonly priceApproximate?: boolean }
    >
  >
> = {
  "bin-1": {
    id: binId("bin-1"),
    name: "Bin 1",
    sku: "SKU-1",
    vendor: "Vendor A",
    catalogSource: "builtin",
    kind: "bin",
    nominal: mockDimensions,
    actual: mockDimensions,
    tolerance: mockDimensions,
    price: 10,
  },
  "bin-2": {
    id: binId("bin-2"),
    name: "Bin 2",
    sku: "SKU-2",
    vendor: "Vendor B",
    catalogSource: "builtin",
    kind: "bin",
    nominal: mockDimensions,
    actual: mockDimensions,
    tolerance: mockDimensions,
    price: 15,
    priceApproximate: true,
  },
  "gridfinity-1": {
    id: binId("gridfinity-1"),
    name: "Gridfinity 1x1",
    sku: "GF-11",
    vendor: "Gridfinity",
    catalogSource: "builtin",
    kind: "bin",
    nominal: mockDimensions,
    actual: mockDimensions,
    tolerance: mockDimensions,
    price: 0,
  },
  "gridfinity-hook-1x1": {
    id: binId("gridfinity-hook-1x1"),
    name: "Gridfinity Hook Plate 1x1",
    sku: "GF-ACC-HOOK",
    vendor: "Gridfinity",
    catalogSource: "builtin",
    kind: "accessory",
    accessoryType: "hook",
    nominal: mockDimensions,
    actual: mockDimensions,
    tolerance: mockDimensions,
    price: 8,
  },
  "bin-no-price": {
    id: binId("bin-no-price"),
    name: "Bin Without Price",
    sku: "SKU-NOPRICE",
    vendor: "Vendor C",
    catalogSource: "builtin",
    kind: "bin",
    nominal: mockDimensions,
    actual: mockDimensions,
    tolerance: mockDimensions,
  },
};

const lookupBin = (id: string): BinSpec | undefined => mockCatalog[id];

describe("computeBom", () => {
  test("calculates happy path with direct Record", () => {
    const counts = {
      "bin-1": 2,
      "bin-2": 1,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.items).toHaveLength(2);
    expect(bom.items.find((i) => i.binId === parseId("bin-1"))).toEqual({
      binId: parseId("bin-1"),
      quantity: 2,
      price: { kind: "exact", unitPrice: 10, lineTotal: 20 },
    });
    expect(bom.items.find((i) => i.binId === parseId("bin-2"))).toEqual({
      binId: parseId("bin-2"),
      quantity: 1,
      price: { kind: "estimated", unitPrice: 15, lineTotal: 15 },
    });

    expect(bom.total).toEqual({
      kind: "estimated",
      amount: 2 * 10 + 1 * 15,
    });
  });

  test("calculates happy path with PackingResult", () => {
    const result: PackingResult = {
      placedBins: [],
      validity: "valid",
      metrics: {
        placedCounts: {
          "bin-1": 3,
        },
        areaUtilization: 0.5,
        failures: [],
      },
    };

    const bom = computeBom(result, lookupBin);

    expect(bom.items).toHaveLength(1);
    expect(bom.items[0]).toEqual({
      binId: parseId("bin-1"),
      quantity: 3,
      price: { kind: "exact", unitPrice: 10, lineTotal: 30 },
    });

    expect(bom.total).toEqual({ kind: "exact", amount: 30 });
  });

  test("marks missing catalog entries as unknown price and incomplete subtotal", () => {
    const counts = {
      "bin-unknown": 1,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.items).toHaveLength(1);
    expect(bom.items[0]).toEqual({
      binId: parseId("bin-unknown"),
      quantity: 1,
      price: { kind: "unknown" },
    });
    expect(bom.total).toEqual({
      kind: "incomplete",
      knownSubtotal: 0,
      unknownItemCount: 1,
      hasEstimatedPrices: false,
    });
  });

  test("marks catalog entries without a price as unknown and incomplete", () => {
    const counts = {
      "bin-1": 2,
      "bin-no-price": 3,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.items.find((i) => i.binId === parseId("bin-no-price"))).toEqual({
      binId: parseId("bin-no-price"),
      quantity: 3,
      price: { kind: "unknown" },
    });
    expect(bom.total).toEqual({
      kind: "incomplete",
      knownSubtotal: 20,
      unknownItemCount: 1,
      hasEstimatedPrices: false,
    });
  });

  test("keeps known zero-price bins distinct from unknown and estimated prices", () => {
    const counts = {
      "gridfinity-1": 5,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.items).toHaveLength(1);
    expect(bom.items[0]).toEqual({
      binId: parseId("gridfinity-1"),
      quantity: 5,
      price: { kind: "exact", unitPrice: 0, lineTotal: 0 },
    });
    expect(bom.total).toEqual({ kind: "exact", amount: 0 });
  });

  test("treats mixed exact and known-zero items as exact total", () => {
    const counts = {
      "bin-1": 2,
      "gridfinity-1": 4,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.total).toEqual({ kind: "exact", amount: 20 });
  });

  test("records hasEstimatedPrices on incomplete subtotal when estimated and unknown items coexist", () => {
    const counts = {
      "bin-1": 1,
      "bin-2": 2,
      "bin-no-price": 1,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.total).toEqual({
      kind: "incomplete",
      knownSubtotal: 40,
      unknownItemCount: 1,
      hasEstimatedPrices: true,
    });
  });

  test("ignores zero quantities", () => {
    const counts = {
      "bin-1": 0,
      "bin-2": 2,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.items).toHaveLength(1);
    expect(bom.items[0].binId === parseId("bin-2")).toBe(true);
    expect(bom.total).toEqual({ kind: "estimated", amount: 30 });
  });

  test("returns empty exact BOM for empty result", () => {
    const counts = {};
    const bom = computeBom(counts, lookupBin);

    expect(bom.items).toHaveLength(0);
    expect(bom.total).toEqual({ kind: "exact", amount: 0 });
  });

  test("BOM includes accessory line items priced like bins", () => {
    const counts = {
      "bin-1": 1,
      "gridfinity-hook-1x1": 4,
    };

    const bom = computeBom(counts, lookupBin);

    expect(bom.items).toHaveLength(2);
    const accessoryItem = bom.items.find(
      (i) => i.binId === parseId("gridfinity-hook-1x1"),
    );
    expect(accessoryItem?.quantity).toBe(4);

    // Same price * quantity derivation as any bin line item -- computeBom
    // never branches on kind.
    expect(bom.total).toEqual({ kind: "exact", amount: 1 * 10 + 4 * 8 });
  });
});

describe("computeAggregateBom", () => {
  const createMockSpace = (
    id: string,
    count: number,
    placedBins?: readonly PlacedBin[],
  ): SpaceInstance =>
    ({
      id,
      count,
      placedBins,
    }) as unknown as SpaceInstance;

  test("calculates happy path using packingResultsBySpace", () => {
    const space1 = createMockSpace("space-1", 1);
    const space2 = createMockSpace("space-2", 1);

    const result1: PackingResult = {
      placedBins: [],
      validity: "valid",
      metrics: {
        placedCounts: { "bin-1": 3 },
        areaUtilization: 0.5,
        failures: [],
      },
    };

    const result2: PackingResult = {
      placedBins: [],
      validity: "valid",
      metrics: {
        placedCounts: { "bin-1": 2, "bin-2": 1 },
        areaUtilization: 0.5,
        failures: [],
      },
    };

    const packingResults = {
      "space-1": result1,
      "space-2": result2,
    };

    const bom = computeAggregateBom(
      [space1, space2],
      packingResults,
      lookupBin,
    );

    expect(bom.items).toHaveLength(2);
    expect(bom.items.find((i) => i.binId === parseId("bin-1"))?.quantity).toBe(
      5,
    );
    expect(bom.items.find((i) => i.binId === parseId("bin-2"))?.quantity).toBe(
      1,
    );

    expect(bom.total).toEqual({
      kind: "estimated",
      amount: 5 * 10 + 1 * 15,
    });
  });

  test("falls back to space.placedBins when packing result is missing", () => {
    const mockPoint = new Float32Array([0, 0, 0]);
    const space1 = createMockSpace("space-1", 1, [
      { binId: "bin-1", origin: mockPoint },
      { binId: "bin-1", origin: mockPoint },
      { binId: "bin-2", origin: mockPoint },
    ]);

    const bom = computeAggregateBom([space1], {}, lookupBin);

    expect(bom.items).toHaveLength(2);
    expect(bom.items.find((i) => i.binId === parseId("bin-1"))?.quantity).toBe(
      2,
    );
    expect(bom.items.find((i) => i.binId === parseId("bin-2"))?.quantity).toBe(
      1,
    );

    expect(bom.total).toEqual({
      kind: "estimated",
      amount: 2 * 10 + 1 * 15,
    });
  });

  test("multiplies quantities by space.count", () => {
    const space1 = createMockSpace("space-1", 3);
    const result1: PackingResult = {
      placedBins: [],
      validity: "valid",
      metrics: {
        placedCounts: { "bin-1": 2, "bin-2": 1 },
        areaUtilization: 0.5,
        failures: [],
      },
    };

    const packingResults = {
      "space-1": result1,
    };

    const bom = computeAggregateBom([space1], packingResults, lookupBin);

    expect(bom.items).toHaveLength(2);
    // (2 bin-1 * 3 spaces) = 6
    expect(bom.items.find((i) => i.binId === parseId("bin-1"))?.quantity).toBe(
      6,
    );
    // (1 bin-2 * 3 spaces) = 3
    expect(bom.items.find((i) => i.binId === parseId("bin-2"))?.quantity).toBe(
      3,
    );

    expect(bom.total).toEqual({
      kind: "estimated",
      amount: 6 * 10 + 3 * 15,
    });
  });

  test("multiplies fallback placedBins by space.count", () => {
    const mockPoint = new Float32Array([0, 0, 0]);
    const space1 = createMockSpace("space-1", 4, [
      { binId: "bin-1", origin: mockPoint },
    ]);

    const bom = computeAggregateBom([space1], {}, lookupBin);

    expect(bom.items).toHaveLength(1);
    expect(bom.items.find((i) => i.binId === parseId("bin-1"))?.quantity).toBe(
      4,
    );
    expect(bom.total).toEqual({ kind: "exact", amount: 4 * 10 });
  });
});
