import { expect, test } from "bun:test";
import { zoneScope } from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import {
  addDrawer,
  addRule,
  at,
  binsIn,
  drawer,
  GRIDFINITY,
  mustUse,
  newProject,
  run,
  SCHALLER,
  sizeMm,
} from "./steps";

test("the bins on a baseplate slide and turn with it, beside loose bins", async () => {
  const { tab } = await newProject();
  run(tab, addDrawer("Top", sizeMm(400, 300)));
  const { id: spaceId } = drawer(tab, "Top");
  // Gridfinity on the left, and loose Schaller bins on the right.
  [GRIDFINITY, SCHALLER].forEach((system, index) => {
    run(tab, {
      kind: "addZone",
      spaceId,
      name: system,
      position: at(index * 200, 0),
      width: mmToUm(200),
      depth: mmToUm(300),
    });
    const zone = drawer(tab, "Top").zones[index];
    run(tab, addRule(zoneScope(spaceId, zone.id), mustUse(system)));
  });
  const bins = () => binsIn(tab, "Top");
  const isOnBase = ({ bin }: { readonly bin: string }) =>
    bin.startsWith("gridfinity-");
  const loose = () => bins().filter((bin) => !isOnBase(bin));
  const start = bins();
  expect(start.some(isOnBase)).toBe(true);
  expect(loose()).not.toEqual([]);

  // The strip of 32 mm beside the baseplate goes to the other side.
  const grid = { spaceId, layoutGridId: drawer(tab, "Top").layout.grids[0].id };
  run(tab, { kind: "slideGrid", ...grid, by: at(32, 0) });
  const slid = bins();
  expect(slid).toEqual(
    start.map((bin) => (isOnBase(bin) ? { ...bin, x: bin.x + 32 } : bin)),
  );
  expect(
    tab.actions.runCommand({ kind: "slideGrid", ...grid, by: at(-40, 0) }),
  ).toMatchObject({
    kind: "refused",
    failure: { reason: "grid-outside-space" },
  });

  run(tab, { kind: "rotateGrid", ...grid, rotation: 180 });
  expect(bins()).not.toEqual(slid);
  expect(bins().map(({ bin }) => bin)).toEqual(slid.map(({ bin }) => bin));
  expect(loose()).toEqual(slid.filter((bin) => !isOnBase(bin)));

  tab.actions.undo();
  expect(bins()).toEqual(slid);
  tab.actions.undo();
  expect(bins()).toEqual(start);
});
