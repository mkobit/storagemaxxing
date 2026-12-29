import { describe, expect, test } from "bun:test";
import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import {
  inventoryItemId,
  partId,
  projectId,
  spaceId,
  zoneId,
  type PartId,
} from "@storagemaxxing/domain/Ids";
import {
  importedPackId,
  importedPartId,
} from "@storagemaxxing/domain/ImportedSystem";
import type { InventoryItem } from "@storagemaxxing/domain/Inventory";
import type { Project } from "@storagemaxxing/domain/Project";
import { spaceScope, zoneScope } from "@storagemaxxing/domain/Scope";
import { drawerBins, importedSystemOf } from "@storagemaxxing/domain/testing";
import { compareSystems } from "../src/Compare";
import { fillScope, fillSpace, layoutEffects } from "../src/Fill";
import type { FillCatalog } from "../src/FillInput";
import { partUsage } from "../src/PartUsage";
import {
  atLeast,
  CATALOG,
  chest,
  DRAWER,
  only,
  REAL_DRAWER,
  rectMm,
  rule,
  userPart,
  type DrawerOptions,
} from "./fixtures";

const HOME = { kind: "project", projectId: projectId("home") } as const;

const bin = (name: string): PartId => importedPartId(drawerBins.id, name);
const BIG = bin("9x6");

const packs = (count: number): InventoryItem => ({
  id: inventoryItemId("packs"),
  type: { kind: "pack", packId: importedPackId(drawerBins.id, "25") },
  count,
  owned: false,
});

const single = (partId: PartId, count: number): InventoryItem => ({
  id: inventoryItemId(`single-${partId}`),
  type: { kind: "part", partId },
  count,
  owned: true,
});

/** Three real drawers that permit only the drawer bins. */
const withBins = (
  inventory: readonly InventoryItem[],
  change: Partial<DrawerOptions> = {},
): Project => ({
  ...chest({
    ...REAL_DRAWER,
    drawers: 3,
    ...change,
    rules: [only(drawerBins.id), ...(change.rules ?? [])],
  }),
  importedSystems: [drawerBins],
  inventory,
});

const fillAll = (project: Project): Project => {
  const catalog = projectCatalog(project, CATALOG);
  const { spaces } = fillScope(project, HOME, catalog, { idSeed: "s" });
  return {
    ...project,
    spaces: project.spaces.map((space, index) => ({
      ...space,
      layout: {
        ...space.layout,
        placedParts: spaces[index].placedParts,
        grids: spaces[index].grids,
      },
    })),
  };
};

const usage = (project: Project) =>
  partUsage(project, projectCatalog(project, CATALOG));

const usageOf = (project: Project, partId: PartId) =>
  usage(project).find((item) => item.partId === partId);

const effects = (project: Project) =>
  layoutEffects(
    project,
    project.spaces.map((space) => space.id),
    projectCatalog(project, CATALOG),
  );

const total = (project: Project): number =>
  project.spaces.reduce((sum, s) => sum + s.layout.placedParts.length, 0);

describe("packs of 25 bins in three drawers", () => {
  const strip = rectMm(REAL_DRAWER.width - 1, 0, 1, REAL_DRAWER.depth);

  test.each([
    ["1 pack", 1, [], 25],
    ["2 packs", 2, [], 50],
    ["2 packs, with a blocked strip of 1 mm", 2, [[strip]], 35],
  ] as const)("%s", (_name, count, limits, placed) => {
    const project = fillAll(withBins([packs(count)], { limits }));
    expect(total(project)).toBe(placed);
    const counts = usage(project);
    expect(counts.map((item) => item.count)).toEqual(
      [3, 6, 8, 8].map((each) => each * count),
    );
    expect(counts.filter((item) => item.used > item.count)).toEqual([]);
    expect(counts.reduce((sum, item) => sum + item.left, 0)).toBe(
      25 * count - placed,
    );
    expect(counts.map((item) => item.leftOverReason)).toEqual(
      counts.map((item) => (item.left === 0 ? null : "no-space")),
    );
  });
});

describe("the count of a part", () => {
  test("limits only the parts in the inventory", () => {
    const project = fillAll(withBins([single(BIG, 2)]));
    expect(usage(project)).toMatchObject([{ partId: BIG, used: 2, left: 0 }]);
    expect(total(project)).toBeGreaterThan(25);
  });

  test("includes the parts of the user and of the other drawers", () => {
    const project = withBins([single(BIG, 3)], {
      placedParts: [userPart("mine", BIG, 0, 0)],
    });
    const second = fillSpace(
      project,
      spaceId("drawer-2"),
      projectCatalog(project, CATALOG),
      { idSeed: "s" },
    );
    expect(
      second?.placedParts.filter(
        (item) => item.kind === "catalog" && item.partId === BIG,
      ),
    ).toHaveLength(2);
    expect(usageOf(fillAll(project), BIG)?.used).toBe(3);
  });

  test("goes down: automatic parts go first, and the user parts stay", () => {
    const mine = [
      userPart("a", BIG, 0, 0),
      userPart("b", BIG, 0, 160),
      userPart("c", BIG, 240, 0),
    ];
    const filled = fillAll(withBins([single(BIG, 5)], { placedParts: mine }));
    expect(usageOf(filled, BIG)?.used).toBe(5);
    const lower = (count: number) =>
      fillAll({ ...filled, inventory: [single(BIG, count)] });
    expect(usageOf(lower(4), BIG)).toMatchObject({ used: 4, missing: 0 });

    const low = lower(2);
    expect(usageOf(low, BIG)).toMatchObject({
      used: 3,
      missing: 1,
      left: 0,
      leftOverReason: null,
    });
    expect(low.spaces[0].layout.placedParts.slice(0, 3)).toEqual(mine);
    expect(effects(low)).toEqual([
      {
        status: "violated",
        reason: "above-inventory-count",
        target: { kind: "inventory", partId: BIG },
        placedPartIds: mine.map((item) => item.id),
      },
    ]);
  });
});

describe("keep at least with an inventory", () => {
  const third = spaceId("drawer-3");

  test("does not go above the count, and is then not met", () => {
    const project = fillAll(
      withBins([single(BIG, 3)], { rules: [atLeast(5, BIG)] }),
    );
    expect(usageOf(project, BIG)?.used).toBe(3);
    expect(effects(project)).toMatchObject([{ reason: "count-not-met" }]);
  });

  test("gets the last bins, before the mix of an earlier drawer", () => {
    const project = fillAll(
      withBins([single(BIG, 2)], {
        rules: [atLeast(2, BIG, spaceScope(third))],
      }),
    );
    expect(usageOf(project, BIG)?.spaces).toEqual([
      { spaceId: third, used: 2 },
    ]);
    expect(effects(project)).toEqual([]);
  });

  test("gets the last bin, before the mix of an earlier zone", () => {
    const project = fillAll(
      withBins([single(BIG, 1)], {
        drawers: 1,
        zones: [rectMm(0, 0, 300, 400), rectMm(300, 0, 300, 400)],
        rules: [atLeast(1, BIG, zoneScope(DRAWER, zoneId("zone-1")))],
      }),
    );
    expect(effects(project)).toEqual([]);
  });

  test("gives each drawer its count, and the third drawer a larger total", () => {
    const project = fillAll(
      withBins([single(BIG, 4)], {
        rules: [
          rule("each", {
            kind: "keepAtLeast",
            partId: BIG,
            count: 1,
            per: "space",
          }),
          atLeast(2, BIG, spaceScope(third)),
        ],
      }),
    );
    expect(usageOf(project, BIG)?.spaces.map((item) => item.used)).toEqual([
      1, 1, 2,
    ]);
    expect(effects(project)).toEqual([]);
  });

  test("does not hold bins that the rule cannot use", () => {
    const project = fillAll(
      withBins([single(BIG, 2)], {
        rules: [
          { ...only("schaller"), scope: spaceScope(third) },
          atLeast(2, BIG, spaceScope(third)),
        ],
      }),
    );
    expect(usageOf(project, BIG)?.left).toBe(0);
  });
});

describe("the reason for a left-over part", () => {
  const odd = importedSystemOf({
    key: "odd",
    parts: { tall: [3, 3, 7], wide: [30, 3, 1], small: [3, 3, 1] },
  });
  const project = (change: Partial<DrawerOptions> = {}): Project => ({
    ...chest({ ...REAL_DRAWER, rules: [only(odd.id)], ...change }),
    importedSystems: [odd],
    inventory: odd.parts.map((part) => single(part.id, 1)),
  });
  const low = rectMm(0, 0, REAL_DRAWER.width, REAL_DRAWER.depth);

  test.each([
    ["the size", fillAll(project()), ["too-high", "no-space", null]],
    [
      "a height limit of the full drawer",
      fillAll(project({ limits: [[low, 20]] })),
      ["too-high", "no-space", "too-high"],
    ],
    [
      "a rule that excludes the system",
      fillAll(project({ rules: [only("schaller")] })),
      ["excluded-by-rule", "excluded-by-rule", "excluded-by-rule"],
    ],
    [
      "a zone to leave open",
      fillAll(
        project({
          zones: [low],
          rules: [
            only(odd.id),
            rule(
              "open",
              { kind: "leaveOpen" },
              zoneScope(DRAWER, zoneId("zone-0")),
            ),
          ],
        }),
      ),
      ["excluded-by-rule", "excluded-by-rule", "excluded-by-rule"],
    ],
    [
      "a free place without a fill",
      project(),
      ["too-high", "no-space", "not-filled"],
    ],
  ])("is %s", (_name, value, expected) => {
    expect(usage(value).map((item) => String(item.leftOverReason))).toEqual(
      expected.map(String),
    );
  });
});

describe("the reason for a left-over base", () => {
  const THIN = partId("gridfinity-baseplate-thin");
  const BOX = partId("gridfinity-1x1x1");
  const project = (change: Partial<DrawerOptions> = {}): Project => ({
    ...chest({ width: 126, depth: 84, rules: [only("gridfinity")], ...change }),
    inventory: [single(THIN, 2)],
  });

  test.each([
    ["a second base has no place", fillAll(project()), 1, "no-space"],
    ["no fill used it", project(), 0, "not-filled"],
    [
      "no zone permits the parts on it",
      fillAll(project({ rules: [only("schaller")] })),
      0,
      "excluded-by-rule",
    ],
    ["the space is too low", project({ height: 5 }), 0, "too-high"],
  ])("%s", (_name, value, used, leftOverReason) => {
    expect(usage(value)).toMatchObject([
      { partId: THIN, used, left: 2 - used, leftOverReason },
    ]);
  });

  /** The catalog, but a box can sit only on a base. */
  const strict: FillCatalog = {
    ...CATALOG,
    parts: CATALOG.parts.map((part) =>
      part.kind === "container" && part.id === BOX
        ? {
            ...part,
            mounts: part.mounts.filter((mount) => mount.kind === "base"),
          }
        : part,
    ),
  };

  test("a part that needs a base has no base", () => {
    const catalog = {
      ...strict,
      parts: strict.parts.filter(
        (part) => part.id === BOX || part.kind === "base",
      ),
    };
    const value = {
      ...project(),
      inventory: [single(THIN, 0), single(BOX, 3)],
    };
    const { spaces } = fillScope(value, HOME, catalog, { idSeed: "s" });
    expect(spaces[0].placedParts).toEqual([]);
    expect(
      partUsage(value, catalog).map((item) => item.leftOverReason),
    ).toEqual([null, "no-base"]);
  });

  test("a rule on a later drawer gets the only base for such a part", () => {
    const last = spaceId("drawer-2");
    const value = {
      ...project({
        drawers: 2,
        rules: [only("gridfinity"), atLeast(1, BOX, spaceScope(last))],
      }),
      inventory: [single(THIN, 1)],
    };
    const { spaces, effects } = fillScope(value, HOME, strict, { idSeed: "s" });
    expect(effects).toEqual([]);
    expect(spaces.map(({ grids }) => grids[0].base?.partId)).toEqual([
      undefined,
      THIN,
    ]);
    expect(spaces[0].placedParts.length).toBeGreaterThan(0);
  });
});

test("compares systems with the same limits, and keeps the plan", () => {
  const project = fillAll(withBins([packs(1)]));
  const copy = structuredClone(project);
  const catalog = projectCatalog(project, CATALOG);
  const rows = compareSystems(project, HOME, catalog, { idSeed: "c" });
  const countOf = (id: string) =>
    rows.find((row) => row.systemId === id)?.partCount;
  expect(countOf(drawerBins.id)).toBe(25);
  expect(countOf("schaller")).toBeGreaterThan(25);
  expect(project).toEqual(copy);
});
