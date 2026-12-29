import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { readImportDocument } from "@storagemaxxing/project-file/ImportDocument";
import { binsIn, inventoryUse, newProject, projectOf, run } from "./steps";

const DOCUMENT = readFileSync(
  join(
    import.meta.dir,
    "../../../project-file/test/drawer-organizers.import.json",
  ),
  "utf-8",
);

test("paste a document, see its 25 bins in three drawers, and undo it", async () => {
  const { tab } = await newProject();
  const read = readImportDocument(DOCUMENT);
  if (!read.ok) throw new Error(JSON.stringify(read.errors));
  const command = { kind: "importDocument", contents: read.contents } as const;

  run(tab, command);
  const { spaces, importedSystems } = projectOf(tab);
  expect(spaces.length).toBe(3);
  // Each bin of the pack is in a drawer, and there is no other bin.
  expect(inventoryUse(tab)).toEqual({ used: 25, left: 0, reasons: [] });
  expect(spaces.flatMap(({ name }) => binsIn(tab, name)).length).toBe(25);

  expect(tab.actions.runCommand(command)).toMatchObject({
    kind: "refused",
    failure: { reason: "system-exists", systemId: importedSystems[0].id },
  });

  // The import is one change.
  tab.actions.undo();
  expect(projectOf(tab).spaces).toEqual([]);
  expect(tab.actions.undo()).toEqual({
    kind: "unchanged",
    reason: "nothing-to-undo",
  });
});
