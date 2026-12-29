import { describe, expect, test } from "bun:test";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import {
  inventoryItemId,
  packId,
  partId,
  placedPartId,
  type PartId,
} from "@storagemaxxing/domain/Ids";
import {
  importedPackId,
  importedPartId,
} from "@storagemaxxing/domain/ImportedSystem";
import type { InventoryType } from "@storagemaxxing/domain/Inventory";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import { spaceScope } from "@storagemaxxing/domain/Scope";
import { drawerBins, importedSystemOf } from "@storagemaxxing/domain/testing";
import { inchesToUm, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { redo, undo } from "../src/navigateHistory";
import type { NavigationResult, Plan } from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  at,
  atLeast,
  autoParts,
  B,
  C,
  chest,
  context,
  drawer,
  filled,
  HOME,
  part,
  partOf,
  partsOf,
  placed,
  planOf,
  rule,
  run,
  systems,
  VIEW,
} from "./fixtures";

const boxes = importedSystemOf({
  key: "boxes",
  parts: { small: [1, 1, 1], large: [2, 1, 1] },
  packs: { mixed: { small: 25, large: 2 } },
});
const SMALL = importedPartId(boxes.id, "small");
const LARGE = importedPartId(boxes.id, "large");
const MIXED: InventoryType = {
  kind: "pack",
  packId: importedPackId(boxes.id, "mixed"),
};
const PACK_25: InventoryType = {
  kind: "pack",
  packId: importedPackId(drawerBins.id, "25"),
};
const ONLY_GRIDFINITY = [rule("systems", systems("gridfinity"))];

const moved = (result: NavigationResult): Plan => {
  if (!result.ok) throw new Error(result.reason);
  return result.plan;
};

const refusal = (plan: Plan, command: PlanCommand) =>
  applyCommand(plan, command, context(70));

const addItem = (type: InventoryType, count = 1, owned = false) =>
  ({ kind: "addInventoryItem", type, count, owned }) as const;

const addPart = (name: PartId, spaceId = A) =>
  ({
    kind: "addPart",
    spaceId,
    part: { kind: "catalog", partId: name },
    position: at(0, 0),
  }) as const;

const countOf = ({ project }: Plan, name: PartId) =>
  listPartCounts(project, VIEW.catalog.systems).find(
    (item) => item.partId === name,
  );

/** `count` small boxes of the user in the first drawer. */
const smallBoxes = (count: number, start = 0): readonly PlacedPart[] =>
  Array.from({ length: count }, (_, i) =>
    placed(`box-${start + i}`, SMALL, 0, 0),
  );

const withBoxes = (
  first: readonly PlacedPart[] = [],
  second: readonly PlacedPart[] = [],
  change: Partial<Project> = {},
): Plan =>
  planOf({
    ...chest([drawer("a", first), drawer("b", second)], ONLY_GRIDFINITY),
    importedSystems: [boxes],
    ...change,
  });

/** One event, and an undo and a redo that are exact. */
const expectOneEvent = (before: Plan, command: PlanCommand): Plan => {
  const { plan, event } = run(before, command);
  expect(plan.history.events).toEqual([...before.history.events, event]);
  expect(event.command).toBe(command.kind);
  const undone = moved(undo(plan, VIEW));
  expect(undone.project).toStrictEqual(before.project);
  expect(moved(redo(undone, VIEW))).toStrictEqual(plan);
  return plan;
};

describe("inventory commands", () => {
  test("import two products, and add, change, and remove their items", () => {
    const steps: readonly PlanCommand[] = [
      { kind: "addImportedSystem", system: drawerBins },
      { kind: "addImportedSystem", system: boxes },
      addItem(PACK_25, 2),
      addItem(MIXED),
      addItem({ kind: "part", partId: SMALL }, 6, true),
    ];
    const plan = steps.reduce(
      expectOneEvent,
      planOf(chest([drawer("a")], ONLY_GRIDFINITY)),
    );
    expect(plan.project.inventory).toMatchObject([
      { type: PACK_25, count: 2, owned: false },
      { type: MIXED, count: 1, owned: false },
      { type: { kind: "part", partId: SMALL }, count: 6, owned: true },
    ]);
    const ids = plan.project.inventory.map((item) => item.id);
    expect(new Set(ids).size).toBe(3);
    expect(countOf(plan, importedPartId(drawerBins.id, "3x3"))?.count).toBe(16);
    expect(countOf(plan, SMALL)?.count).toBe(31);

    const changed = expectOneEvent(plan, {
      kind: "changeInventoryItem",
      inventoryItemId: ids[1],
      count: 2,
      owned: true,
    });
    expect(changed.project.inventory[1]).toEqual({
      id: ids[1],
      type: MIXED,
      count: 2,
      owned: true,
    });
    const removed = expectOneEvent(changed, {
      kind: "removeInventoryItem",
      inventoryItemId: ids[2],
    });
    expect(countOf(removed, SMALL)?.count).toBe(50);
  });

  test("accept a built-in part", () => {
    const type = { kind: "part", partId: partId("schaller-1x1x2") } as const;
    const plan = expectOneEvent(withBoxes(), addItem(type, 6, true));
    expect(countOf(plan, type.partId)).toMatchObject({ count: 6, left: 6 });
  });

  const withItem = run(withBoxes(), addItem(MIXED)).plan;
  const [item] = withItem.project.inventory;

  test.each<readonly [string, PlanCommand, object]>([
    [
      "an unknown part",
      addItem({ kind: "part", partId: partId("nope") }),
      { reason: "unknown-part", partId: "nope" },
    ],
    [
      "an unknown pack",
      addItem({ kind: "pack", packId: packId("nope") }),
      { reason: "unknown-pack", packId: "nope" },
    ],
    [
      "the same values",
      { kind: "changeInventoryItem", inventoryItemId: item.id, count: 1 },
      { reason: "no-change" },
    ],
    ["a negative count", addItem(MIXED, -1), { reason: "invalid-command" }],
  ])("refuse %s", (_name, command, expected) => {
    expect(refusal(withItem, command)).toMatchObject({
      ok: false,
      ...expected,
    });
  });

  test("refuse an item that is not there", () => {
    const id = item.id;
    const expected = {
      ok: false,
      reason: "unknown-target",
      entity: "inventoryItem",
      id,
    };
    expect(
      refusal(withBoxes(), {
        kind: "removeInventoryItem",
        inventoryItemId: id,
      }),
    ).toEqual<unknown>(expected);
    expect(
      refusal(withBoxes(), {
        kind: "changeInventoryItem",
        inventoryItemId: id,
        count: 3,
      }),
    ).toEqual<unknown>(expected);
  });
});

describe("the count of a part", () => {
  const above = (count: number, needed: number, name = SMALL) => ({
    ok: false,
    reason: "above-inventory-count",
    parts: [{ partId: name, count, needed }],
  });

  test("permits bin 25 of a pack of 25 and refuses bin 26, in all drawers", () => {
    const start = run(
      withBoxes(smallBoxes(20), smallBoxes(4, 20)),
      addItem(MIXED),
    ).plan;
    const full = run(start, addPart(SMALL)).plan;
    expect(countOf(full, SMALL)).toMatchObject({ used: 25, left: 0 });
    expect(refusal(full, addPart(SMALL))).toEqual<unknown>(above(25, 26));
    expect(refusal(full, addPart(SMALL, B))).toEqual<unknown>(above(25, 26));
    // A different part of the same pack has its own count.
    expect(refusal(full, addPart(LARGE)).ok).toBe(true);
  });

  test("permits more after the user has more, or removes one", () => {
    const start = run(withBoxes(smallBoxes(25)), addItem(MIXED)).plan;
    const more = run(
      start,
      addItem({ kind: "part", partId: SMALL }, 1, true),
    ).plan;
    expect(refusal(more, addPart(SMALL)).ok).toBe(true);
    const fewer = run(start, {
      kind: "removePart",
      placedPartId: placedPartId("box-3"),
    }).plan;
    expect(refusal(fewer, addPart(SMALL)).ok).toBe(true);
  });

  test("does not limit a part without an item", () => {
    expect(refusal(withBoxes(smallBoxes(40)), addPart(SMALL)).ok).toBe(true);
    const limited = run(
      withBoxes(smallBoxes(40)),
      addItem({ kind: "part", partId: LARGE }),
    ).plan;
    expect(refusal(limited, addPart(SMALL)).ok).toBe(true);
  });

  test("refuses a swap that goes above it", () => {
    const start = run(
      withBoxes([placed("x", LARGE, 0, 0)], smallBoxes(25)),
      addItem(MIXED),
    ).plan;
    const swap = (name: string): PlanCommand => ({
      kind: "swapPart",
      placedPartId: placedPartId("x"),
      part: part(name),
    });
    expect(refusal(start, swap(SMALL))).toEqual<unknown>(above(25, 26));
    expect(refusal(start, swap("schaller-1x1x2")).ok).toBe(true);
  });

  test("refuses a copied layout that goes above it", () => {
    const type = { kind: "part", partId: SMALL } as const;
    const start = run(
      planOf({
        ...chest(
          [
            drawer("a", smallBoxes(3)),
            drawer("b", smallBoxes(3, 3)),
            drawer("c"),
          ],
          ONLY_GRIDFINITY,
        ),
        importedSystems: [boxes],
      }),
      addItem(type, 6),
    ).plan;
    const copyTo = (...toSpaceIds: readonly (typeof A)[]): PlanCommand => ({
      kind: "copyLayout",
      fromSpaceId: A,
      toSpaceIds,
    });
    expect(refusal(start, copyTo(C))).toEqual<unknown>(above(6, 9));
    // The copy replaces the three boxes of this drawer.
    expect(refusal(start, copyTo(B)).ok).toBe(true);
  });

  test("names each part that a copied layout has too many of", () => {
    const start = run(
      withBoxes([
        ...smallBoxes(13),
        placed("x", LARGE, 0, 0),
        placed("y", LARGE, 0, 0),
      ]),
      addItem(MIXED),
    ).plan;
    expect(
      refusal(start, { kind: "copyLayout", fromSpaceId: A, toSpaceIds: [B] }),
    ).toEqual<unknown>({
      ok: false,
      reason: "above-inventory-count",
      parts: [
        { partId: SMALL, count: 25, needed: 26 },
        { partId: LARGE, count: 2, needed: 4 },
      ],
    });
  });

  test("can go below what is placed: the parts stay, and it is not met", () => {
    const type = { kind: "part", partId: SMALL } as const;
    const start = run(withBoxes(smallBoxes(22)), addItem(type, 25)).plan;
    const [item] = start.project.inventory;
    const lowered = expectOneEvent(start, {
      kind: "changeInventoryItem",
      inventoryItemId: item.id,
      count: 20,
    });
    expect(partsOf(lowered, "a")).toEqual(partsOf(start, "a"));
    expect(countOf(lowered, SMALL)).toMatchObject({
      count: 20,
      used: 22,
      left: 0,
      missing: 2,
    });
    expect(refusal(lowered, addPart(SMALL))).toEqual<unknown>(above(20, 23));
    // The user can still change the parts that are there.
    expect(
      refusal(lowered, {
        kind: "movePart",
        placedPartId: placedPartId("box-0"),
        position: at(30, 0),
        spaceId: B,
      }).ok,
    ).toBe(true);
    expect(
      refusal(lowered, {
        kind: "removePart",
        placedPartId: placedPartId("box-0"),
      }).ok,
    ).toBe(true);
  });

  test("goes away with the last item of the part, and the parts stay", () => {
    const start = run(withBoxes(smallBoxes(25)), addItem(MIXED)).plan;
    const [item] = start.project.inventory;
    const removed = expectOneEvent(start, {
      kind: "removeInventoryItem",
      inventoryItemId: item.id,
    });
    expect(partsOf(removed, "a")).toEqual(partsOf(start, "a"));
    expect(countOf(removed, SMALL)).toBeUndefined();
    expect(refusal(removed, addPart(SMALL)).ok).toBe(true);
  });
});

describe("the count and the automatic parts", () => {
  const boxesIn = (plan: Plan, id: string) =>
    partsOf(plan, id).filter(
      (item) => item.kind === "catalog" && item.partId === SMALL,
    );
  /** A drawer has room for 12 small boxes. Drawer C has only Gridfinity. */
  const withCount = (count: number, first: readonly PlacedPart[] = []) =>
    filled({
      ...chest(
        [drawer("a", first), drawer("b"), drawer("c")],
        [
          rule("boxes", systems(boxes.id)),
          rule("bins", systems("gridfinity"), spaceScope(C)),
        ],
      ),
      importedSystems: [boxes],
      inventory: [[SMALL, count] as const, [LARGE, 0] as const].map(
        ([name, limit]) => ({
          id: inventoryItemId(name),
          type: { kind: "part", partId: name },
          count: limit,
          owned: true,
        }),
      ),
    });
  const counts = (plan: Plan) => [
    boxesIn(plan, "a").length,
    boxesIn(plan, "b").length,
  ];

  test("an added part replaces an automatic part when none is left", () => {
    const start = withCount(14);
    expect(counts(start)).toEqual([12, 2]);
    const plan = expectOneEvent(start, addPart(SMALL, B));
    expect(countOf(plan, SMALL)).toMatchObject({ used: 14, missing: 0 });
    expect(boxesIn(plan, "b").map((item) => item.origin)).toEqual([
      "user",
      "auto",
    ]);
  });

  test("a part that the user moves uses the same count", () => {
    const start = withCount(14);
    const plan = expectOneEvent(start, {
      kind: "movePart",
      placedPartId: boxesIn(start, "a")[0].id,
      position: at(80, 50),
      spaceId: B,
    });
    expect(countOf(plan, SMALL)).toMatchObject({ used: 14, missing: 0 });
  });

  test("a change of one drawer refills only the drawers that share it", () => {
    const start = withCount(14, [placed("mine", SMALL, 0, 0)]);
    const { plan, effects } = run(start, {
      kind: "addRule",
      scope: spaceScope(A),
      strength: "hard",
      content: { kind: "leaveOpen" },
    });
    // The part of the user stays, and drawer B gets the others.
    expect(counts(plan)).toEqual([1, 12]);
    expect(partOf(plan, "mine")).toEqual(partOf(start, "mine"));
    expect(effects.spaceEffects.map((item) => item.spaceId)).toEqual([A, B]);
    expect(partsOf(plan, "c")).toEqual(partsOf(start, "c"));
  });

  test("a new count adds or removes automatic parts", () => {
    const start = withCount(14, [placed("mine", SMALL, 0, 0)]);
    const change = (count: number): PlanCommand => ({
      kind: "changeInventoryItem",
      inventoryItemId: inventoryItemId(SMALL),
      count,
    });
    expect(counts(expectOneEvent(start, change(20)))).toEqual([12, 8]);
    expect(counts(expectOneEvent(start, change(5)))).toEqual([5, 0]);
    const { plan, effects } = run(start, change(0));
    expect(counts(plan)).toEqual([1, 0]);
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({
        reason: "above-inventory-count",
        target: { kind: "inventory", partId: SMALL },
        placedPartIds: ["mine"],
      }),
    );
  });
});

describe("an imported system", () => {
  test("gives its parts to the rules, the fill, and the user", () => {
    const imported = run(planOf(chest([drawer("a")], [])), {
      kind: "addImportedSystem",
      system: boxes,
    }).plan;
    const plan = run(imported, {
      kind: "addRule",
      scope: HOME,
      strength: "hard",
      content: systems(boxes.id),
    }).plan;
    const parts = autoParts(plan, "a");
    expect(parts.length).toBeGreaterThan(0);
    expect(
      parts.every(
        (item) =>
          item.kind === "catalog" && [SMALL, LARGE].includes(item.partId),
      ),
    ).toBe(true);
  });

  test("is refused when the project has it", () => {
    expect(
      refusal(withBoxes(), { kind: "addImportedSystem", system: boxes }),
    ).toEqual({ ok: false, reason: "system-exists", systemId: boxes.id });
  });

  test.each([
    ["the ID of a built-in system", { ...boxes, id: "gridfinity" }],
    [
      "a part of more than 10 m",
      {
        ...boxes,
        parts: boxes.parts.map((item) => ({
          ...item,
          size: { ...item.size, width: 10_000_001 },
        })),
      },
    ],
  ])("is refused with %s", (_name, system) => {
    const command = {
      kind: "addImportedSystem",
      system: system as typeof boxes,
    } as const;
    expect(refusal(withBoxes(), command)).toMatchObject({
      ok: false,
      reason: "invalid-command",
    });
  });

  const remove = {
    kind: "removeImportedSystem",
    systemId: boxes.id,
  } as const;

  test("goes away with its items, looks, links, and automatic parts", () => {
    const project = {
      ...chest([drawer("a")], [rule("systems", systems(boxes.id))]),
      importedSystems: [boxes, drawerBins],
    };
    const planned = [
      addItem(MIXED),
      addItem({ kind: "part", partId: LARGE }, 3),
      addItem(PACK_25),
      { kind: "setTypeLook", partId: SMALL, label: "Screws" },
      {
        kind: "replacePartLink",
        partId: SMALL,
        link: "https://example.com/box",
      },
    ].reduce(
      (plan: Plan, command) => run(plan, command as PlanCommand).plan,
      filled(project),
    );
    // Without the rule, but with the parts that it gave.
    const start = planOf({ ...planned.project, rules: [] });
    const usesBoxes = (plan: Plan) =>
      partsOf(plan, "a").some(
        (item) =>
          item.kind === "catalog" && item.partId.startsWith(`${boxes.id}/`),
      );
    expect(usesBoxes(start)).toBe(true);
    const plan = expectOneEvent(start, remove);
    expect(usesBoxes(plan)).toBe(false);
    expect(plan.project).toMatchObject({
      importedSystems: [drawerBins],
      inventory: [{ type: PACK_25 }],
      partLooks: {},
      partLinks: {},
    });
  });

  test("stays while a part of the user or a rule names it", () => {
    const start = withBoxes([placed("mine", SMALL, 0, 0)], [], {
      rules: [
        ...ONLY_GRIDFINITY,
        rule("count", atLeast(1, LARGE)),
        rule("allowed", systems("gridfinity", boxes.id)),
      ],
    });
    expect(refusal(start, remove)).toEqual<unknown>({
      ok: false,
      reason: "system-in-use",
      systemId: boxes.id,
      placedPartIds: ["mine"],
      ruleIds: ["count", "allowed"],
    });
  });

  test("is refused when it is not there", () => {
    expect(refusal(planOf(chest()), remove)).toEqual({
      ok: false,
      reason: "unknown-target",
      entity: "importedSystem",
      id: boxes.id,
    });
  });
});

describe("the size of an imported part", () => {
  const correct = {
    kind: "correctPartSize",
    partId: SMALL,
    footprint: { width: mmToUm(26), depth: mmToUm(25) },
  } as const;
  const sizeOf = ({ project }: Plan) => project.importedSystems[0].parts[0];

  test("changes for all placed parts, and the size is then measured", () => {
    const start = filled({
      ...chest(
        [drawer("a", [placed("mine", SMALL, 0, 0)])],
        [rule("systems", systems(boxes.id))],
      ),
      importedSystems: [boxes],
    });
    const widthInFill = (plan: Plan) =>
      partsOf(plan, "a").filter(
        (item) =>
          item.kind === "catalog" &&
          item.partId === SMALL &&
          item.mount.kind === "loose" &&
          item.mount.position.y === 0,
      ).length;
    expect(widthInFill(start)).toBeGreaterThan(0);
    const plan = expectOneEvent(start, correct);
    expect(sizeOf(plan)).toMatchObject({
      size: {
        width: mmToUm(26),
        depth: mmToUm(25),
        height: inchesToUm(1),
      },
      evidence: { footprint: "measured", height: "listing" },
    });
    expect(partOf(plan, "mine")).toEqual(partOf(start, "mine"));
    expect(autoParts(plan, "a")).not.toEqual(autoParts(start, "a"));
  });

  test("can change only in height", () => {
    const height = inchesToUm(1.5);
    const { plan } = run(withBoxes(), {
      kind: "correctPartSize",
      partId: SMALL,
      height,
    });
    expect(sizeOf(plan)).toMatchObject({
      size: { ...boxes.parts[0].size, height },
      evidence: { footprint: "listing", height: "measured" },
    });
  });

  test("reports two parts of the user that overlap with the new size", () => {
    const { effects } = run(
      withBoxes([placed("one", SMALL, 0, 0), placed("two", SMALL, 25.4, 0)]),
      correct,
    );
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({ status: "conflict", reason: "overlap" }),
    );
  });

  test("cannot change for a built-in or an unknown part", () => {
    const builtIn = partId("gridfinity-1x1x1");
    expect(refusal(withBoxes(), { ...correct, partId: builtIn })).toEqual({
      ok: false,
      reason: "not-imported",
      partId: builtIn,
    });
    expect(
      refusal(withBoxes(), { ...correct, partId: partId("nope") }),
    ).toEqual({ ok: false, reason: "unknown-part", partId: partId("nope") });
  });
});

describe("the look of a type", () => {
  const GRID_BIN = partId("gridfinity-1x1x1");
  const black = createPartColor("#000000", "Black");

  test("changes one item at a time and moves no part", () => {
    const start = filled();
    const labelled = expectOneEvent(start, {
      kind: "setTypeLook",
      partId: GRID_BIN,
      label: "Screws",
    });
    expect(labelled.project.spaces).toEqual(start.project.spaces);
    const colored = expectOneEvent(labelled, {
      kind: "setTypeLook",
      partId: GRID_BIN,
      partColor: black,
    });
    expect(colored.project.partLooks).toEqual({
      [GRID_BIN]: { label: "Screws", partColor: black },
    });
    const cleared = expectOneEvent(colored, {
      kind: "setTypeLook",
      partId: GRID_BIN,
      label: null,
      partColor: null,
    });
    expect(cleared.project.partLooks).toEqual({});
  });

  test("is refused for an unknown part", () => {
    expect(
      refusal(filled(), {
        kind: "setTypeLook",
        partId: partId("nope"),
        label: "X",
      }),
    ).toEqual({ ok: false, reason: "unknown-part", partId: partId("nope") });
  });
});
