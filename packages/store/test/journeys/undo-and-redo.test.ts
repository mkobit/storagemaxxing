import { expect, test } from "bun:test";
import {
  addBin,
  addDrawer,
  addRule,
  at,
  drawer,
  GRIDFINITY,
  newProject,
  projectOf,
  run,
  sizeMm,
  SMALL_BIN,
  mustUse,
} from "./steps";

test("go back and forward through the changes of a drawer", async () => {
  const { tab, everywhere } = await newProject();
  const empty = projectOf(tab);
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  run(tab, addDrawer("Top", sizeMm(420, 294)));
  const added = run(tab, addBin(tab, "Top", SMALL_BIN, at(84, 42)));
  const withBin = projectOf(tab);
  const spaceId = drawer(tab, "Top").id;
  run(tab, { kind: "resizeSpace", spaceId, size: sizeMm(300, 200) });
  const smaller = projectOf(tab);
  run(tab, { kind: "renameSpace", spaceId, name: "Pens" });
  const renamed = projectOf(tab);

  expect(tab.actions.undo().kind).toBe("changed");
  expect(projectOf(tab)).toEqual(smaller);
  expect(tab.actions.redo().kind).toBe("changed");
  expect(projectOf(tab)).toEqual(renamed);

  // Select a change in the history, then go to the end again.
  expect(tab.actions.jumpToEvent(added.event.id).kind).toBe("changed");
  expect(projectOf(tab)).toEqual(withBin);
  tab.actions.redo();
  tab.actions.redo();
  expect(projectOf(tab)).toEqual(renamed);
  expect(tab.actions.redo()).toEqual({
    kind: "unchanged",
    reason: "nothing-to-redo",
  });

  Array.from({ length: 5 }).forEach(() => tab.actions.undo());
  expect(projectOf(tab)).toEqual(empty);

  // A new change replaces the changes that the user took back.
  run(tab, addDrawer("Desk", sizeMm(300, 200)));
  expect(tab.actions.redo().kind).toBe("unchanged");
});
