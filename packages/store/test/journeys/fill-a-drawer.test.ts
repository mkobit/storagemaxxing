import { expect, test } from "bun:test";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import type { PlanStore } from "../../src/PlanStore";
import {
  addBin,
  addDrawer,
  addRule,
  at,
  binsIn,
  CHEST_DRAWER,
  drawer,
  GRIDFINITY,
  newProject,
  projectOf,
  run,
  SMALL_BIN,
  unusedReasons,
  mustUse,
  VIEWS,
} from "./steps";

/** Top, Middle, and Bottom: one group of drawers with the same size. */
const chest = async () => {
  const { tab, everywhere } = await newProject();
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  run(tab, { kind: "addGroup", name: "Chest" });
  const groupId = projectOf(tab).groups[0].id;
  run(tab, { ...addDrawer("Top", CHEST_DRAWER), groupId });
  const { spaceTypeId } = drawer(tab, "Top");
  ["Middle", "Bottom"].forEach((name) =>
    run(tab, {
      kind: "addSpace",
      name,
      spaceKind: "drawer",
      groupId,
      spaceType: { kind: "existing", spaceTypeId },
    }),
  );
  return { tab, spaceTypeId, scope: { kind: "group", groupId } as const };
};

/** The cells below the bins of a drawer. A 2x1x3 bin is on 2 cells. */
const cellsUsed = (tab: PlanStore, name: string) =>
  binsIn(tab, name)
    .map(({ bin }) => bin.replace("gridfinity-", "").split("x").map(Number))
    .reduce((total, [width, depth]) => total + width * depth, 0);

test("three drawers of one size are full of bins, also after a new size", async () => {
  const { tab, spaceTypeId, scope } = await chest();
  const names = ["Top", "Middle", "Bottom"];

  // Each drawer has 14 x 9 full cells, and a bin can go nowhere else.
  expect(names.map((name) => cellsUsed(tab, name))).toEqual([126, 126, 126]);
  expect(unusedReasons(tab, scope)).not.toContain("free");
  expect(VIEWS.conflicts(projectOf(tab), scope)).toEqual([]);
  expect(tab.actions.runCommand({ kind: "refill", scope })).toEqual({
    kind: "unchanged",
    reason: "no-change",
  });

  // The drawers are a little too small for 14 cells.
  const { effects } = run(tab, {
    kind: "resizeSpaceType",
    spaceTypeId,
    size: { ...CHEST_DRAWER, width: mmToUm(14 * 42 - 1) },
  });
  expect(effects.spaceEffects.map(({ change }) => change)).toEqual([
    "resized",
    "resized",
    "resized",
  ]);
  expect(names.map((name) => cellsUsed(tab, name))).toEqual([117, 117, 117]);
  expect(VIEWS.conflicts(projectOf(tab), scope)).toEqual([]);
});

test("the layout of one drawer goes to one other drawer", async () => {
  const { tab } = await chest();
  run(tab, addBin(tab, "Top", SMALL_BIN, at(84, 42)));
  const middle = binsIn(tab, "Middle");
  expect(binsIn(tab, "Bottom")).not.toEqual(binsIn(tab, "Top"));

  run(tab, {
    kind: "copyLayout",
    fromSpaceId: drawer(tab, "Top").id,
    toSpaceIds: [drawer(tab, "Bottom").id],
  });
  expect(binsIn(tab, "Bottom")).toEqual(binsIn(tab, "Top"));
  expect(binsIn(tab, "Middle")).toEqual(middle);
});
