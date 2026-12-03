import { describe, expect, test } from "bun:test";
import { exportBOMToCSV } from "./exportCSV";
import { BOM, BinSpecIdSchema } from "@storagemaxxing/assembly/BaseTypes";
import { BinSpec, binId } from "@storagemaxxing/catalog/bin";

const parseId = (id: string) => BinSpecIdSchema.parse(id);

const mockDims = { w: 1, l: 1, h: 1 } as never;

const catalog: ReadonlyArray<BinSpec> = [
  {
    id: binId("gridfinity-1x1x2"),
    name: "Gridfinity 1x1x2",
    sku: "GF-112",
    vendor: "Gridfinity",
    system: "gridfinity",
    catalogSource: "builtin",
    kind: "bin",
    price: 2.5,
    nominal: mockDims,
    actual: mockDims,
    tolerance: mockDims,
  },
  {
    id: binId("evil-bin"),
    name: '=HYPERLINK("http://evil.com")',
    sku: "+666",
    vendor: "Vendor",
    system: "gridfinity",
    catalogSource: "builtin",
    kind: "bin",
    price: 5,
    nominal: mockDims,
    actual: mockDims,
    tolerance: mockDims,
  },
  {
    id: binId("zero-price-bin"),
    name: "Printed Bin",
    sku: "GF-PRINT",
    vendor: "Gridfinity",
    system: "gridfinity",
    catalogSource: "builtin",
    kind: "bin",
    price: 0,
    nominal: mockDims,
    actual: mockDims,
    tolerance: mockDims,
  },
  {
    id: binId("estimated-bin"),
    name: "Estimated Bin",
    sku: "SCH-EST",
    vendor: "Schaller",
    system: "schaller",
    catalogSource: "builtin",
    kind: "bin",
    price: 3.25,
    priceApproximate: true,
    nominal: mockDims,
    actual: mockDims,
    tolerance: mockDims,
  },
  {
    id: binId("missing-price-bin"),
    name: "Unpriced Bin",
    sku: "AM-NOPRICE",
    vendor: "Akro-Mils",
    system: "akromils",
    catalogSource: "builtin",
    kind: "bin",
    nominal: mockDims,
    actual: mockDims,
    tolerance: mockDims,
  },
];

describe("exportBOMToCSV", () => {
  test("renders a header row and one row per BOM item", () => {
    const bom: BOM = {
      items: [
        {
          binId: parseId("gridfinity-1x1x2"),
          quantity: 3,
          price: { kind: "exact", unitPrice: 2.5, lineTotal: 7.5 },
        },
      ],
      total: { kind: "exact", amount: 7.5 },
    };

    const csv = exportBOMToCSV(bom, catalog);
    const lines = csv.split("\n");

    expect(lines[0]).toBe(
      "SKU,Name,Quantity,Unit Price,Total Price,System,Source",
    );
    expect(lines[1]).toBe(
      'GF-112,"Gridfinity 1x1x2",3,2.50,7.50,gridfinity,builtin',
    );
  });

  test("falls back to Unknown prices for bins missing from the catalog or without a price", () => {
    const bom: BOM = {
      items: [
        {
          binId: parseId("unknown-bin"),
          quantity: 1,
          price: { kind: "unknown" },
        },
        {
          binId: parseId("missing-price-bin"),
          quantity: 2,
          price: { kind: "unknown" },
        },
      ],
      total: {
        kind: "incomplete",
        knownSubtotal: 0,
        unknownItemCount: 2,
        hasEstimatedPrices: false,
      },
    };

    const csv = exportBOMToCSV(bom, catalog);
    const [, missingCatalogRow, missingPriceRow] = csv.split("\n");

    expect(missingCatalogRow).toBe(
      'unknown-bin,"Unknown",1,Unknown,Unknown,unknown,unknown',
    );
    expect(missingPriceRow).toBe(
      'AM-NOPRICE,"Unpriced Bin",2,Unknown,Unknown,akromils,builtin',
    );
  });

  test("distinguishes known zero and estimated prices in CSV output", () => {
    const bom: BOM = {
      items: [
        {
          binId: parseId("zero-price-bin"),
          quantity: 4,
          price: { kind: "exact", unitPrice: 0, lineTotal: 0 },
        },
        {
          binId: parseId("estimated-bin"),
          quantity: 2,
          price: { kind: "estimated", unitPrice: 3.25, lineTotal: 6.5 },
        },
      ],
      total: { kind: "estimated", amount: 6.5 },
    };

    const csv = exportBOMToCSV(bom, catalog);
    const [, zeroRow, estimatedRow] = csv.split("\n");

    expect(zeroRow).toBe(
      'GF-PRINT,"Printed Bin",4,0.00,0.00,gridfinity,builtin',
    );
    expect(estimatedRow).toBe(
      'SCH-EST,"Estimated Bin",2,~3.25,~6.50,schaller,builtin',
    );
  });

  test("prefixes formula-leading SKU/name fields to prevent CSV injection", () => {
    const bom: BOM = {
      items: [
        {
          binId: parseId("evil-bin"),
          quantity: 2,
          price: { kind: "exact", unitPrice: 5, lineTotal: 10 },
        },
      ],
      total: { kind: "exact", amount: 10 },
    };

    const csv = exportBOMToCSV(bom, catalog);
    const [, row] = csv.split("\n");

    expect(row).toBe(
      '\'+666,"\'=HYPERLINK(""http://evil.com"")",2,5.00,10.00,gridfinity,builtin',
    );
  });
});
