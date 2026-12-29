import { expect, test } from "bun:test";
import {
  addDrawer,
  addRule,
  binsIn,
  drawer,
  GRIDFINITY,
  newProject,
  projectOf,
  run,
  SCHALLER,
  sizeMm,
  SMALL_BIN,
  mustUse,
  VIEWS,
} from "./steps";

test("the project uses Gridfinity, but one drawer uses Schaller", async () => {
  const { tab, everywhere } = await newProject();
  run(tab, addDrawer("Top", sizeMm(168, 126)));
  run(tab, addDrawer("Bottom", sizeMm(168, 126)));
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  const bottom = { kind: "space", spaceId: drawer(tab, "Bottom").id } as const;
  run(tab, addRule(bottom, mustUse(SCHALLER)));

  const systemsIn = (name: string) => [
    ...new Set(binsIn(tab, name).map(({ bin }) => bin.split("-")[0])),
  ];
  expect([systemsIn("Top"), systemsIn("Bottom")]).toEqual([
    ["gridfinity"],
    ["schaller"],
  ]);
});

test("keep at least six small bins in total, or three in each drawer", async () => {
  const { tab, everywhere } = await newProject();
  const names = ["Top", "Middle", "Bottom"];
  run(tab, addRule(everywhere, mustUse(GRIDFINITY)));
  // Each drawer has 2 x 1 cells.
  names.forEach((name) => run(tab, addDrawer(name, sizeMm(84, 42))));
  const keepAtLeast = {
    kind: "keepAtLeast",
    partId: SMALL_BIN,
    count: 6,
    per: "total",
  } as const;
  /** Met or not met, and the number in each drawer. */
  const results = () =>
    VIEWS.quantities(projectOf(tab), everywhere).map(({ isMet, spaces }) => [
      isMet,
      ...spaces.map(({ placedPartIds }) => placedPartIds.length),
    ]);

  const added = run(tab, addRule(everywhere, keepAtLeast));
  expect(
    added.effects.constraintEffects.every((e) => e.status === "satisfied"),
  ).toBe(true);
  expect(results()).toEqual([[true, 2, 2, 2]]);

  // Three do not fit in a drawer, and each drawer is named.
  const ruleId = projectOf(tab).rules[1].id;
  run(tab, {
    kind: "changeRule",
    ruleId,
    content: { ...keepAtLeast, count: 3, per: "space" },
  });
  expect(VIEWS.conflicts(projectOf(tab), everywhere)).toMatchObject(
    names.map((name) => ({
      reason: "count-not-met",
      spaceId: drawer(tab, name).id,
    })),
  );
  expect(results()).toEqual([[false, 2, 2, 2]]);

  // "In each drawer" has no meaning for one drawer.
  const top = { kind: "space", spaceId: drawer(tab, "Top").id } as const;
  expect(
    tab.actions.runCommand({ kind: "changeRule", ruleId, scope: top }),
  ).toMatchObject({
    kind: "refused",
    failure: { reason: "per-space-not-allowed" },
  });

  tab.actions.undo();
  expect(results()).toEqual([[true, 2, 2, 2]]);
});
