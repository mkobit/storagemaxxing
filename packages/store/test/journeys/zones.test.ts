import { expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import type { RuleContent } from "@storagemaxxing/domain/Rules";
import { drawerBins } from "@storagemaxxing/domain/testing";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import {
  addDrawer,
  addRule,
  addToInventory,
  at,
  binsIn,
  CHEST_DRAWER,
  drawer,
  GRIDFINITY,
  inventoryUse,
  newProject,
  PACK_OF_25,
  projectOf,
  run,
  sizeMm,
  unusedReasons,
  mustUse,
  VIEWS,
} from "./steps";

const BLOCKED: RuleContent = { kind: "maxHeight", maxHeight: mmToUm(0) };

/** `box` is left, front, width, and depth, in mm. */
const addZone = (
  { id: spaceId }: ReturnType<typeof drawer>,
  name: string,
  box: readonly [number, number, number, number],
  content: RuleContent,
): PlanCommand => ({
  kind: "addZone",
  spaceId,
  name,
  position: at(box[0], box[1]),
  width: mmToUm(box[2]),
  depth: mmToUm(box[3]),
  rules: [{ strength: "hard", content }],
});

test("a drawer has a blocked slide, a Gridfinity zone, and an open place", async () => {
  const { tab, everywhere } = await newProject();
  run(tab, addDrawer("Tools", sizeMm(420, 294)));
  const tools = drawer(tab, "Tools");
  const gridfinity = mustUse(GRIDFINITY);
  // The slide is at the back. The Gridfinity zone is at the left, also below it.
  run(tab, addZone(tools, "Slide", [0, 252, 420, 42], BLOCKED));
  run(tab, addZone(tools, "Bins", [0, 0, 252, 294], gridfinity));
  const beforeOpen = projectOf(tab);
  const loose = { kind: "leaveOpen" } as const;
  run(tab, addZone(tools, "Loose", [0, 0, 84, 84], loose));

  const bins = binsIn(tab, "Tools");
  const left = bins.filter(({ x }) => x < 252);
  expect(left.length).toBeGreaterThan(0);
  expect(left.every(({ bin }) => bin.startsWith("gridfinity-"))).toBe(true);
  expect(left.filter(({ x, y }) => x < 84 && y < 84)).toEqual([]);
  expect(bins.filter(({ y }) => y >= 252)).toEqual([]);
  expect(VIEWS.conflicts(projectOf(tab), everywhere)).toEqual([]);
  expect(unusedReasons(tab, everywhere)).toContain("reserved");
  expect(unusedReasons(tab, everywhere)).toContain("free");

  // A place that is only partly in the Gridfinity zone is refused by name.
  const binsZone = drawer(tab, "Tools").zones.find((z) => z.name === "Bins");
  expect(
    tab.actions.runCommand(addZone(tools, "Across", [210, 0, 84, 84], loose)),
  ).toMatchObject({
    kind: "refused",
    failure: {
      reason: "zones-conflict",
      conflicts: [{ zoneIds: [binsZone?.id, expect.any(String)] }],
    },
  });

  tab.actions.undo();
  expect(projectOf(tab)).toEqual(beforeOpen);
});

test("a blocked strip of 1 mm leaves 15 of 50 bins over", async () => {
  const { tab, everywhere } = await newProject();
  const names = ["Top", "Middle", "Bottom"];
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, addRule(everywhere, mustUse(drawerBins.id)));
  run(tab, addToInventory(PACK_OF_25, 2));
  names.forEach((name) => run(tab, addDrawer(name, CHEST_DRAWER)));
  expect(inventoryUse(tab)).toEqual({ used: 50, left: 0, reasons: [] });

  // The real bins are a little larger than their listed size.
  names.forEach((name) =>
    run(
      tab,
      addZone(drawer(tab, name), "Tolerance", [608.6, 0, 1, 400.05], BLOCKED),
    ),
  );
  expect(inventoryUse(tab)).toEqual({
    used: 35,
    left: 15,
    reasons: ["no-space"],
  });
  expect(VIEWS.conflicts(projectOf(tab), everywhere)).toEqual([]);

  names.forEach(() => tab.actions.undo());
  expect(inventoryUse(tab).used).toBe(50);
});
