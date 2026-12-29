import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import { isIdInSystem } from "@storagemaxxing/domain/ImportedSystem";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import { readImportDocument } from "@storagemaxxing/project-file/ImportDocument";
import type { PlanStore } from "../src/PlanStore";
import { createNamed, newBrowser, openPlan, openTab } from "./plan-fixtures";

const DOCUMENT = readFileSync(
  join(
    import.meta.dir,
    "../../project-file/test/drawer-organizers.import.json",
  ),
  "utf-8",
);

const projectOf = (tab: PlanStore) => {
  const plan = openPlan(tab);
  if (plan === null) throw new Error("no open project");
  return plan.project;
};

const run = (tab: PlanStore, command: PlanCommand) => {
  const outcome = tab.actions.runCommand(command);
  if (outcome.kind !== "changed") throw new Error(JSON.stringify(outcome));
  return outcome;
};

test("paste a document, see its bins in the drawers, save, and undo it", async () => {
  const browser = newBrowser();
  const tab = openTab(browser);
  const id = await createNamed(tab, "Home");
  const empty = projectOf(tab);
  const read = readImportDocument(DOCUMENT);
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  const command = {
    kind: "importDocument",
    contents: read.contents,
  } as const;

  // One change gives three drawers with only the imported bins.
  run(tab, command);
  const project = projectOf(tab);
  const [system] = project.importedSystems;
  const placed = project.spaces.map((space) => space.layout.placedParts);
  expect(placed.length).toBe(3);
  expect(
    placed
      .flat()
      .every(
        (item) =>
          item.kind === "catalog" && isIdInSystem(system.id, item.partId),
      ),
  ).toBe(true);
  // Fill does not know the inventory count yet, so each drawer is full. With
  // sm-td24.24: 25 bins in all drawers, and `used` is equal to `count`.
  expect(placed.map((items) => items.length)).toEqual([14, 14, 14]);
  const counts = listPartCounts(project, []);
  expect(counts.map(({ count }) => count)).toEqual([3, 6, 8, 8]);
  expect(counts.every(({ left }) => left === 0)).toBe(true);

  expect(tab.actions.runCommand(command)).toEqual({
    kind: "refused",
    failure: { ok: false, reason: "system-exists", systemId: system.id },
  });

  await tab.actions.saveNow();
  const later = openTab(browser, "later");
  await later.actions.openProject(id);
  expect(projectOf(later)).toEqual(project);
  expect(later.actions.undo().kind).toBe("changed");
  expect(projectOf(later)).toEqual(empty);
  expect(later.actions.undo()).toEqual({
    kind: "unchanged",
    reason: "nothing-to-undo",
  });
});
