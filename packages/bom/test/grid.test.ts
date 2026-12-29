import { describe, expect, test } from "bun:test";
import { calculateBom, type Bom } from "@storagemaxxing/bom/Bom";
import type { BomHardwareItem } from "@storagemaxxing/bom/BomItem";
import type { BomScope } from "@storagemaxxing/bom/BomScope";
import {
  BUILTIN_GRIDS,
  BUILTIN_GRID_TILES,
  BUILTIN_SYSTEMS,
} from "@storagemaxxing/catalog/builtinCatalog";
import {
  dividerId,
  gridId,
  gridInstallationId,
  groupId,
  partId,
  projectId,
  spaceId,
} from "@storagemaxxing/domain/Ids";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import {
  catalogPart,
  drawer,
  home,
  installation,
  junctionRule,
  mountRule,
  seamRule,
  testCatalog,
  um,
} from "./fixtures";

const scope: BomScope = { kind: "project", projectId: projectId("home") };

const bomOf = (
  install: ReturnType<typeof installation>,
  catalog = testCatalog(),
): Bom =>
  calculateBom(
    home([drawer("a", { gridInstallations: [install] })]),
    catalog,
    scope,
  );

const tiles = (bom: Bom) =>
  bom.items.flatMap((r) =>
    r.kind === "gridTile" ? [[r.cells.long, r.cells.short, r.count]] : [],
  );

const isHardware = (item: Bom["items"][number]): item is BomHardwareItem =>
  item.kind === "hardware";

const hardware = (bom: Bom): readonly (readonly [string, number])[] =>
  bom.items.filter(isHardware).map((r) => [r.partId, r.count]);

describe("grid tiles", () => {
  test("14 x 9 cells with a maximum of 5 x 5", () => {
    const bom = bomOf(installation(14, 9));
    expect(tiles(bom)).toEqual([
      [4, 4, 1],
      [5, 4, 3],
      [5, 5, 2],
    ]);
    expect(bom.notices).toEqual([]);
  });

  test("a tile item has its size and an unknown price", () => {
    const [item] = bomOf(installation(2, 3)).items.filter(
      (r) => r.kind === "gridTile",
    );
    expect(item).toMatchObject({
      name: "Tile",
      partId: "tile",
      dimensions: { width: 84_000, depth: 56_000, height: 4_000 },
      price: { status: "unknown" },
    });
  });

  test("cells that are not full are not part of a tile", () => {
    const bom = bomOf(installation(1, 1, { extent: um(0, 0, 60_000, 30_000) }));
    expect(tiles(bom)).toEqual([[2, 1, 1]]);
  });

  test("no split gives one tile and no connector", () => {
    const bom = bomOf(installation(14, 9, { splitStrategy: { kind: "none" } }));
    expect(tiles(bom)).toEqual([[14, 9, 1]]);
    expect(hardware(bom)).toEqual([]);
  });

  test("an installation without a tile says that no tile is selected", () => {
    const bom = bomOf(installation(14, 9, { tilePartId: undefined }));
    expect(bom.items).toEqual([]);
    expect(bom.notices).toMatchObject([
      { kind: "noTileSelected", spaceId: "a", installationId: "install" },
    ]);
  });

  test.each([
    ["unknownTile", { tilePartId: partId("gone") }],
    ["unknownGrid", { gridId: gridId("gone") }],
    ["noWholeCells", { extent: um(0, 0, 100, 100) }],
    ["noWholeCells", { splitStrategy: { kind: "custom", tileExtents: [] } }],
  ] as const)("reports %s and gives no items", (kind, extra) => {
    const bom = bomOf(installation(2, 2, extra));
    expect(bom.items).toEqual([]);
    expect(bom.notices).toMatchObject([{ kind }]);
  });

  test("reports a tile for a different grid", () => {
    const catalog = testCatalog();
    const bom = bomOf(installation(2, 2), {
      ...catalog,
      grids: [...catalog.grids, ...BUILTIN_GRIDS],
      gridTiles: [...catalog.gridTiles, ...BUILTIN_GRID_TILES],
      systems: [...catalog.systems, ...BUILTIN_SYSTEMS],
    });
    expect(bom.notices).toEqual([]);
    const wrong = bomOf(
      installation(2, 2, { tilePartId: partId("opengrid-board-lite") }),
      {
        ...catalog,
        gridTiles: [...catalog.gridTiles, ...BUILTIN_GRID_TILES],
      },
    );
    expect(wrong.items).toEqual([]);
    expect(wrong.notices).toMatchObject([{ kind: "tileGridMismatch" }]);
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
    // 2 x 2 tiles of 5 x 5: four seams of 5 cells, not two seams of 10
    [10, 10, 16],
    // 14 x 9: 2 boundaries with seams of 5 and 4; 1 boundary with 5, 5, and 4
    [14, 9, 2 * (4 + 3) + (4 + 4 + 3)],
  ])("%i x %i cells give %i connectors", (x, y, count) => {
    expect(hardware(bomOf(installation(x, y)))).toEqual(
      count === 0 ? [] : [["connector", count]],
    );
  });

  test("the quantity of one seam is perSeamCell * k + offset", () => {
    const bom = bomOf(installation(10, 5), testCatalog([seamRule(2, 3)]));
    expect(hardware(bom)).toEqual([["connector", 13]]);
  });

  test("a system rule applies to the seams of its tiles", () => {
    const bom = bomOf(installation(10, 5), testCatalog([], [seamRule()]));
    expect(hardware(bom)).toEqual([["connector", 4]]);
  });

  test("custom tiles have a seam for each shared edge only", () => {
    const bom = bomOf(
      installation(4, 3, {
        splitStrategy: {
          kind: "custom",
          tileExtents: [
            um(0, 0, 56_000, 84_000),
            um(56_000, 0, 56_000, 56_000),
            um(56_000, 56_000, 56_000, 28_000),
          ],
        },
      }),
    );
    expect(tiles(bom)).toEqual([
      [2, 1, 1],
      [2, 2, 1],
      [3, 2, 1],
    ]);
    // Seams of 2, 1, and 2 cells.
    expect(hardware(bom)).toEqual([["connector", 2]]);
  });

  test("a hardware item has the item link and price", () => {
    const [item] = bomOf(installation(10, 5)).items.filter(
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
      home([drawer("a", { gridInstallations: [installation(10, 5)] })], {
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

  test("seams are not made between two installations", () => {
    const bom = calculateBom(
      home([
        drawer("a", {
          gridInstallations: [
            installation(5, 5),
            installation(5, 5, {
              id: gridInstallationId("second"),
              extent: um(140_000, 0, 140_000, 140_000),
            }),
          ],
        }),
      ]),
      testCatalog(),
      scope,
    );
    expect(tiles(bom)).toEqual([[5, 5, 2]]);
    expect(hardware(bom)).toEqual([]);
  });
});

describe("rules that are not evaluated", () => {
  test("a tile rule of a later milestone gives one notice", () => {
    const bom = bomOf(
      installation(14, 9),
      testCatalog([mountRule], [junctionRule]),
    );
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
      gridInstallations: [installation(14, 9)],
      placedParts: [catalogPart("1", "bin"), catalogPart("2", "box")],
    }),
    drawer("b", {
      gridInstallations: [installation(10, 5)],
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
