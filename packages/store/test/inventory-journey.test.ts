import { expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import {
  importedPackId,
  importedPartId,
} from "@storagemaxxing/domain/ImportedSystem";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import { drawerBins, importedSystemOf } from "@storagemaxxing/domain/testing";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { encodeSharePayload } from "@storagemaxxing/project-file/ShareLink";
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

const boxes = importedSystemOf({
  key: "kitchen-boxes",
  parts: { box: [2, 2, 1] },
});
const BOX = importedPartId(boxes.id, "box");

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

const addBox = (tab: PlanStore): PlanCommand => ({
  kind: "addPart",
  spaceId: projectOf(tab).spaces[0].id,
  part: { kind: "catalog", partId: BOX },
  position: { x: mmToUm(0), y: mmToUm(0) },
});

test("plan with two packs and boxes from the kitchen, reload, undo, and share", async () => {
  const browser = newBrowser();
  const tab = openTab(browser);
  const id = await createNamed(tab, "Home");
  run(tab, addDrawer("Top"));
  run(tab, {
    kind: "addRule",
    scope: { kind: "project", projectId: id },
    strength: "hard",
    content: {
      kind: "allowedSystems",
      systemIds: [CATALOG.systems[1].id],
    },
  });
  const before = projectOf(tab);
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, { kind: "addImportedSystem", system: boxes });
  run(tab, {
    kind: "addInventoryItem",
    type: { kind: "pack", packId: importedPackId(drawerBins.id, "25") },
    count: 2,
    owned: false,
  });
  run(tab, {
    kind: "addInventoryItem",
    type: { kind: "part", partId: BOX },
    count: 1,
    owned: false,
  });
  run(tab, {
    kind: "correctPartSize",
    partId: BOX,
    footprint: { width: mmToUm(51), depth: mmToUm(50) },
  });
  run(tab, addBox(tab));
  expect(tab.actions.runCommand(addBox(tab))).toMatchObject({
    kind: "refused",
    failure: {
      reason: "above-inventory-count",
      parts: [{ partId: BOX, count: 1, needed: 2 }],
    },
  });
  const project = projectOf(tab);

  // The views find the imported part with its corrected size.
  const views = createPlanViews({ catalog: CATALOG });
  const scope = { kind: "project", projectId: id } as const;
  expect(views.bom(project, scope).items).toContainEqual(
    expect.objectContaining({
      kind: "part",
      partId: BOX,
      count: 1,
      dimensions: expect.objectContaining({ width: mmToUm(51) }),
    }),
  );
  expect(
    views.comparison(project, scope).map((item) => item.systemId),
  ).toContain(drawerBins.id);

  await tab.actions.saveNow();
  const later = openTab(browser, "later");
  await later.actions.openProject(id);
  expect(projectOf(later)).toEqual(project);
  expect(
    listPartCounts(projectOf(later), []).map(({ count, left }) => [
      count,
      left,
    ]),
  ).toEqual([
    [6, 6],
    [12, 12],
    [16, 16],
    [16, 16],
    [1, 0],
  ]);
  Array.from({ length: 6 }).forEach(() => {
    expect(later.actions.undo().kind).toBe("changed");
  });
  expect(projectOf(later)).toEqual(before);
  Array.from({ length: 6 }).forEach(() => {
    expect(later.actions.redo().kind).toBe("changed");
  });
  expect(projectOf(later)).toEqual(project);

  const shared = encodeSharePayload(project);
  if (!shared.ok) throw new Error(shared.error);
  const phone = openTab(newBrowser(), "phone");
  const read = await phone.actions.prepareImport({
    kind: "share",
    payload: shared.payload,
  });
  if (!read.ok) throw new Error(read.reason);
  const saved = await phone.actions.importPlan(read.prepared, {
    kind: "create",
  });
  if (!saved.ok) throw new Error(saved.reason);
  await phone.actions.openProject(saved.projectId);
  expect(projectOf(phone)).toEqual(project);
});
