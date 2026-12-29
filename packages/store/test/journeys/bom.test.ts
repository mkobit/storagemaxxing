import { expect, test } from "bun:test";
import { importedPartId } from "@storagemaxxing/domain/ImportedSystem";
import { drawerBins } from "@storagemaxxing/domain/testing";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import {
  addBin,
  addDrawer,
  addRule,
  addToInventory,
  at,
  binsIn,
  CHEST_DRAWER,
  drawer,
  GRIDFINITY,
  newProject,
  PACK_OF_25,
  projectOf,
  run,
  sizeMm,
  mustUse,
  VIEWS,
} from "./steps";

test("the BOM has each bin, and the baseplates in pieces for the printer", async () => {
  const { tab, everywhere } = await newProject();
  const names = ["Top", "Middle", "Bottom"];
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  names.forEach((name) => run(tab, addDrawer(name, CHEST_DRAWER)));
  // The printer can make a plate of 5 x 5 cells. A drawer has 14 x 9 cells.
  names.forEach((name) => {
    const { id: spaceId, layout } = drawer(tab, name);
    run(tab, {
      kind: "setGridSplit",
      spaceId,
      installationId: layout.gridInstallations[0].id,
      split: { kind: "uniformGrid", maxTileCellsX: 5, maxTileCellsY: 5 },
    });
  });

  const { items, notices } = VIEWS.bom(projectOf(tab), everywhere);
  const plates = items.flatMap((item) =>
    item.kind === "gridTile"
      ? [[item.cells.long, item.cells.short, item.count]]
      : [],
  );
  expect(plates).toEqual([
    [4, 4, 3],
    [5, 4, 9],
    [5, 5, 6],
  ]);
  const bins = items.filter((item) => item.kind === "part");
  expect(bins.reduce((total, { count }) => total + count, 0)).toBe(
    names.flatMap((name) => binsIn(tab, name)).length,
  );
  expect(notices).toEqual([]);
  // The spreadsheet has a title line, the items, and an empty last line.
  expect(VIEWS.bomCsv(projectOf(tab), everywhere).split("\r\n").length).toBe(
    items.length + 2,
  );
});

test("one bin of a pack needs one complete pack, until the user has it", async () => {
  const { tab, everywhere } = await newProject();
  const small = importedPartId(drawerBins.id, "3x3");
  run(tab, addDrawer("Top", sizeMm(130, 90)));
  // Fill uses only Gridfinity, so the user places the only bin of the pack.
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, addToInventory(PACK_OF_25, 2));
  run(tab, addBin(tab, "Top", small, at(0, 0)));
  const packs = () =>
    VIEWS.bom(projectOf(tab), everywhere).items.filter(
      (item) => item.kind === "pack",
    );
  expect(packs()).toMatchObject([
    {
      name: "25 pack",
      count: 1,
      contents: [
        { count: 3, unused: 3 },
        { count: 6, unused: 6 },
        { count: 8, unused: 8 },
        { partId: small, count: 8, usedInScope: 1, unused: 7 },
      ],
    },
  ]);

  const inventoryItemId = projectOf(tab).inventory[0].id;
  run(tab, { kind: "changeInventoryItem", inventoryItemId, owned: true });
  expect(packs()).toEqual([]);
});

test("the BOM has the size that the user measured", async () => {
  const { tab, everywhere } = await newProject();
  const small = importedPartId(drawerBins.id, "3x3");
  run(tab, addDrawer("Top", sizeMm(130, 90)));
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, addBin(tab, "Top", small, at(0, 0)));
  run(tab, {
    kind: "correctPartSize",
    partId: small,
    footprint: { width: mmToUm(77), depth: mmToUm(76) },
  });
  expect(VIEWS.bom(projectOf(tab), everywhere).items).toContainEqual(
    expect.objectContaining({
      partId: small,
      count: 1,
      dimensions: expect.objectContaining({ width: mmToUm(77) }),
    }),
  );
});
