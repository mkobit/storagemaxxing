import { describe, it, expect } from "bun:test";
import { binId, type BinSpec } from "@storagemaxxing/catalog/bin";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { filterCatalogItems, scoreCatalogItem } from "./catalogSearch";

const dims = createDimensions3D(1, 1, 1);
const zero = createDimensions3D(0, 0, 0);

type MakeBinOptions = {
  readonly system?: NonNullable<BinSpec["system"]>;
  readonly kind?: "bin" | "accessory";
};

const makeBin = (
  id: string,
  name: string,
  sku: string,
  options: MakeBinOptions = {},
): BinSpec => {
  const { system = "gridfinity", kind = "bin" } = options;
  const base = {
    id: binId(id),
    name,
    sku,
    vendor: "Test",
    system,
    catalogSource: "builtin" as const,
    nominal: dims,
    actual: dims,
    tolerance: zero,
  };
  return kind === "accessory"
    ? { ...base, kind: "accessory", accessoryType: "hook" }
    : { ...base, kind: "bin" };
};

const sampleCatalog: readonly BinSpec[] = [
  makeBin("gf-111", "Gridfinity 1x1x1", "GF-111"),
  makeBin("gf-113", "Gridfinity 1x1x3", "GF-113"),
  makeBin("gf-114", "Gridfinity 1x1x4", "GF-114"),
  makeBin("gf-213", "Gridfinity 2x1x3", "GF-213"),
  makeBin("gf-acc-hook", "Gridfinity Hook Plate 1x1", "GF-ACC-HOOK", {
    kind: "accessory",
  }),
  makeBin("gf-acc-divider", "Gridfinity Divider Insert 1x1", "GF-ACC-DIVIDER", {
    kind: "accessory",
  }),
  makeBin("sch-223", "Schaller 2x3 - 2 inch depth", "SCH-223", {
    system: "schaller",
  }),
  makeBin("sch-224", "Schaller 2x4 - 2 inch depth", "SCH-224", {
    system: "schaller",
  }),
  makeBin("akro-30010", 'Akro-Mils 30010 4"x4-1/8"x3"', "30010", {
    system: "akromils",
  }),
];

describe("catalogSearch", () => {
  it("returns all items in original order when query is empty or whitespace", () => {
    expect(filterCatalogItems(sampleCatalog, "")).toEqual(sampleCatalog);
    expect(filterCatalogItems(sampleCatalog, "   ")).toEqual(sampleCatalog);
  });

  it("matches abbreviations and subsequences across name and SKU", () => {
    const skuAbbrev = filterCatalogItems(sampleCatalog, "gf113");
    expect(skuAbbrev.map((b) => b.sku)).toEqual(["GF-113"]);

    const nameAbbrev = filterCatalogItems(sampleCatalog, "hk plt");
    expect(nameAbbrev.map((b) => b.sku)).toEqual(["GF-ACC-HOOK"]);

    const schallerAbbrev = filterCatalogItems(sampleCatalog, "sch223");
    expect(schallerAbbrev.map((b) => b.sku)).toEqual(["SCH-223"]);
  });

  it("matches out-of-order tokens across name and SKU", () => {
    const reorderedName = filterCatalogItems(sampleCatalog, "hook gridfinity");
    expect(reorderedName.map((b) => b.sku)).toEqual(["GF-ACC-HOOK"]);

    const reorderedSkuAndName = filterCatalogItems(
      sampleCatalog,
      "2x3 schaller",
    );
    expect(reorderedSkuAndName.map((b) => b.sku)).toEqual(["SCH-223"]);
  });

  it("matches minor typos and transpositions in words", () => {
    const transposed = filterCatalogItems(sampleCatalog, "grdifinity 1x1x3");
    expect(transposed.map((b) => b.sku)).toContain("GF-113");

    const missingChar = filterCatalogItems(sampleCatalog, "shaller 2x3");
    expect(missingChar.map((b) => b.sku)).toEqual(["SCH-223"]);

    const extraChar = filterCatalogItems(sampleCatalog, "akromills");
    expect(extraChar.map((b) => b.sku)).toEqual(["30010"]);

    const dividerTypo = filterCatalogItems(sampleCatalog, "divder");
    expect(dividerTypo.map((b) => b.sku)).toEqual(["GF-ACC-DIVIDER"]);
  });

  it("preserves exact and prefix relevance ahead of fuzzy/substring matches", () => {
    const exactVsPrefixCatalog: readonly BinSpec[] = [
      makeBin("gf-2113", "Gridfinity 2x1x13", "GF-2113"),
      makeBin("gf-1130", "Gridfinity 1x1x30", "GF-1130"),
      makeBin("gf-113", "Gridfinity 1x1x3", "GF-113"),
    ];
    const ranked = filterCatalogItems(exactVsPrefixCatalog, "gf-113");
    expect(ranked.map((b) => b.sku)).toEqual(["GF-113", "GF-1130", "GF-2113"]);

    const exactScore = scoreCatalogItem(exactVsPrefixCatalog[2], "gf-113");
    const prefixScore = scoreCatalogItem(exactVsPrefixCatalog[1], "gf-113");
    const subScore = scoreCatalogItem(exactVsPrefixCatalog[0], "gf-113");
    expect(exactScore).toBeGreaterThan(prefixScore ?? 0);
    expect(prefixScore).toBeGreaterThan(subScore ?? 0);
  });

  it("does not cross-match differing numeric dimensions/SKUs as typos", () => {
    const gf113 = filterCatalogItems(sampleCatalog, "gf-113");
    expect(gf113.map((b) => b.sku)).toEqual(["GF-113"]);

    const sch223 = filterCatalogItems(sampleCatalog, "sch-223");
    expect(sch223.map((b) => b.sku)).toEqual(["SCH-223"]);
  });

  it("returns empty array when nothing matches", () => {
    expect(filterCatalogItems(sampleCatalog, "zzzzzz")).toEqual([]);
  });
});
