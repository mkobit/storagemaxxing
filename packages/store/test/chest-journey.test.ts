import { expect, test } from "bun:test";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import { partId, systemId } from "@storagemaxxing/domain/Ids";
import type { Project } from "@storagemaxxing/domain/Project";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import { micrometres, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import type { PlanStore } from "../src/PlanStore";
import { createPlanViews } from "../src/planViews";
import {
  CATALOG,
  createNamed,
  newBrowser,
  openPlan,
  openTab,
} from "./plan-fixtures";

/** 24 x 15 3/4 x 6 in, a drawer of the chest of the owner. */
const DRAWER = {
  width: micrometres(609_600),
  depth: micrometres(400_050),
  usableHeight: micrometres(152_400),
};

const VIEWS = createPlanViews({ catalog: CATALOG });

const projectOf = (tab: PlanStore): Project => {
  const plan = openPlan(tab);
  if (plan === null) throw new Error("no open project");
  return plan.project;
};

/** Run a command that must change the plan, and give its event and effects. */
const run = (tab: PlanStore, command: PlanCommand) => {
  const outcome = tab.actions.runCommand(command);
  if (outcome.kind !== "changed") {
    throw new Error(`${command.kind}: ${JSON.stringify(outcome)}`);
  }
  expect(validateProject(projectOf(tab))).toEqual([]);
  return outcome;
};

const partsOf = (tab: PlanStore, drawer: number) =>
  projectOf(tab).spaces[drawer].layout.placedParts;

const layoutOf = (tab: PlanStore, drawer: number) =>
  partsOf(tab, drawer).map(({ position, rotation, ...part }) => [
    part.kind === "catalog" ? part.partId : part.kind,
    position,
    rotation,
  ]);

const chestScope = (tab: PlanStore) => ({
  kind: "group" as const,
  groupId: projectOf(tab).groups[0].id,
});

const partCount = (tab: PlanStore): number =>
  projectOf(tab).spaces.reduce(
    (total, space) => total + space.layout.placedParts.length,
    0,
  );

/** The parts in the BOM. The other items are grid tiles. */
const bomPartCount = (tab: PlanStore): number => {
  const containers = new Set(
    CATALOG.parts
      .filter((part) => part.kind === "container")
      .map((part) => String(part.id)),
  );
  return VIEWS.bom(projectOf(tab), chestScope(tab))
    .items.filter(
      (item) => "partId" in item && containers.has(String(item.partId)),
    )
    .reduce((total, item) => total + item.count, 0);
};

test("plan a chest of three drawers from an empty project to a saved plan", async () => {
  const browser = newBrowser();
  const tab = openTab(browser);
  const id = await createNamed(tab, "Home");

  // Describe the chest: one size, three drawers.
  run(tab, { kind: "changeUnits", displayUnit: "in" });
  run(tab, { kind: "addGroup", name: "Chest" });
  const { groupId } = chestScope(tab);
  run(tab, {
    kind: "addRule",
    scope: { kind: "group", groupId },
    strength: "hard",
    content: { kind: "allowedSystems", systemIds: [systemId("gridfinity")] },
  });
  run(tab, {
    kind: "addSpace",
    name: "Top",
    spaceKind: "drawer",
    groupId,
    spaceType: { kind: "new", size: DRAWER },
  });
  const { spaceTypeId } = projectOf(tab).spaces[0];
  run(tab, {
    kind: "addSpace",
    name: "Middle",
    spaceKind: "drawer",
    groupId,
    spaceType: { kind: "existing", spaceTypeId },
  });
  run(tab, {
    kind: "addSpace",
    name: "Bottom",
    spaceKind: "drawer",
    groupId,
    spaceType: { kind: "existing", spaceTypeId },
  });
  const [top, middle, bottom] = projectOf(tab).spaces.map((s) => s.id);

  // Each drawer has 14 x 9 full cells, and all of them are used.
  const grid = { width: 14 * 42_000, height: 9 * 42_000 };
  expect(
    projectOf(tab).spaces.map((s) => s.layout.gridInstallations),
  ).toMatchObject([[{ extent: grid }], [{ extent: grid }], [{ extent: grid }]]);
  expect(
    VIEWS.gaps(projectOf(tab), chestScope(tab)).flatMap(({ gaps }) =>
      (gaps ?? []).filter((gap) => gap.reason === "free"),
    ),
  ).toEqual([]);
  expect(VIEWS.conflicts(projectOf(tab), chestScope(tab))).toEqual([]);

  // Split the baseplate of each drawer for a printer with a bed of 5 x 5 cells.
  projectOf(tab).spaces.forEach(({ id: spaceId, layout }) =>
    run(tab, {
      kind: "setGridSplit",
      spaceId,
      installationId: layout.gridInstallations[0].id,
      split: { kind: "uniformGrid", maxTileCellsX: 5, maxTileCellsY: 5 },
    }),
  );
  const plates = VIEWS.bom(projectOf(tab), chestScope(tab)).items.flatMap(
    (item) => (item.kind === "gridTile" ? [item] : []),
  );
  expect(
    plates.map(({ cells, count }) => [cells.long, cells.short, count]),
  ).toEqual([
    [4, 4, 3],
    [5, 4, 9],
    [5, 5, 6],
  ]);
  expect(VIEWS.bom(projectOf(tab), chestScope(tab)).notices).toEqual([]);

  // Put one part in the top drawer by hand, and fix its position.
  const others = [partsOf(tab, 1), partsOf(tab, 2)];
  run(tab, {
    kind: "addPart",
    spaceId: top,
    part: { kind: "catalog", partId: partId("gridfinity-1x1x1") },
    position: { x: mmToUm(84), y: mmToUm(42) },
  });
  const added = partsOf(tab, 0).find((part) => part.origin === "user");
  if (added === undefined) throw new Error("no part of the user");
  const fixed = run(tab, {
    kind: "setPartSetting",
    placedPartId: added.id,
    setting: "fixedPosition",
    value: true,
  });
  const mine = partsOf(tab, 0).find((part) => part.id === added.id);
  expect(mine?.settings.fixedPosition).toBe(true);
  expect([partsOf(tab, 1), partsOf(tab, 2)]).toEqual(others);
  expect(
    tab.actions.runCommand({
      kind: "movePart",
      placedPartId: added.id,
      position: { x: mmToUm(0), y: mmToUm(0) },
    }),
  ).toMatchObject({ kind: "refused", failure: { reason: "fixed-position" } });

  // A refill of a plan that is up to date changes nothing.
  expect(
    tab.actions.runCommand({ kind: "refill", scope: chestScope(tab) }),
  ).toEqual({ kind: "unchanged", reason: "no-change" });
  const beforeResize = projectOf(tab);

  // The drawers are smaller than the user thought. All three change.
  const resize = run(tab, {
    kind: "resizeSpaceType",
    spaceTypeId,
    size: { ...DRAWER, width: micrometres(14 * 42_000 - 1) },
  });
  expect(
    resize.effects.spaceEffects.map(({ spaceId, change }) => [spaceId, change]),
  ).toEqual([
    [top, "resized"],
    [middle, "resized"],
    [bottom, "resized"],
  ]);
  expect(
    projectOf(tab).spaces.map((s) =>
      Number(s.layout.gridInstallations[0].extent.width),
    ),
  ).toEqual([13 * 42_000, 13 * 42_000, 13 * 42_000]);
  expect(partsOf(tab, 0)).toContainEqual(mine!);
  const resized = projectOf(tab);

  // Use the layout of the top drawer in the bottom drawer.
  run(tab, { kind: "copyLayout", fromSpaceId: top, toSpaceIds: [bottom] });
  expect(layoutOf(tab, 2)).toEqual(layoutOf(tab, 0));
  expect(layoutOf(tab, 1)).not.toEqual(layoutOf(tab, 0));
  expect(partsOf(tab, 1)).toEqual(resized.spaces[1].layout.placedParts);
  const copied = projectOf(tab);

  // Go one step back, then across two changes of the same drawer, and again
  // to the end.
  expect(tab.actions.undo().kind).toBe("changed");
  expect(projectOf(tab)).toEqual(resized);
  expect(tab.actions.redo().kind).toBe("changed");
  expect(tab.actions.jumpToEvent(fixed.event.id).kind).toBe("changed");
  expect(projectOf(tab)).toEqual(beforeResize);
  expect(tab.actions.redo().kind).toBe("changed");
  expect(tab.actions.redo().kind).toBe("changed");
  expect(projectOf(tab)).toEqual(copied);

  // The BOM of the chest has each part, with one item for each size of bin.
  expect(bomPartCount(tab)).toBe(partCount(tab));
  expect(
    VIEWS.bomCsv(projectOf(tab), chestScope(tab)).split("\n").length,
  ).toBeGreaterThan(VIEWS.bom(projectOf(tab), chestScope(tab)).items.length);

  // Go one step back, save, and load the plan in a new tab.
  tab.actions.undo();
  expect(await tab.actions.saveNow()).toMatchObject({ kind: "saved" });
  const later = openTab(browser, "later");
  expect(await later.actions.openProject(id)).toEqual({
    ok: true,
    projectId: id,
    issues: [],
    historyStatus: { kind: "complete" },
  });
  expect(openPlan(later)).toEqual(openPlan(tab));
  expect(later.actions.redo().kind).toBe("changed");
  expect(projectOf(later)).toEqual(copied);
});
