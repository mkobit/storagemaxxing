import { expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import {
  importedPackId,
  importedPartId,
} from "@storagemaxxing/domain/ImportedSystem";
import { drawerBins } from "@storagemaxxing/domain/testing";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import type { PlanStore } from "../src/PlanStore";
import { createPlanViews } from "../src/planViews";
import {
  addDrawer,
  CATALOG,
  createNamed,
  newBrowser,
  openPlan,
  openTab,
} from "./plan-fixtures";

const SMALL_BIN = importedPartId(drawerBins.id, "3x3");

const projectOf = (tab: PlanStore) => {
  const plan = openPlan(tab);
  if (plan === null) throw new Error("no open project");
  return plan.project;
};

const run = (tab: PlanStore, command: PlanCommand) => {
  const outcome = tab.actions.runCommand(command);
  if (outcome.kind !== "changed") {
    throw new Error(`${command.kind}: ${JSON.stringify(outcome)}`);
  }
};

test("import a pack, place a bin, and see what to buy and what stays unused", async () => {
  const tab = openTab(newBrowser());
  const id = await createNamed(tab, "Home");
  run(tab, addDrawer("Top"));
  // Fill uses no imported part, so that only the bin of the user is placed.
  run(tab, {
    kind: "addRule",
    scope: { kind: "project", projectId: id },
    strength: "hard",
    content: { kind: "allowedSystems", systemIds: [CATALOG.systems[1].id] },
  });
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, {
    kind: "addInventoryItem",
    type: { kind: "pack", packId: importedPackId(drawerBins.id, "25") },
    count: 2,
    owned: false,
  });
  run(tab, {
    kind: "addPart",
    spaceId: projectOf(tab).spaces[0].id,
    part: { kind: "catalog", partId: SMALL_BIN },
    position: { x: mmToUm(0), y: mmToUm(0) },
  });

  const views = createPlanViews({ catalog: CATALOG });
  const packs = () =>
    views
      .bom(projectOf(tab), { kind: "project", projectId: id })
      .items.filter((item) => item.kind === "pack");
  expect(packs()).toMatchObject([
    {
      name: "25 pack",
      count: 1,
      contents: [
        { count: 3, unused: 3 },
        { count: 6, unused: 6 },
        { count: 8, unused: 8 },
        { partId: SMALL_BIN, count: 8, usedInScope: 1, unused: 7 },
      ],
    },
  ]);

  // The user bought the packs.
  run(tab, {
    kind: "changeInventoryItem",
    inventoryItemId: projectOf(tab).inventory[0].id,
    owned: true,
  });
  expect(packs()).toEqual([]);
});
