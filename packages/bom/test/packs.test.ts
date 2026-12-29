import { describe, expect, test } from "bun:test";
import { calculateBom } from "@storagemaxxing/bom/Bom";
import { summarizeBomCost } from "@storagemaxxing/bom/bomCost";
import { formatBomCsv } from "@storagemaxxing/bom/bomCsv";
import { listBomExportRows } from "@storagemaxxing/bom/bomExport";
import type { BomScope } from "@storagemaxxing/bom/BomScope";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import {
  inventoryItemId,
  packId,
  partId,
  placedPartId,
  projectId,
  spaceId,
} from "@storagemaxxing/domain/Ids";
import type { InventoryItem } from "@storagemaxxing/domain/Inventory";
import { PackSchema } from "@storagemaxxing/domain/Pack";
import type { Space } from "@storagemaxxing/domain/Planning";
import {
  baseOn,
  catalogPart,
  customPart,
  drawer,
  gridOf,
  home,
  testCatalog,
} from "./fixtures";

const pack = (
  id: string,
  contents: Readonly<Record<string, number>>,
  amountCents?: number,
) =>
  PackSchema.parse({
    id,
    name: `Pack ${id}`,
    contents: Object.entries(contents).map(([part, count]) => ({
      partId: part,
      count,
    })),
    links: [{ kind: "store", label: "Shop", url: `https://example.com/${id}` }],
    ...(amountCents === undefined
      ? {}
      : { price: { amountCents, currency: "USD", status: "known" } }),
  });

const base = testCatalog();
const catalog = {
  ...base,
  systems: base.systems.map((system) => ({
    ...system,
    packs: [
      pack("mixed", { bin: 3, box: 2 }, 1_000),
      pack("bins", { bin: 4 }, 900),
      pack("no-price", { tray: 2 }),
    ],
  })),
};

type Line = readonly [
  kind: "pack" | "part",
  id: string,
  count: number,
  owned?: "owned",
];

const inventoryOf = (lines: readonly Line[]): readonly InventoryItem[] =>
  lines.map(([kind, id, count, owned], index) => ({
    id: inventoryItemId(`item-${index}`),
    type:
      kind === "pack"
        ? { kind, packId: packId(id) }
        : { kind, partId: partId(id) },
    count,
    owned: owned !== undefined,
  }));

/** A drawer with these numbers of each part. */
const filled = (id: string, parts: Readonly<Record<string, number>>): Space =>
  drawer(id, {
    placedParts: Object.entries(parts).flatMap(([part, count]) =>
      Array.from({ length: count }, (_, i) =>
        catalogPart(`${id}-${part}-${i}`, part),
      ),
    ),
  });

const wholeProject: BomScope = {
  kind: "project",
  projectId: projectId("home"),
};

const bomOf = (
  lines: readonly Line[],
  spaces: readonly Space[],
  scope: BomScope = wholeProject,
) =>
  calculateBom(home(spaces, { inventory: inventoryOf(lines) }), catalog, scope);

/** `[kind, name, count]` of each item. */
const listOf = (...input: Parameters<typeof bomOf>) =>
  bomOf(...input).items.map(({ kind, name, count }) => [kind, name, count]);

describe("a pack to buy", () => {
  test("one pack that is partly used has its contents and unused parts", () => {
    const { items, notices } = bomOf(
      [["pack", "mixed", 1]],
      [filled("a", { bin: 1, box: 2 })],
    );
    expect(notices).toEqual([]);
    expect(items).toMatchObject([
      {
        kind: "pack",
        packId: "mixed",
        name: "Pack mixed",
        count: 1,
        price: { status: "known", unitCents: 1_000 },
        link: { source: "catalog", url: "https://example.com/mixed" },
        contents: [
          { partId: "bin", name: "Bin", count: 3, usedInScope: 1, unused: 2 },
          { partId: "box", name: "Box", count: 2, usedInScope: 2, unused: 0 },
        ],
      },
    ]);
  });

  test("two packs of one type are one item with the sum of the parts", () => {
    const spaces = [filled("a", { bin: 4 })];
    const expected = [
      { count: 2, contents: [{ count: 6, unused: 2 }, { unused: 4 }] },
    ];
    expect(bomOf([["pack", "mixed", 2]], spaces).items).toMatchObject(expected);
    expect(
      bomOf(
        [
          ["pack", "mixed", 1],
          ["pack", "mixed", 1],
        ],
        spaces,
      ).items,
    ).toMatchObject(expected);
  });

  test("the count is what the parts need, not the count of the inventory", () => {
    const lines: readonly Line[] = [["pack", "mixed", 3]];
    expect(listOf(lines, [filled("a", { bin: 3 })])).toEqual([
      ["pack", "Pack mixed", 1],
    ]);
    expect(listOf(lines, [filled("a", { tray: 1 })])).toEqual([
      ["part", "Tray", 1],
    ]);
    expect(listOf(lines, [drawer("a")])).toEqual([]);
  });

  test("the same part in two packs uses the first pack first", () => {
    const lines: readonly Line[] = [
      ["pack", "mixed", 1],
      ["pack", "bins", 1],
    ];
    expect(listOf(lines, [filled("a", { bin: 3 })])).toEqual([
      ["pack", "Pack mixed", 1],
    ]);
    expect(bomOf(lines, [filled("a", { bin: 5 })]).items).toMatchObject([
      { packId: "bins", contents: [{ usedInScope: 2, unused: 2 }] },
      {
        packId: "mixed",
        contents: [
          { usedInScope: 3, unused: 0 },
          { usedInScope: 0, unused: 2 },
        ],
      },
    ]);
  });

  test("a part to buy alone is not listed when a necessary pack has it", () => {
    expect(
      listOf(
        [
          ["pack", "mixed", 1],
          ["part", "bin", 9],
        ],
        [filled("a", { bin: 3, box: 1 })],
      ),
    ).toEqual([["pack", "Pack mixed", 1]]);
  });

  test("a part from a pack has no item for its color", () => {
    const red = createPartColor("#ff0000");
    const spaces = [
      drawer("a", {
        placedParts: [catalogPart("1", "bin", { partColor: red })],
      }),
    ];
    expect(listOf([["pack", "bins", 1]], spaces)).toEqual([
      ["pack", "Pack bins", 1],
    ]);
    expect(bomOf([["part", "bin", 1]], spaces).items).toMatchObject([
      { kind: "part", partColor: { color: "#ff0000" } },
    ]);
  });
});

describe("what the user has", () => {
  test("an owned part and an owned pack are not in the BOM", () => {
    expect(
      bomOf(
        [
          ["pack", "mixed", 1, "owned"],
          ["part", "tray", 1, "owned"],
        ],
        [filled("a", { bin: 3, tray: 1 })],
      ),
    ).toMatchObject({ items: [], notices: [] });
  });

  test("the parts that the user has are used before a pack to buy", () => {
    const lines: readonly Line[] = [
      ["pack", "bins", 2],
      ["part", "bin", 2, "owned"],
    ];
    expect(listOf(lines, [filled("a", { bin: 2 })])).toEqual([]);
    expect(bomOf(lines, [filled("a", { bin: 5 })]).items).toMatchObject([
      { count: 1, contents: [{ count: 4, usedInScope: 3, unused: 1 }] },
    ]);
  });
});

describe("parts that are not from a pack", () => {
  test("a part and a container outside the inventory keep their items", () => {
    const spaces = [
      drawer("a", {
        placedParts: [
          catalogPart("1", "bin"),
          catalogPart("2", "tray"),
          customPart("3", [10_000, 10_000, 10_000]),
        ],
      }),
    ];
    expect(listOf([["pack", "bins", 1]], spaces)).toEqual([
      ["pack", "Pack bins", 1],
      ["part", "Tray", 1],
      ["custom", "Custom container", 1],
    ]);
  });

  test("a part to buy one at a time is listed with the number in use", () => {
    expect(listOf([["part", "box", 9]], [filled("a", { box: 2 })])).toEqual([
      ["part", "Box", 2],
    ]);
  });

  test("a placed part above the count has a notice and no item", () => {
    const bom = bomOf([["pack", "bins", 1]], [filled("a", { bin: 6 })]);
    expect(bom.items).toMatchObject([
      { kind: "pack", count: 1, contents: [{ usedInScope: 4, unused: 0 }] },
    ]);
    expect(bom.notices).toEqual([
      {
        kind: "aboveInventoryCount",
        partId: partId("bin"),
        name: "Bin",
        missing: 2,
      },
    ]);
  });

  test("a pack that the catalog does not have gives a notice", () => {
    const bom = bomOf([["pack", "gone", 1]], [filled("a", { bin: 1 })]);
    expect(bom.items).toMatchObject([{ kind: "part", count: 1 }]);
    expect(bom.notices).toEqual([
      { kind: "unknownPack", packId: packId("gone") },
    ]);
  });
});

describe("one pack for more than one drawer", () => {
  const spaces = [
    filled("a", { bin: 1 }),
    filled("b", { bin: 2 }),
    filled("c", { tray: 1 }),
  ];
  const inDrawer = (id: string) =>
    bomOf([["pack", "bins", 1]], spaces, {
      kind: "space",
      spaceId: spaceId(id),
    });

  test("each drawer has the complete pack and the parts that it uses", () => {
    const itemWith = (usedInScope: number) => [
      { kind: "pack", count: 1, contents: [{ usedInScope, unused: 1 }] },
    ];
    expect(inDrawer("a").items).toMatchObject(itemWith(1));
    expect(inDrawer("b").items).toMatchObject(itemWith(2));
    expect(bomOf([["pack", "bins", 1]], spaces).items[0]).toMatchObject(
      itemWith(3)[0],
    );
  });

  test("a drawer that uses no part of the pack does not have it", () => {
    expect(inDrawer("c").items).toMatchObject([{ kind: "part", name: "Tray" }]);
  });
});

describe("cost and export of a pack", () => {
  test("the cost is the complete pack, also when most parts are unused", () => {
    // The one bin costs 125 cents alone. The pack costs 900.
    const summary = summarizeBomCost(
      bomOf(
        [
          ["pack", "bins", 1],
          ["pack", "no-price", 1],
        ],
        [filled("a", { bin: 1, tray: 1 })],
      ),
    );
    expect(summary).toMatchObject({
      totals: [{ knownCents: 900, estimatedCents: 0 }],
      unknownItemCount: 1,
      unknownPieceCount: 1,
    });
  });

  test("the contents are rows without a price below the pack", () => {
    const rows = listBomExportRows(
      bomOf([["pack", "mixed", 1]], [filled("a", { bin: 4 })]),
    );
    expect(rows).toMatchObject([
      { category: "pack", name: "Pack mixed", count: "1", totalPrice: "10.00" },
      {
        category: "packContent",
        partId: "bin",
        count: "3",
        usedInScope: "3",
        unused: "0",
        totalPrice: "",
      },
      { category: "packContent", partId: "box", usedInScope: "0", unused: "2" },
      {
        category: "notice",
        name: "More are placed than the inventory has: 1 x Bin",
      },
    ]);
    expect(formatBomCsv(rows).split("\r\n")).toHaveLength(6);
  });
});

describe("a base in the inventory", () => {
  const withBase = (id: string) =>
    drawer(id, {
      grids: [gridOf(10, 5, { base: baseOn({ id: placedPartId(id) }) })],
    });
  const spaces = [withBase("a"), withBase("b")];
  const connectors = ["hardware", "Connector", 8];

  test("has plates only when the user buys it", () => {
    expect(listOf([["part", "plate", 2]], spaces)).toEqual([
      ["plate", "Baseplate", 4],
      connectors,
    ]);
    expect(
      listOf(
        [
          ["part", "plate", 1, "owned"],
          ["part", "plate", 1],
        ],
        spaces,
      ),
    ).toEqual([["plate", "Baseplate", 2], connectors]);
    expect(listOf([["part", "plate", 2, "owned"]], spaces)).toEqual([
      connectors,
    ]);
  });

  test("above the count has a notice and no plates", () => {
    const { items, notices } = bomOf([["part", "plate", 1]], spaces);
    expect(items).toMatchObject([
      { kind: "plate", count: 2 },
      { kind: "hardware" },
    ]);
    expect(notices).toMatchObject([
      { kind: "aboveInventoryCount", partId: "plate", missing: 1 },
    ]);
  });
});
