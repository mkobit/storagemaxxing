import { expect, test } from "bun:test";
import { drawerBins } from "@storagemaxxing/domain/testing";
import {
  addDrawer,
  addRule,
  addToInventory,
  binsIn,
  GRIDFINITY,
  newProject,
  PACK_OF_25,
  projectOf,
  run,
  SCHALLER,
  sizeMm,
  mustUse,
  VIEWS,
} from "./steps";

test("compare systems for a drawer, then use one of them", async () => {
  const { tab, everywhere } = await newProject();
  run(tab, { kind: "addImportedSystem", system: drawerBins });
  run(tab, addToInventory(PACK_OF_25, 1));
  // 10 x 7 cells of Gridfinity.
  run(tab, addDrawer("Kitchen", sizeMm(420, 294)));

  const compared = VIEWS.comparison(projectOf(tab), everywhere);
  const resultOf = (id: string) => {
    const found = compared.find(({ systemId }) => systemId === id);
    if (found === undefined) throw new Error(`${id} is not compared`);
    return found;
  };
  const gridfinity = resultOf(GRIDFINITY);
  const schaller = resultOf(SCHALLER);

  // Gridfinity uses the full drawer. Schaller leaves a strip that is too small.
  expect(gridfinity.tooSmallArea + gridfinity.offGridArea).toBe(0);
  expect(schaller.tooSmallArea).toBeGreaterThan(0);
  expect(gridfinity.usedArea).toBeGreaterThan(schaller.usedArea);
  expect(resultOf(drawerBins.id).partCount).toBeGreaterThan(0);

  // The drawer gets the bins that the comparison promised.
  const use = (id: typeof GRIDFINITY) => {
    run(tab, addRule(everywhere, mustUse(id)));
    return binsIn(tab, "Kitchen");
  };
  const schallerBins = use(SCHALLER);
  expect(schallerBins.length).toBe(schaller.partCount);
  expect(schallerBins.every(({ bin }) => bin.startsWith("schaller"))).toBe(
    true,
  );
  const gridfinityBins = use(GRIDFINITY);
  expect(gridfinityBins.length).toBe(gridfinity.partCount);
  expect(gridfinityBins.every(({ bin }) => bin.startsWith("gridfinity"))).toBe(
    true,
  );
});
