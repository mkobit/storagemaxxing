import { expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import { systemId } from "@storagemaxxing/domain/Ids";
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

const xOf = ({ position }: PlacedPart): number => position.x;
const yOf = ({ position }: PlacedPart): number => position.y;

test("plan a drawer with a slide, a Gridfinity zone, and an open place", async () => {
  const tab = openTab(newBrowser());
  await createNamed(tab, "Kitchen");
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
  const parts = () => project().spaces[0].layout.placedParts;

  run({
    kind: "addSpace",
    name: "Drawer",
    spaceKind: "drawer",
    spaceType: {
      kind: "new",
      size: {
        width: mmToUm(420),
        depth: mmToUm(294),
        usableHeight: mmToUm(60),
      },
    },
  });
  const spaceId = project().spaces[0].id;

  // The slide uses the last 42 mm at the back, across the full width.
  run({
    kind: "addZone",
    spaceId,
    name: "Slide",
    position: { x: mmToUm(0), y: mmToUm(252) },
    width: mmToUm(420),
    depth: mmToUm(42),
    rules: [
      {
        strength: "hard",
        content: { kind: "maxHeight", maxHeight: mmToUm(0) },
      },
    ],
  });
  // Gridfinity on the left, also below the slide.
  run({
    kind: "addZone",
    spaceId,
    name: "Bins",
    position: { x: mmToUm(0), y: mmToUm(0) },
    width: mmToUm(252),
    depth: mmToUm(294),
    rules: [
      {
        strength: "hard",
        content: {
          kind: "allowedSystems",
          systemIds: [systemId("gridfinity")],
        },
      },
    ],
  });
  // An open place inside the bins, at the front left corner.
  const open: PlanCommand = {
    kind: "addZone",
    spaceId,
    name: "Loose tools",
    position: { x: mmToUm(0), y: mmToUm(0) },
    width: mmToUm(84),
    depth: mmToUm(84),
    rules: [{ strength: "hard", content: { kind: "leaveOpen" } }],
  };
  const beforeOpen = project();
  const { effects } = run(open);
  expect(
    effects.constraintEffects.filter((e) => e.status === "conflict"),
  ).toEqual([]);

  const bins = parts().filter((part) => xOf(part) < mmToUm(252));
  expect(bins.length).toBeGreaterThan(0);
  expect(
    bins.every(
      (part) =>
        part.kind === "catalog" && part.partId.startsWith("gridfinity-"),
    ),
  ).toBe(true);
  expect(
    bins.filter((part) => xOf(part) < mmToUm(84) && yOf(part) < mmToUm(84)),
  ).toEqual([]);
  expect(parts().filter((part) => yOf(part) >= mmToUm(252))).toEqual([]);

  const [{ gaps }] = VIEWS.gaps(project(), { kind: "space", spaceId });
  const reasons = new Set((gaps ?? []).map((gap) => gap.reason));
  expect([reasons.has("reserved"), reasons.has("free")]).toEqual([true, true]);

  // A place that is only partly in the Gridfinity zone is refused by name.
  const [, binsZone] = project().spaces[0].zones;
  expect(
    tab.actions.runCommand({
      ...open,
      position: { x: mmToUm(210), y: mmToUm(0) },
    }),
  ).toMatchObject({
    kind: "refused",
    failure: {
      reason: "zones-conflict",
      conflicts: [{ zoneIds: [binsZone.id, expect.any(String)] }],
    },
  });

  tab.actions.undo();
  expect(project()).toEqual(beforeOpen);
});
