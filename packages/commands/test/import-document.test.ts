import { describe, expect, test } from "bun:test";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import { partId } from "@storagemaxxing/domain/Ids";
import type { ImportContents } from "@storagemaxxing/domain/ImportContents";
import {
  importedPackId,
  importedPartId,
  isIdInSystem,
} from "@storagemaxxing/domain/ImportedSystem";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import { groupScope, spaceScope } from "@storagemaxxing/domain/Scope";
import { drawerBins, importedSystemOf } from "@storagemaxxing/domain/testing";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { redo, undo } from "../src/navigateHistory";
import type { NavigationResult, Plan } from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";
import { chest, context, filled, planOf, rectMm, run, VIEW } from "./fixtures";

const NINE = importedPartId(drawerBins.id, "9x6");

const SPACES: ImportContents["spaces"] = [
  {
    groupName: "Chest",
    name: "Drawer",
    kind: "drawer",
    count: 3,
    outline: rectMm(0, 0, 600, 400),
    usableHeight: mmToUm(150),
  },
  {
    groupName: "Chest",
    name: "Top",
    kind: "counter",
    count: 1,
    outline: rectMm(0, 0, 700, 400),
    usableHeight: mmToUm(300),
  },
];

const CONTENTS: ImportContents = {
  systems: [drawerBins],
  partLooks: { [NINE]: { partColor: createPartColor("#ffffff", "Clear") } },
  inventory: [
    {
      type: { kind: "pack", packId: importedPackId(drawerBins.id, "25") },
      count: 2,
      owned: false,
    },
    { type: { kind: "part", partId: NINE }, count: 1, owned: true },
  ],
  spaces: SPACES,
};

const importOf = (change: Partial<ImportContents> = {}): PlanCommand => ({
  kind: "importDocument",
  contents: { ...CONTENTS, ...change },
});

const moved = (result: NavigationResult): Plan => {
  if (!result.ok) throw new Error(result.reason);
  return result.plan;
};

const isImported = (item: PlacedPart): boolean =>
  item.kind === "catalog" && isIdInSystem(drawerBins.id, item.partId);

const refusal = (plan: Plan, command: PlanCommand) =>
  applyCommand(plan, command, context(70));

describe("an import document", () => {
  const start = filled(chest(undefined, []));
  const { plan, event, effects } = run(start, importOf());
  const { project } = plan;

  test("adds types and counts, and fills the new spaces with them", () => {
    const added = project.spaces.slice(2);
    expect(added.map(({ name, kind }) => [name, kind])).toEqual([
      ["Drawer 1", "drawer"],
      ["Drawer 2", "drawer"],
      ["Drawer 3", "drawer"],
      ["Top", "counter"],
    ]);
    expect(project.spaceTypes.slice(1)).toMatchObject([
      { name: "Drawer", outline: SPACES[0].outline },
      { name: "Top", outline: SPACES[1].outline },
    ]);
    const [, drawerType, topType] = project.spaceTypes.map((type) => type.id);
    expect(added.map((space) => space.spaceTypeId)).toEqual([
      drawerType,
      drawerType,
      drawerType,
      topType,
    ]);
    added.forEach(({ layout }) => {
      expect(layout.placedParts.some(isImported)).toBe(true);
    });
    expect(listPartCounts(project, []).map(({ count }) => count)).toEqual([
      7, 12, 16, 16,
    ]);
    expect(project.partLooks).toEqual(CONTENTS.partLooks);
    expect(effects.spaceEffects.map(({ change }) => change)).toEqual([
      "added",
      "added",
      "added",
      "added",
    ]);
  });

  test("changes nothing that the project has, also a group of the same name", () => {
    expect(project.spaces.slice(0, 2)).toEqual([...start.project.spaces]);
    expect(project.groups.map((group) => group.name)).toEqual([
      "Chest",
      "Chest",
    ]);
    expect(project.spaces.slice(2).map((space) => space.groupId)).toEqual(
      Array.from({ length: 4 }, () => project.groups[1].id),
    );
  });

  const importedOnly = {
    strength: "hard",
    content: { kind: "allowedSystems", systemIds: [drawerBins.id] },
  };

  test("uses only its systems in its new group, with a rule to remove", () => {
    const added = project.rules.slice(start.project.rules.length);
    expect(added).toMatchObject([
      { scope: groupScope(project.groups[1].id), ...importedOnly },
    ]);
    expect(
      run(plan, { kind: "removeRule", ruleId: added[0].id }).plan.project.rules,
    ).toEqual([...start.project.rules]);
  });

  test("uses only its systems in each new space without a group", () => {
    const [{ groupName: _, ...space }] = SPACES;
    const done = run(start, importOf({ spaces: [{ ...space, count: 2 }] }));
    const { spaces, rules } = done.plan.project;
    expect(rules.slice(start.project.rules.length)).toMatchObject(
      spaces
        .slice(2)
        .map(({ id }) => ({ scope: spaceScope(id), ...importedOnly })),
    );
  });

  test("keeps a hard rule of the project in the spaces that it had", () => {
    const { spaces } = run(filled(), importOf()).plan.project;
    const hasImported = spaces.map(({ layout }) =>
      layout.placedParts.some(isImported),
    );
    // The rule of the new group is nearer to the new spaces.
    expect(hasImported).toEqual([false, false, true, true, true, true]);
  });

  test("with no spaces changes no layout and adds no rule", () => {
    // Without a rule, a refill could use the imported parts here.
    const done = run(start, importOf({ spaces: [] })).plan.project;
    expect(done.spaces).toEqual(start.project.spaces);
    expect(done.rules).toEqual([]);
  });

  test("is one event, and one undo removes all of it", () => {
    expect(plan.history.events).toEqual([...start.history.events, event]);
    const undone = moved(undo(plan, VIEW));
    expect(undone.project).toStrictEqual(start.project);
    expect(moved(redo(undone, VIEW))).toStrictEqual(plan);
  });

  test("is refused completely when the project has one of its systems", () => {
    const boxes = importedSystemOf({ key: "boxes", parts: { a: [1, 1, 1] } });
    expect(refusal(plan, importOf({ systems: [boxes, drawerBins] }))).toEqual({
      ok: false,
      reason: "system-exists",
      systemId: drawerBins.id,
    });
  });

  test("can add only spaces, and can do so again", () => {
    const spaces = importOf({ systems: [], partLooks: {}, inventory: [] });
    const twice = run(run(planOf(chest([])), spaces).plan, spaces).plan;
    expect(twice.project.spaces.length).toBe(8);
  });

  test.each<readonly [string, Partial<ImportContents>]>([
    ["an item of a system that it does not have", { systems: [] }],
    [
      "a look for a built-in part",
      { partLooks: { [partId("gridfinity-1x1x1")]: { label: "Mine" } } },
    ],
    ["one system two times", { systems: [drawerBins, drawerBins] }],
    ["too many spaces", { spaces: SPACES.map((s) => ({ ...s, count: 60 })) }],
    [
      "a drawer of more than 10 m",
      { spaces: [{ ...SPACES[0], outline: rectMm(0, 0, 10_001, 400) }] },
    ],
  ])("is refused with %s", (_name, change) => {
    expect(refusal(start, importOf(change))).toMatchObject({
      ok: false,
      reason: "invalid-command",
    });
  });

  test("without contents changes nothing", () => {
    const empty = { systems: [], partLooks: {}, inventory: [], spaces: [] };
    expect(refusal(start, importOf(empty))).toEqual({
      ok: false,
      reason: "no-change",
    });
  });
});
