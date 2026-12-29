import { expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import { importedPackId } from "@storagemaxxing/domain/ImportedSystem";
import { drawerBins } from "@storagemaxxing/domain/testing";
import { inchesToUm, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createPlanViews } from "../src/planViews";
import {
  CATALOG,
  createNamed,
  newBrowser,
  openPlan,
  openTab,
} from "./plan-fixtures";

const VIEWS = createPlanViews({ catalog: CATALOG });

test("see how many bins of two packs fit in three drawers, and what is left over", async () => {
  const tab = openTab(newBrowser());
  const id = await createNamed(tab, "Home");
  const project = () => {
    const plan = openPlan(tab);
    if (plan === null) throw new Error("no open project");
    return plan.project;
  };
  const run = (command: PlanCommand) => {
    const outcome = tab.actions.runCommand(command);
    if (outcome.kind !== "changed") throw new Error(JSON.stringify(outcome));
  };
  const totals = () => {
    const usage = VIEWS.partUsage(project());
    const sum = (values: readonly number[]) =>
      values.reduce((total, value) => total + value, 0);
    return {
      used: sum(usage.map((item) => item.used)),
      left: sum(usage.map((item) => item.left)),
      reasons: [...new Set(usage.flatMap((i) => i.leftOverReason ?? []))],
    };
  };

  // Import the bins, and plan with two packs of 25.
  run({ kind: "addImportedSystem", system: drawerBins });
  run({
    kind: "addRule",
    scope: { kind: "project", projectId: id },
    strength: "hard",
    content: { kind: "allowedSystems", systemIds: [drawerBins.id] },
  });
  run({
    kind: "addInventoryItem",
    type: { kind: "pack", packId: importedPackId(drawerBins.id, "25") },
    count: 2,
    owned: false,
  });
  expect(totals()).toEqual({ used: 0, left: 50, reasons: ["no-space"] });

  const size = {
    width: inchesToUm(24),
    depth: inchesToUm(15.75),
    usableHeight: inchesToUm(6),
  };
  ["Top", "Middle", "Bottom"].forEach((name) =>
    run({
      kind: "addSpace",
      name,
      spaceKind: "drawer",
      spaceType: { kind: "new", size },
    }),
  );
  expect(totals()).toEqual({ used: 50, left: 0, reasons: [] });
  const full = project();

  // The real bins are a little larger, so block 1 mm at the right edge.
  full.spaces.forEach((space) =>
    run({
      kind: "addZone",
      spaceId: space.id,
      name: "Tolerance",
      position: { x: inchesToUm(24 - 1 / 25.4), y: mmToUm(0) },
      width: mmToUm(1),
      depth: size.depth,
      rules: [
        {
          strength: "hard",
          content: { kind: "maxHeight", maxHeight: mmToUm(0) },
        },
      ],
    }),
  );
  expect(totals()).toEqual({ used: 35, left: 15, reasons: ["no-space"] });
  expect(
    VIEWS.conflicts(project(), { kind: "project", projectId: id }),
  ).toEqual([]);

  full.spaces.forEach(() => tab.actions.undo());
  expect(project()).toEqual(full);
  expect(totals().used).toBe(50);
});
