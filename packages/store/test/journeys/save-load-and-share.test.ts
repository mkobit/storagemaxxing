import { expect, test } from "bun:test";
import { importedPartId } from "@storagemaxxing/domain/ImportedSystem";
import { drawerBins } from "@storagemaxxing/domain/testing";
import { encodeSharePayload } from "@storagemaxxing/project-file/ShareLink";
import { newBrowser, openTab } from "../plan-fixtures";
import {
  addBin,
  addDrawer,
  addRule,
  addToInventory,
  at,
  GRIDFINITY,
  inventoryUse,
  newProject,
  PACK_OF_25,
  projectOf,
  run,
  sizeMm,
  SMALL_BIN,
  mustUse,
} from "./steps";

/** Home, with a rule, a quantity, an import, a pack, and a bin by hand. */
const plannedHome = async () => {
  const project = await newProject();
  const { tab, everywhere } = project;
  const keepTwo = { partId: SMALL_BIN, count: 2, per: "space" } as const;
  run(tab, { kind: "changeUnits", displayUnit: "in" });
  run(tab, addDrawer("Top", sizeMm(420, 294)));
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  run(tab, addRule(everywhere, { kind: "keepAtLeast", ...keepTwo }));
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, addToInventory(PACK_OF_25, 1));
  const bin = importedPartId(drawerBins.id, "3x3");
  run(tab, addBin(tab, "Top", bin, at(0, 0)));
  return project;
};

test("save a plan, and continue in a new tab, also with undo and redo", async () => {
  const { browser, tab, id } = await plannedHome();
  const complete = projectOf(tab);
  tab.actions.undo();
  expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });

  const later = openTab(browser, "later");
  expect(await later.actions.openProject(id)).toMatchObject({
    ok: true,
    issues: [],
    historyStatus: { kind: "complete" },
  });
  expect(projectOf(later)).toEqual(projectOf(tab));
  expect(inventoryUse(later).left).toBe(25);
  expect(later.actions.redo().kind).toBe("changed");
  expect(projectOf(later)).toEqual(complete);
  expect(inventoryUse(later).left).toBe(24);

  Array.from({ length: 7 }).forEach(() =>
    expect(later.actions.undo().kind).toBe("changed"),
  );
  expect(projectOf(later).spaces).toEqual([]);
});

test("share a plan, and open it on a phone", async () => {
  const { tab } = await plannedHome();
  const link = encodeSharePayload(projectOf(tab));
  if (!link.ok) throw new Error(link.error);

  const phone = openTab(newBrowser(), "phone");
  const read = await phone.actions.prepareImport({
    kind: "share",
    payload: link.payload,
  });
  if (!read.ok) throw new Error(read.reason);
  const saved = await phone.actions.importPlan(read.prepared, {
    kind: "create",
  });
  if (!saved.ok) throw new Error(saved.reason);
  await phone.actions.openProject(saved.projectId);
  expect(projectOf(phone)).toEqual(projectOf(tab));
});
