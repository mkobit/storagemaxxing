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

const boxesOf = (tab: PlanStore, drawer: number) =>
  projectOf(tab).surfaces[drawer].layout.placements;

const layoutOf = (tab: PlanStore, drawer: number) =>
  boxesOf(tab, drawer).map(({ position, rotation, ...box }) => [
    box.kind === "catalog" ? box.partId : box.kind,
    position,
    rotation,
  ]);

const chestScope = (tab: PlanStore) => ({
  kind: "group" as const,
  groupId: projectOf(tab).groups[0].id,
});

const boxCount = (tab: PlanStore): number =>
  projectOf(tab).surfaces.reduce(
    (total, surface) => total + surface.layout.placements.length,
    0,
  );

/** The boxes in the BOM. The other rows are grid tiles. */
const bomBoxCount = (tab: PlanStore): number => {
  const containers = new Set(
    CATALOG.parts
      .filter((part) => part.kind === "container")
      .map((part) => String(part.id)),
  );
  return VIEWS.bom(projectOf(tab), chestScope(tab))
    .rows.filter((row) => "partId" in row && containers.has(String(row.partId)))
    .reduce((total, row) => total + row.count, 0);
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
    rule: { kind: "allowedSystems", systemIds: [systemId("gridfinity")] },
  });
  run(tab, {
    kind: "addSurface",
    name: "Top",
    surfaceKind: "drawer",
    groupId,
    shape: { kind: "new", size: DRAWER },
  });
  const { shapeId } = projectOf(tab).surfaces[0];
  run(tab, {
    kind: "addSurface",
    name: "Middle",
    surfaceKind: "drawer",
    groupId,
    shape: { kind: "existing", shapeId },
  });
  run(tab, {
    kind: "addSurface",
    name: "Bottom",
    surfaceKind: "drawer",
    groupId,
    shape: { kind: "existing", shapeId },
  });
  const [top, middle, bottom] = projectOf(tab).surfaces.map((s) => s.id);

  // Each drawer has 14 x 9 full cells, and all of them are used.
  const grid = { width: 14 * 42_000, height: 9 * 42_000 };
  expect(
    projectOf(tab).surfaces.map((s) => s.layout.gridInstallations),
  ).toMatchObject([[{ extent: grid }], [{ extent: grid }], [{ extent: grid }]]);
  expect(
    VIEWS.gaps(projectOf(tab), chestScope(tab)).flatMap(({ gaps }) =>
      (gaps ?? []).filter((gap) => gap.reason === "free"),
    ),
  ).toEqual([]);
  expect(VIEWS.conflicts(projectOf(tab), chestScope(tab))).toEqual([]);

  // Split the baseplate of each drawer for a printer with a bed of 5 x 5 cells.
  projectOf(tab).surfaces.forEach(({ id: surfaceId, layout }) =>
    run(tab, {
      kind: "setGridSplit",
      surfaceId,
      installationId: layout.gridInstallations[0].id,
      split: { kind: "uniformGrid", maxTileCellsX: 5, maxTileCellsY: 5 },
    }),
  );
  const plates = VIEWS.bom(projectOf(tab), chestScope(tab)).rows.flatMap(
    (row) => (row.kind === "gridTile" ? [row] : []),
  );
  expect(
    plates.map(({ cells, count }) => [cells.long, cells.short, count]),
  ).toEqual([
    [4, 4, 3],
    [5, 4, 9],
    [5, 5, 6],
  ]);
  expect(VIEWS.bom(projectOf(tab), chestScope(tab)).notices).toEqual([]);

  // Put one box in the top drawer by hand, and lock it.
  const others = [boxesOf(tab, 1), boxesOf(tab, 2)];
  run(tab, {
    kind: "addBox",
    surfaceId: top,
    part: { kind: "catalog", partId: partId("gridfinity-1x1x1") },
    position: { x: mmToUm(84), y: mmToUm(42) },
  });
  const added = boxesOf(tab, 0).find((box) => box.origin === "user");
  if (added === undefined) throw new Error("no box of the user");
  const locked = run(tab, {
    kind: "setBoxConstraint",
    placementId: added.id,
    constraint: "fixedPosition",
    value: true,
  });
  const mine = boxesOf(tab, 0).find((box) => box.id === added.id);
  expect(mine?.constraints.fixedPosition).toBe(true);
  expect([boxesOf(tab, 1), boxesOf(tab, 2)]).toEqual(others);
  expect(
    tab.actions.runCommand({
      kind: "moveBox",
      placementId: added.id,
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
    kind: "resizeShape",
    shapeId,
    size: { ...DRAWER, width: micrometres(14 * 42_000 - 1) },
  });
  expect(
    resize.effects.surfaceEffects.map(({ surfaceId, change }) => [
      surfaceId,
      change,
    ]),
  ).toEqual([
    [top, "resized"],
    [middle, "resized"],
    [bottom, "resized"],
  ]);
  expect(
    projectOf(tab).surfaces.map((s) =>
      Number(s.layout.gridInstallations[0].extent.width),
    ),
  ).toEqual([13 * 42_000, 13 * 42_000, 13 * 42_000]);
  expect(boxesOf(tab, 0)).toContainEqual(mine!);
  const resized = projectOf(tab);

  // Use the layout of the top drawer in the bottom drawer.
  run(tab, { kind: "copyLayout", fromSurfaceId: top, toSurfaceIds: [bottom] });
  expect(layoutOf(tab, 2)).toEqual(layoutOf(tab, 0));
  expect(layoutOf(tab, 1)).not.toEqual(layoutOf(tab, 0));
  expect(boxesOf(tab, 1)).toEqual(resized.surfaces[1].layout.placements);
  const copied = projectOf(tab);

  // Go one step back, then across two changes of the same drawer, and again
  // to the end.
  expect(tab.actions.undo().kind).toBe("changed");
  expect(projectOf(tab)).toEqual(resized);
  expect(tab.actions.redo().kind).toBe("changed");
  expect(tab.actions.jumpToEvent(locked.event.id).kind).toBe("changed");
  expect(projectOf(tab)).toEqual(beforeResize);
  expect(tab.actions.redo().kind).toBe("changed");
  expect(tab.actions.redo().kind).toBe("changed");
  expect(projectOf(tab)).toEqual(copied);

  // The BOM of the chest has each box, with one row for each size of bin.
  expect(bomBoxCount(tab)).toBe(boxCount(tab));
  expect(
    VIEWS.bomCsv(projectOf(tab), chestScope(tab)).split("\n").length,
  ).toBeGreaterThan(VIEWS.bom(projectOf(tab), chestScope(tab)).rows.length);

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
