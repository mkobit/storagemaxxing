import { expect, test } from "bun:test";
import { importedPartId } from "@storagemaxxing/domain/ImportedSystem";
import { drawerBins, importedSystemOf } from "@storagemaxxing/domain/testing";
import {
  addBin,
  addDrawer,
  addRule,
  addToInventory,
  at,
  CHEST_DRAWER,
  GRIDFINITY,
  inventoryUse,
  newProject,
  PACK_OF_25,
  projectOf,
  run,
  sizeMm,
  mustUse,
} from "./steps";

test("two packs of 25 give at most 50 bins, and the others are left over", async () => {
  const { tab, everywhere } = await newProject();
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, addRule(everywhere, mustUse(drawerBins.id)));
  run(tab, addToInventory(PACK_OF_25, 2));
  expect(inventoryUse(tab)).toEqual({
    used: 0,
    left: 50,
    reasons: ["no-space"],
  });

  ["Top", "Middle", "Bottom", "Desk"].forEach((name) =>
    run(tab, addDrawer(name, CHEST_DRAWER)),
  );
  expect(inventoryUse(tab)).toEqual({ used: 50, left: 0, reasons: [] });

  // The user buys only one pack, so the app takes bins away.
  const inventoryItemId = projectOf(tab).inventory[0].id;
  run(tab, { kind: "changeInventoryItem", inventoryItemId, count: 1 });
  expect(inventoryUse(tab)).toEqual({ used: 25, left: 0, reasons: [] });
});

test("the only box from the kitchen cannot be in two places", async () => {
  const { tab, everywhere } = await newProject();
  const boxes = importedSystemOf({ key: "boxes", parts: { box: [2, 2, 1] } });
  const box = importedPartId(boxes.id, "box");
  run(tab, addDrawer("Top", sizeMm(130, 90)));
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  run(tab, { kind: "addImportedSystem", system: boxes });
  run(tab, addToInventory({ kind: "part", partId: box }, 1));
  expect(inventoryUse(tab)).toEqual({
    used: 0,
    left: 1,
    reasons: ["excluded-by-rule"],
  });

  run(tab, addBin(tab, "Top", box, at(0, 0)));
  expect(inventoryUse(tab)).toEqual({ used: 1, left: 0, reasons: [] });
  expect(
    tab.actions.runCommand(addBin(tab, "Top", box, at(60, 0))),
  ).toMatchObject({
    kind: "refused",
    failure: {
      reason: "above-inventory-count",
      parts: [{ partId: box, count: 1, needed: 2 }],
    },
  });
});
