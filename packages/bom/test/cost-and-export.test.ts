import { describe, expect, test } from "bun:test";
import { calculateBom } from "@storagemaxxing/bom/Bom";
import {
  summarizeBomCost,
  type BomCurrencyTotal,
} from "@storagemaxxing/bom/bomCost";
import type { BomScope } from "@storagemaxxing/bom/BomScope";
import { formatBomCsv } from "@storagemaxxing/bom/bomCsv";
import { listBomExportRows } from "@storagemaxxing/bom/bomExport";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import { partId, projectId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import {
  catalogPart,
  customPart,
  drawer,
  home,
  installation,
  testCatalog,
} from "./fixtures";

const scope: BomScope = { kind: "project", projectId: projectId("home") };

const project = (extra: Partial<Project> = {}) =>
  home(
    [
      drawer("a", {
        gridInstallations: [installation(10, 5)],
        placedParts: [
          catalogPart("1", "bin"),
          catalogPart("2", "bin"),
          catalogPart("3", "box"),
          customPart("4", [25_400, 50_800, 12_700]),
          catalogPart("5", "tray"),
        ],
      }),
    ],
    extra,
  );

const exportOf = (extra: Partial<Project> = {}) =>
  listBomExportRows(calculateBom(project(extra), testCatalog(), scope));

describe("cost summary", () => {
  test("known, estimated, and unknown stay separate", () => {
    const summary = summarizeBomCost(
      calculateBom(project(), testCatalog(), scope),
    );
    // 2 bins at 125; 1 box at 40 and 4 connectors at 10.
    const usd: BomCurrencyTotal = {
      currency: "USD",
      knownCents: 250,
      estimatedCents: 80,
    };
    expect(summary).toEqual({
      scope,
      totals: [usd],
      // Custom (1), tray (1), tile (1 item, 2 pieces).
      unknownItemCount: 3,
      unknownPieceCount: 4,
    });
  });

  test("an empty BOM has no totals", () => {
    expect(
      summarizeBomCost(calculateBom(home([]), testCatalog(), scope)),
    ).toEqual({
      scope,
      totals: [],
      unknownItemCount: 0,
      unknownPieceCount: 0,
    });
  });
});

describe("export rows", () => {
  test("dimensions use millimetres", () => {
    const bin = exportOf().find((r) => r.partId === "bin");
    expect(bin).toMatchObject({
      name: "Bin",
      sku: "B-1",
      count: "2",
      width: "101.6",
      depth: "50.8",
      height: "25.4",
      unit: "mm",
      unitPrice: "1.25",
      totalPrice: "2.50",
      currency: "USD",
      priceStatus: "known",
      linkSource: "catalog",
    });
  });

  test("dimensions and length parameters use inches", () => {
    const rows = exportOf({ displayUnit: "in" });
    expect(rows.find((r) => r.partId === "bin")).toMatchObject({
      width: "4",
      depth: "2",
      height: "1",
      unit: "in",
    });
    expect(rows.find((r) => r.partId === "tray")?.params).toBe(
      "lip=0.1; slots=2",
    );
  });

  test("an unknown price is empty, not zero", () => {
    expect(exportOf().find((r) => r.category === "custom")).toMatchObject({
      unitPrice: "",
      totalPrice: "",
      currency: "",
      priceStatus: "unknown",
    });
  });

  test("a notice is a row, so that the file does not look complete", () => {
    const rows = listBomExportRows(
      calculateBom(
        home([
          drawer("a", {
            gridInstallations: [installation(2, 2, { tilePartId: undefined })],
          }),
        ]),
        testCatalog(),
        scope,
      ),
    );
    expect(rows).toMatchObject([
      {
        category: "notice",
        name: "No tile is selected for a grid on Drawer a",
        count: "",
      },
    ]);
  });
});

describe("CSV", () => {
  const csvWithName = (name: string) =>
    formatBomCsv(
      exportOf()
        .slice(0, 1)
        .map((row) => ({ ...row, name })),
    );

  test("has a header line and one line for each row", () => {
    const rows = exportOf();
    const lines = formatBomCsv(rows).split("\r\n");
    expect(lines[0]).toStartWith("Category,Name,SKU,");
    expect(lines).toHaveLength(rows.length + 2);
    expect(lines.at(-1)).toBe("");
  });

  test.each([
    ["a,b", '"a,b"'],
    ['say "x"', '"say ""x"""'],
    ["two\nlines", '"two\nlines"'],
    ["two\r\nlines", '"two\r\nlines"'],
    ["plain", "plain"],
  ])("quotes %j", (name, cell) => {
    const csv = csvWithName(name);
    expect(csv).toContain(`,${cell},`);
  });

  test.each([
    "=1+1",
    "+1",
    "-1",
    "@sum",
    "\tx",
    "\rx",
    "\nx",
    "  =1",
    "\uFF1D1",
  ])("neutralizes the formula start of %j", (name) => {
    const csv = csvWithName(name);
    expect(csv).toMatch(/,"?'/);
  });

  test("a separator of another locale cannot start a new cell", () => {
    expect(csvWithName("x;=1")).toContain(',"x;=1",');
  });

  test("color names and links from a shared plan are neutralized", () => {
    const csv = formatBomCsv(
      exportOf({
        partLinks: { [partId("bin")]: "https://me.example/a,b" },
        spaces: [
          drawer("a", {
            placedParts: [
              catalogPart("1", "bin", {
                partColor: createPartColor("#000", "=HYPERLINK()"),
              }),
              catalogPart("2", "=cmd"),
            ],
          }),
        ],
      }),
    );
    expect(csv).toContain(",'=HYPERLINK(),");
    expect(csv).toContain(",'=cmd,");
    expect(csv).toContain('"https://me.example/a,b"');
  });
});
