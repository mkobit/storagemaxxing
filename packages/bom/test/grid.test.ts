import { describe, expect, test } from "bun:test";
import { calculateBom, type Bom } from "@storagemaxxing/bom/Bom";
import type { BomHardwareItem } from "@storagemaxxing/bom/BomItem";
import type { BomScope } from "@storagemaxxing/bom/BomScope";
import { BUILTIN_PARTS } from "@storagemaxxing/catalog/builtinCatalog";
import {
  dividerId,
  gridId,
  groupId,
  layoutGridId,
  partId,
  projectId,
  spaceId,
} from "@storagemaxxing/domain/Ids";
import type { CellSize, LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import {
  baseOn,
  catalogPart,
  drawer,
  gridOf,
  home,
  junctionRule,
  mountRule,
  seamRule,
  testCatalog,
} from "./fixtures";

const scope: BomScope = { kind: "project", projectId: projectId("home") };

const bomOf = (grid: LayoutGrid, catalog = testCatalog()): Bom =>
  calculateBom(home([drawer("a", { grids: [grid] })]), catalog, scope);

const plates = (bom: Bom) =>
  bom.items.flatMap((r) =>
    r.kind === "plate" ? [[r.cells.long, r.cells.short, r.count]] : [],
  );

const isHardware = (item: Bom["items"][number]): item is BomHardwareItem =>
  item.kind === "hardware";

const hardware = (bom: Bom): readonly (readonly [string, number])[] =>
  bom.items.filter(isHardware).map((r) => [r.partId, r.count]);

describe("plates", () => {
  test("14 x 9 cells with a largest plate of 5 x 5", () => {
    const bom = bomOf(gridOf(14, 9));
    expect(plates(bom)).toEqual([
      [4, 4, 1],
      [5, 4, 3],
      [5, 5, 2],
    ]);
    expect(bom.notices).toEqual([]);
  });

  test("a plate item has its size and an unknown price", () => {
    const [item] = bomOf(gridOf(2, 3)).items;
    expect(item).toMatchObject({
      name: "Baseplate",
      partId: "plate",
      dimensions: { width: 84_000, depth: 56_000, height: 4_000 },
      price: { status: "unknown" },
    });
  });

  test("a base without a limit is one plate and has no connector", () => {
    const bom = bomOf(
      gridOf(14, 9, { base: baseOn({ largestPlate: undefined }) }),
    );
    expect(plates(bom)).toEqual([[14, 9, 1]]);
    expect(hardware(bom)).toEqual([]);
  });

  test("a grid that only aligns has no item and no notice", () => {
    const bom = bomOf(gridOf(14, 9, { base: undefined }));
    expect(bom.items).toEqual([]);
    expect(bom.notices).toEqual([]);
  });

  test("a blocked corner is not in a plate", () => {
    // 6 x 6 cells without the 2 x 2 cells of one corner.
    const cells = [
      { x: 0, y: 0, columns: 4, rows: 2 },
      { x: 0, y: 2, columns: 6, rows: 4 },
    ];
    const grid = (largestPlate?: CellSize) =>
      gridOf(6, 6, {
        cells,
        base: baseOn({
          largestPlate,
        }),
      });
    expect(plates(bomOf(grid({ x: 3, y: 3 })))).toEqual([
      [2, 1, 1],
      [3, 1, 1],
      [3, 3, 3],
    ]);
    // Without a limit, a base that is not a rectangle has the fewest plates.
    const whole = bomOf(grid());
    expect(plates(whole)).toEqual([
      [4, 2, 1],
      [6, 4, 1],
    ]);
    // One seam of 4 cells.
    expect(hardware(whole)).toEqual([["connector", 3]]);
  });

  test("a hole is not in a plate", () => {
    // 3 x 3 cells without the cell in the centre.
    const bom = bomOf(
      gridOf(3, 3, {
        cells: [
          { x: 0, y: 0, columns: 3, rows: 1 },
          { x: 0, y: 1, columns: 1, rows: 1 },
          { x: 2, y: 1, columns: 1, rows: 1 },
          { x: 0, y: 2, columns: 3, rows: 1 },
        ],
      }),
    );
    const cells = plates(bom).map(
      ([long, short, count]) => long * short * count,
    );
    expect(cells.reduce((sum, count) => sum + count, 0)).toBe(8);
  });

  test("the plates turn with the base, so they stay the same", () => {
    const items = ([0, 90, 180, 270] as const).map(
      (rotation) => bomOf(gridOf(9, 6, { rotation })).items,
    );
    expect(new Set(items.map((item) => JSON.stringify(item))).size).toBe(1);
  });

  test.each([
    ["unknownBase", { base: baseOn({ partId: partId("gone") }) }],
    ["unknownBase", { base: baseOn({ partId: partId("bin") }) }],
    ["unknownGrid", { gridId: gridId("gone") }],
  ] as const)("reports %s and gives no items", (kind, extra) => {
    const bom = bomOf(gridOf(2, 2, extra));
    expect(bom.items).toEqual([]);
    expect(bom.notices).toMatchObject([
      { kind, spaceId: "a", layoutGridId: "layout-grid" },
    ]);
  });

  test("reports a base for a different grid", () => {
    const catalog = testCatalog();
    const bom = bomOf(
      gridOf(2, 2, { base: baseOn({ partId: partId("opengrid-board-lite") }) }),
      { ...catalog, parts: [...catalog.parts, ...BUILTIN_PARTS] },
    );
    expect(bom.items).toEqual([]);
    expect(bom.notices).toMatchObject([{ kind: "baseGridMismatch" }]);
  });
});

describe("seam connectors", () => {
  test.each([
    // one seam of 5 cells
    [10, 5, 4],
    // one seam of 3 cells
    [8, 3, 2],
    // a seam of 1 cell needs no connector
    [6, 1, 0],
    // 2 x 2 plates of 5 x 5: four seams of 5 cells, not two seams of 10
    [10, 10, 16],
    // 14 x 9: 2 boundaries with seams of 5 and 4; 1 boundary with 5, 5, and 4
    [14, 9, 2 * (4 + 3) + (4 + 4 + 3)],
  ])("%i x %i cells give %i connectors", (x, y, count) => {
    expect(hardware(bomOf(gridOf(x, y)))).toEqual(
      count === 0 ? [] : [["connector", count]],
    );
  });

  test("the quantity of one seam is perSeamCell * k + offset", () => {
    const bom = bomOf(gridOf(10, 5), testCatalog([seamRule(2, 3)]));
    expect(hardware(bom)).toEqual([["connector", 13]]);
  });

  test("a system rule applies to the seams of its plates", () => {
    const bom = bomOf(gridOf(10, 5), testCatalog([], [seamRule()]));
    expect(hardware(bom)).toEqual([["connector", 4]]);
  });

  test("a hardware item has the item link and price", () => {
    const [item] = bomOf(gridOf(10, 5)).items.filter(
      (r) => r.kind === "hardware",
    );
    expect(item).toMatchObject({
      name: "Connector",
      link: { source: "catalog", url: "https://example.com/connector" },
      price: { status: "estimated", unitCents: 10, currency: "USD" },
    });
  });

  test("a user link replaces the hardware link", () => {
    const bom = calculateBom(
      home([drawer("a", { grids: [gridOf(10, 5)] })], {
        partLinks: { [partId("connector")]: "https://me.example/c" },
      }),
      testCatalog(),
      scope,
    );
    expect(bom.items.find((r) => r.kind === "hardware")?.link).toEqual({
      source: "user",
      url: "https://me.example/c",
    });
  });

  test("seams are not made between two bases", () => {
    const bom = calculateBom(
      home([
        drawer("a", {
          grids: [
            gridOf(5, 5),
            gridOf(5, 5, {
              id: layoutGridId("second"),
              position: createUmPoint(micrometres(140_000), micrometres(0)),
            }),
          ],
        }),
      ]),
      testCatalog(),
      scope,
    );
    expect(plates(bom)).toEqual([[5, 5, 2]]);
    expect(hardware(bom)).toEqual([]);
  });
});

describe("rules that are not evaluated", () => {
  test("a base rule of a later milestone gives one notice", () => {
    const bom = bomOf(gridOf(14, 9), testCatalog([mountRule], [junctionRule]));
    expect(bom.notices).toMatchObject([
      { kind: "ruleNotEvaluated", ruleKind: "perimeterMount", itemId: "screw" },
      { kind: "ruleNotEvaluated", ruleKind: "wallIntersection", itemId: "tee" },
    ]);
  });

  test("a rule of a placed part gives a notice", () => {
    const catalog = testCatalog();
    const bom = calculateBom(
      home([drawer("a", { placedParts: [catalogPart("1", "bin")] })]),
      {
        ...catalog,
        parts: catalog.parts.map((p) => ({ ...p, hardware: [seamRule()] })),
      },
      scope,
    );
    expect(bom.notices).toMatchObject([
      {
        kind: "ruleNotEvaluated",
        ruleKind: "seamConnector",
        ownerKind: "part",
        ownerId: "bin",
      },
    ]);
  });

  test("dividers are reported as not counted", () => {
    const bom = calculateBom(
      home([
        drawer("a", {
          dividers: [
            {
              id: dividerId("d"),
              start: { x: micrometres(0), y: micrometres(0) },
              end: { x: micrometres(1), y: micrometres(0) },
              thickness: micrometres(1),
              height: micrometres(1),
            },
          ],
        }),
      ]),
      testCatalog(),
      scope,
    );
    expect(bom.notices).toMatchObject([
      { kind: "notCounted", feature: "dividers", spaceId: "a" },
    ]);
  });
});

describe("totals", () => {
  const project = home([
    drawer("a", {
      grids: [gridOf(14, 9)],
      placedParts: [catalogPart("1", "bin"), catalogPart("2", "box")],
    }),
    drawer("b", {
      grids: [gridOf(10, 5)],
      placedParts: [catalogPart("3", "bin")],
    }),
  ]);
  const catalog = testCatalog();
  const counts = (boms: readonly Bom[]) =>
    boms
      .flatMap((b) => b.items)
      .reduce<Readonly<Record<string, number>>>(
        (acc, item) => ({
          ...acc,
          [item.key]: (acc[item.key] ?? 0) + item.count,
        }),
        {},
      );

  test("the group total equals the sum of its spaces", () => {
    const group = calculateBom(project, catalog, {
      kind: "group",
      groupId: groupId("chest"),
    });
    const parts = ["a", "b"].map((id) =>
      calculateBom(project, catalog, {
        kind: "space",
        spaceId: spaceId(id),
      }),
    );
    expect(counts([group])).toEqual(counts(parts));
  });
});
