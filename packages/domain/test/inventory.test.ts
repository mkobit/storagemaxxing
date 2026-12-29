import { describe, expect, test } from "bun:test";
import { createPartColor } from "../src/Colors";
import { inventoryItemId, packId, partId, spaceId, systemId } from "../src/Ids";
import { importedPackId, importedPartId } from "../src/ImportedSystem";
import {
  InventoryItemSchema,
  type InventoryItem,
  type InventoryType,
} from "../src/Inventory";
import { LayoutGridSchema } from "../src/LayoutGrid";
import { listPartCounts } from "../src/PartCounts";
import { placedPartLook } from "../src/PartLook";
import type { PlacedPart } from "../src/PlacedPart";
import type { Project } from "../src/Project";
import {
  applyProjectSlice,
  diffProjects,
  ProjectSliceSchema,
} from "../src/ProjectSlice";
import { validateProject } from "../src/ProjectValidation";
import { projectScope } from "../src/Scope";
import type { System } from "../src/System";
import { drawerBins, importedSystemOf } from "../src/testing";
import { drawer, home, part, rule } from "./fixtures";

const boxes = importedSystemOf({
  key: "boxes",
  parts: { small: [2, 2, 2], large: [4, 4, 2] },
  packs: { mixed: { small: 4, large: 1 } },
});
const SMALL = importedPartId(boxes.id, "small");
const LARGE = importedPartId(boxes.id, "large");
const NINE = importedPartId(drawerBins.id, "9x6");
const THREE = importedPartId(drawerBins.id, "3x3");
const MIXED = importedPackId(boxes.id, "mixed");
const PACK_25 = importedPackId(drawerBins.id, "25");

const item = (
  id: string,
  type: InventoryType,
  count: number,
  owned = false,
): InventoryItem => ({ id: inventoryItemId(id), type, count, owned });

const packs = (id: string, pack: typeof MIXED, count: number) =>
  item(id, { kind: "pack", packId: pack }, count);

const single = (id: string, name: typeof SMALL, count: number) =>
  item(id, { kind: "part", partId: name }, count, true);

const placed = (id: string, name: typeof SMALL): PlacedPart => ({
  ...part(id),
  kind: "catalog",
  partId: name,
});

const drawerWith = (id: string, placedParts: readonly PlacedPart[]) => ({
  ...drawer(id),
  layout: { ...drawer(id).layout, placedParts },
});

const project = (
  inventory: readonly InventoryItem[],
  change: Partial<Project> = {},
): Project => ({
  ...home(),
  importedSystems: [drawerBins, boxes],
  inventory,
  ...change,
});

const counts = (value: Project, systems: readonly System[] = []) =>
  Object.fromEntries(
    listPartCounts(value, systems).map((one) => [one.partId, one.count]),
  );

describe("the limit of a part", () => {
  test("is the content of its packs, times the count of the item", () => {
    expect(counts(project([packs("i", PACK_25, 2)]))).toMatchObject({
      [NINE]: 6,
      [THREE]: 16,
    });
  });

  test("is separate for two different packs", () => {
    expect(
      counts(project([packs("i", PACK_25, 1), packs("j", MIXED, 1)])),
    ).toMatchObject({ [NINE]: 3, [THREE]: 8, [SMALL]: 4, [LARGE]: 1 });
  });

  test("is the sum over the packs and the single parts, also when one is owned", () => {
    expect(
      counts(project([packs("i", MIXED, 2), single("j", SMALL, 3)])),
    ).toEqual({ [SMALL]: 11, [LARGE]: 2 });
  });

  test("does not exist without an item, and can be zero with one", () => {
    expect(listPartCounts(project([]), [])).toEqual([]);
    expect(counts(project([single("i", SMALL, 0)]))).toEqual({ [SMALL]: 0 });
  });

  test("comes also from a built-in pack", () => {
    const builtIn: System = {
      ...boxes,
      id: systemId("shop"),
      packs: [
        {
          id: packId("shop-pack"),
          name: "Shop pack",
          contents: [{ partId: partId("bin-1x1"), count: 5 }],
          links: [],
        },
      ],
    };
    const value = project([
      item("i", { kind: "pack", packId: packId("shop-pack") }, 2),
      packs("j", MIXED, 1),
    ]);
    expect(counts(value, [builtIn])).toEqual({
      [partId("bin-1x1")]: 10,
      [SMALL]: 4,
      [LARGE]: 1,
    });
  });
});

describe("the used and left number", () => {
  const spaces = [
    drawerWith("a", [
      placed("1", SMALL),
      { ...placed("2", SMALL), origin: "user" },
    ]),
    drawerWith("b", []),
    drawerWith("c", [placed("3", SMALL), placed("4", LARGE)]),
  ];

  test("count the parts of the user and of fill in all spaces", () => {
    const value = project([packs("i", MIXED, 1)], { spaces });
    expect(listPartCounts(value, [])).toEqual([
      {
        partId: SMALL,
        count: 4,
        used: 3,
        left: 1,
        missing: 0,
        spaces: [
          { spaceId: spaceId("a"), used: 2 },
          { spaceId: spaceId("c"), used: 1 },
        ],
      },
      {
        partId: LARGE,
        count: 1,
        used: 1,
        left: 0,
        missing: 0,
        spaces: [{ spaceId: spaceId("c"), used: 1 }],
      },
    ]);
  });

  test("count one base as one part", () => {
    const [first] = spaces;
    const withBase = {
      ...first,
      layout: {
        ...first.layout,
        grids: [
          LayoutGridSchema.parse({
            id: "grid",
            origin: "auto",
            gridId: "cells",
            position: { x: 0, y: 0 },
            rotation: 0,
            cells: [{ x: 0, y: 0, columns: 8, rows: 8 }],
            base: {
              id: "base",
              partId: "board",
              largestPlate: { x: 4, y: 4 },
            },
          }),
        ],
      },
    };
    const value = project([single("i", partId("board"), 2)], {
      spaces: [withBase],
    });
    expect(listPartCounts(value, [])).toMatchObject([{ used: 1, left: 1 }]);
  });

  test("say how many are missing when more are placed than the count", () => {
    expect(
      listPartCounts(project([single("i", SMALL, 1)], { spaces }), []),
    ).toMatchObject([{ count: 1, used: 3, left: 0, missing: 2 }]);
  });
});

describe("an inventory item", () => {
  test.each([-1, 1.5, 10_001, Number.NaN])("refuses the count %p", (count) => {
    expect(
      InventoryItemSchema.safeParse({ ...single("i", SMALL, 1), count })
        .success,
    ).toBe(false);
  });
});

describe("the look of a type", () => {
  const black = createPartColor("#000000", "Black");
  const red = createPartColor("#ff0000", "Shop red");
  const looks = { [SMALL]: { label: "Screws", partColor: black } };

  test("applies to each placed part, which can replace each item", () => {
    expect(placedPartLook(placed("1", SMALL), looks)).toEqual({
      label: "Screws",
      partColor: black,
    });
    expect(
      placedPartLook({ ...placed("1", SMALL), partColor: red }, looks),
    ).toEqual({ label: "Screws", partColor: red });
    expect(
      placedPartLook({ ...placed("1", SMALL), label: "Nails" }, looks),
    ).toEqual({ label: "Nails", partColor: black });
    expect(placedPartLook(placed("1", LARGE), looks)).toEqual({});
  });
});

describe("a project with an inventory", () => {
  const full = project([packs("i", PACK_25, 1), single("j", SMALL, 6)], {
    partLooks: { [SMALL]: { label: "Screws" } },
  });
  const [i, j] = full.inventory;

  test.each<readonly [string, Project]>([
    ["items and systems added", home()],
    ["an item changed", { ...full, inventory: [{ ...i, count: 2 }, j] }],
    ["an item removed", { ...full, inventory: [j] }],
    ["the items in another order", { ...full, inventory: [j, i] }],
    ["a system removed", { ...full, importedSystems: [boxes] }],
    [
      "a system changed",
      { ...full, importedSystems: [{ ...drawerBins, name: "New" }, boxes] },
    ],
    ["a look removed", { ...full, partLooks: {} }],
    ["a look changed", { ...full, partLooks: { [SMALL]: { label: "A" } } }],
  ])("has an exact delta: %s", (_name, other) => {
    const { before, after } = diffProjects(other, full);
    expect(applyProjectSlice(other, after)).toEqual(full);
    expect(applyProjectSlice(full, before)).toEqual(other);
    expect(ProjectSliceSchema.parse(before)).toEqual(before);
    expect(ProjectSliceSchema.parse(after)).toEqual(after);
  });

  test("is consistent when each imported ID exists", () => {
    const [a, ...rest] = full.spaces;
    expect(
      validateProject({
        ...full,
        spaces: [{ ...a, ...drawerWith("a", [placed("1", SMALL)]) }, ...rest],
        rules: [
          rule("r", projectScope(full.id), {
            kind: "allowedSystems",
            systemIds: [boxes.id, systemId("gridfinity")],
          }),
        ],
      }),
    ).toEqual([]);
  });

  test("reports each use of an imported system that is not there", () => {
    const [, ...rest] = full.spaces;
    expect(
      validateProject({
        ...full,
        importedSystems: [],
        spaces: [drawerWith("a", [placed("1", SMALL)]), ...rest],
        rules: [
          rule("r", projectScope(full.id), {
            kind: "keepAtLeast",
            partId: SMALL,
            count: 1,
            per: "total",
          }),
          rule("s", projectScope(full.id), {
            kind: "allowedSystems",
            systemIds: [boxes.id],
          }),
        ],
      }),
    ).toEqual<unknown>(
      [
        ["placedPart", "1", SMALL],
        ["rule", "r", SMALL],
        ["rule", "s", boxes.id],
        ["inventoryItem", "i", PACK_25],
        ["inventoryItem", "j", SMALL],
      ].map(([entity, id, importedId]) => ({
        kind: "missing-import",
        entity,
        id,
        importedId,
      })),
    );
  });

  test("reports two items or two systems with one ID", () => {
    expect(
      validateProject({
        ...full,
        inventory: [i, { ...j, id: i.id }],
        importedSystems: [drawerBins, boxes, boxes],
      }),
    ).toEqual<unknown>([
      { kind: "duplicate-id", entity: "importedSystem", id: boxes.id },
      { kind: "duplicate-id", entity: "inventoryItem", id: i.id },
    ]);
  });
});
