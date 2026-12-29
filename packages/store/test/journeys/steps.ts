import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import type { PlanCommand } from "@storagemaxxing/commands/PlanCommand";
import {
  partId,
  systemId,
  type PartId,
  type SystemId,
} from "@storagemaxxing/domain/Ids";
import { importedPackId } from "@storagemaxxing/domain/ImportedSystem";
import type { InventoryType } from "@storagemaxxing/domain/Inventory";
import type { RuleContent } from "@storagemaxxing/domain/Rules";
import type { Scope } from "@storagemaxxing/domain/Scope";
import { drawerBins } from "@storagemaxxing/domain/testing";
import { inchesToUm, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import type { PlanStore } from "../../src/PlanStore";
import { createPlanViews, type ViewScope } from "../../src/planViews";
import {
  CATALOG,
  createNamed,
  newBrowser,
  openPlan,
  openTab,
} from "../plan-fixtures";

// The steps make commands and read what the user sees. A journey runs each
// command and has each assertion itself.

export const VIEWS = createPlanViews({ catalog: CATALOG });

export const GRIDFINITY = systemId("gridfinity");
export const SCHALLER = systemId("schaller");
export const BASEPLATE = partId("gridfinity-baseplate-thin");
export const SMALL_BIN = partId("gridfinity-1x1x1");

/** The pack of 25 drawer bins of the system `drawerBins`. */
export const PACK_OF_25: InventoryType = {
  kind: "pack",
  packId: importedPackId(drawerBins.id, "25"),
};

export const sizeMm = (width: number, depth: number, height = 60) => ({
  width: mmToUm(width),
  depth: mmToUm(depth),
  usableHeight: mmToUm(height),
});

/** A drawer of the chest of the owner: 24 x 15 3/4 x 6 in. */
export const CHEST_DRAWER = {
  width: inchesToUm(24),
  depth: inchesToUm(15.75),
  usableHeight: inchesToUm(6),
};

export const at = (x: number, y: number) => ({ x: mmToUm(x), y: mmToUm(y) });

export const newProject = async () => {
  const browser = newBrowser();
  const tab = openTab(browser);
  const id = await createNamed(tab, "Home");
  return {
    browser,
    tab,
    id,
    everywhere: { kind: "project", projectId: id },
  } as const;
};

export const projectOf = (tab: PlanStore) => {
  const plan = openPlan(tab);
  if (plan === null) throw new Error("no open project");
  return plan.project;
};

/** Do something that must change the plan. */
export const run = (tab: PlanStore, command: PlanCommand) => {
  const outcome = tab.actions.runCommand(command);
  if (outcome.kind !== "changed") {
    throw new Error(`${command.kind}: ${JSON.stringify(outcome)}`);
  }
  return outcome;
};

export const drawer = (tab: PlanStore, name: string) => {
  const found = projectOf(tab).spaces.find((space) => space.name === name);
  if (found === undefined) throw new Error(`no drawer ${name}`);
  return found;
};

export const addDrawer = (
  name: string,
  size: ReturnType<typeof sizeMm>,
): Extract<PlanCommand, { readonly kind: "addSpace" }> => ({
  kind: "addSpace",
  name,
  spaceKind: "drawer",
  spaceType: { kind: "new", size },
});

export const addRule = (scope: Scope, content: RuleContent): PlanCommand => ({
  kind: "addRule",
  scope,
  strength: "hard",
  content,
});

/** "Must use these systems", for a rule or a zone. */
export const mustUse = (...systemIds: readonly SystemId[]): RuleContent => ({
  kind: "allowedSystems",
  systemIds,
});

/** Something to buy, which is in the inventory but not at home. */
export const addToInventory = (
  type: InventoryType,
  count: number,
): PlanCommand => ({ kind: "addInventoryItem", type, count, owned: false });

export const addBin = (
  tab: PlanStore,
  name: string,
  bin: PartId,
  position: ReturnType<typeof at>,
): PlanCommand => ({
  kind: "addPart",
  spaceId: drawer(tab, name).id,
  part: { kind: "catalog", partId: bin },
  position,
});

/** The bins on the drawing of a drawer: what each one is, and where, in mm. */
export const binsIn = (tab: PlanStore, name: string) => {
  const { placedParts, grids } = drawer(tab, name).layout;
  const catalog = projectCatalog(projectOf(tab), CATALOG);
  return placedParts.map((part) => {
    const footprint = placedPartFootprint(part, catalog, grids);
    if (!footprint.ok) throw new Error(footprint.reason);
    return {
      bin: part.kind === "catalog" ? String(part.partId) : part.kind,
      x: footprint.occupied.x / 1000,
      y: footprint.occupied.y / 1000,
      rotation: footprint.rotation,
    };
  });
};

const sum = (values: readonly number[]): number =>
  values.reduce((total, value) => total + value, 0);

/** How many parts of the inventory are placed and left over, and why. */
export const inventoryUse = (tab: PlanStore) => {
  const usage = VIEWS.partUsage(projectOf(tab));
  return {
    used: sum(usage.map((item) => item.used)),
    left: sum(usage.map((item) => item.left)),
    reasons: [...new Set(usage.flatMap((item) => item.leftOverReason ?? []))],
  };
};

/** The reasons of the unused area. */
export const unusedReasons = (tab: PlanStore, scope: ViewScope) => [
  ...new Set(
    VIEWS.gaps(projectOf(tab), scope).flatMap(({ gaps }) =>
      (gaps ?? []).map((gap) => gap.reason),
    ),
  ),
];
