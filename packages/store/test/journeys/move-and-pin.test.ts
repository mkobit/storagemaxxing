import { expect, test } from "bun:test";
import {
  addBin,
  addDrawer,
  addRule,
  at,
  binsIn,
  drawer,
  GRIDFINITY,
  newProject,
  run,
  sizeMm,
  SMALL_BIN,
  mustUse,
} from "./steps";

test("move a bin, pin it, and keep it when the drawer changes", async () => {
  const { tab, everywhere } = await newProject();
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  run(tab, addDrawer("Top", sizeMm(420, 294)));
  run(tab, addDrawer("Bottom", sizeMm(420, 294)));
  const bottom = binsIn(tab, "Bottom");
  const spaceId = drawer(tab, "Top").id;
  const mine = (x: number, y: number) => ({
    bin: String(SMALL_BIN),
    x,
    y,
    rotation: 0 as const,
  });

  run(tab, addBin(tab, "Top", SMALL_BIN, at(84, 42)));
  expect(binsIn(tab, "Top")).toContainEqual(mine(84, 42));
  const placedPartId = drawer(tab, "Top").layout.placedParts.find(
    ({ origin }) => origin === "user",
  )?.id;
  if (placedPartId === undefined) throw new Error("no bin of the user");
  const moveTo = (x: number, y: number) =>
    tab.actions.runCommand({
      kind: "movePart",
      placedPartId,
      position: at(x, y),
    });

  expect(moveTo(210, 126).kind).toBe("changed");
  expect(binsIn(tab, "Top")).toContainEqual(mine(210, 126));

  // A pinned bin stays, also when the user makes the drawer smaller.
  run(tab, { kind: "setPartPinned", placedPartId, pinned: true });
  expect(moveTo(0, 0)).toMatchObject({
    kind: "refused",
    failure: { reason: "fixed-position" },
  });
  run(tab, { kind: "resizeSpace", spaceId, size: sizeMm(300, 200) });
  expect(binsIn(tab, "Top")).toContainEqual(mine(210, 126));

  run(tab, { kind: "setPartPinned", placedPartId, pinned: false });
  expect(moveTo(0, 0).kind).toBe("changed");
  expect(binsIn(tab, "Top")).toContainEqual(mine(0, 0));
  expect(binsIn(tab, "Bottom")).toEqual(bottom);
});
