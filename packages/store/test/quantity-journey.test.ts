import { expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import { partId, systemId } from "@storagemaxxing/domain/Ids";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createPlanViews } from "../src/planViews";
import {
  CATALOG,
  createNamed,
  newBrowser,
  openPlan,
  openTab,
} from "./plan-fixtures";

const VIEWS = createPlanViews({ catalog: CATALOG });

test("ask for small bins in total and in each drawer, and see where they are", async () => {
  const browser = newBrowser();
  const tab = openTab(browser);
  const id = await createNamed(tab, "Office");
  const project = () => {
    const plan = openPlan(tab);
    if (plan === null) throw new Error("no open project");
    return plan.project;
  };
  const run = (command: PlanCommand) => {
    const outcome = tab.actions.runCommand(command);
    if (outcome.kind !== "changed") throw new Error(JSON.stringify(outcome));
    return outcome;
  };
  const scope = { kind: "project", projectId: id } as const;
  const results = () =>
    VIEWS.quantities(project(), scope).map(({ isMet, spaces }) => [
      isMet,
      spaces.map((space) => space.placedPartIds.length),
    ]);

  run({
    kind: "addRule",
    scope,
    strength: "hard",
    content: { kind: "allowedSystems", systemIds: [systemId("gridfinity")] },
  });
  // Three drawers of 2 x 1 cells.
  const size = {
    width: mmToUm(84),
    depth: mmToUm(42),
    usableHeight: mmToUm(60),
  };
  ["Top", "Middle", "Bottom"].forEach((name) =>
    run({
      kind: "addSpace",
      name,
      spaceKind: "drawer",
      spaceType: { kind: "new", size },
    }),
  );

  const content = {
    kind: "keepAtLeast",
    partId: partId("gridfinity-1x1x1"),
    count: 6,
    per: "total",
  } as const;
  const added = run({ kind: "addRule", scope, strength: "hard", content });
  expect(added.effects.constraintEffects.map((e) => e.status)).toEqual([
    "satisfied",
    "satisfied",
  ]);
  expect(results()).toEqual([[true, [2, 2, 2]]]);

  // Three in each drawer do not fit, and each drawer is named.
  const rule = project().rules[1];
  const changed = run({
    kind: "changeRule",
    ruleId: rule.id,
    content: { ...content, count: 3, per: "space" },
  });
  expect(
    changed.effects.constraintEffects.flatMap((effect) =>
      effect.status === "violated" ? [[effect.reason, effect.spaceId]] : [],
    ),
  ).toEqual(project().spaces.map((space) => ["count-not-met", space.id]));
  expect(results()).toEqual([[false, [2, 2, 2]]]);

  // One drawer cannot have a count in each drawer.
  const [{ id: spaceId }] = project().spaces;
  expect(
    tab.actions.runCommand({
      kind: "changeRule",
      ruleId: rule.id,
      scope: { kind: "space", spaceId },
    }),
  ).toMatchObject({
    kind: "refused",
    failure: { reason: "per-space-not-allowed" },
  });

  // The rule and its result are the same after a save and a load.
  expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });
  const later = openTab(browser, "later");
  await later.actions.openProject(id);
  expect(openPlan(later)).toEqual(openPlan(tab));

  tab.actions.undo();
  expect(results()).toEqual([[true, [2, 2, 2]]]);
});
