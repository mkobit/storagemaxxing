import {
  BUILTIN_GRIDS,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "@storagemaxxing/catalog/builtinCatalog";
import { placedPartFootprint } from "@storagemaxxing/catalog/placedPartFootprint";
import { gridsBelow, mountAt } from "@storagemaxxing/catalog/testing";
import { gridRects } from "@storagemaxxing/domain/gridFrame";
import type { Rule, RuleContent } from "@storagemaxxing/domain/Rules";
import { EMPTY_HISTORY } from "@storagemaxxing/domain/History";
import {
  ruleId,
  eventId,
  groupId,
  partId,
  placedPartId,
  projectId,
  spaceId,
  spaceTypeId,
  systemId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type CatalogPlacedPart,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import {
  createEmptyLayout,
  type Space,
  type SpaceType,
} from "@storagemaxxing/domain/Planning";
import {
  createEmptyProject,
  type Project,
} from "@storagemaxxing/domain/Project";
import type { Scope } from "@storagemaxxing/domain/Scope";
import type { FillCatalog } from "@storagemaxxing/fill/FillInput";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import { applyCommand } from "../src/applyCommand";
import type {
  CommandContext,
  CommandResult,
  LayoutView,
  Plan,
} from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";

const CATALOG: FillCatalog = {
  systems: BUILTIN_SYSTEMS,
  grids: BUILTIN_GRIDS,
  parts: BUILTIN_PARTS,
};

export const VIEW: LayoutView = { catalog: CATALOG };

export const context = (step: number): CommandContext => ({
  ...VIEW,
  eventId: eventId(`event-${step}`),
  timestamp: "2026-12-28T00:00:00.000Z",
  idSeed: `s${step}`,
});

export const rectMm = (
  x: number,
  y: number,
  width: number,
  height: number,
): Rect => createRect(mmToUm(x), mmToUm(y), mmToUm(width), mmToUm(height));

export const at = (x: number, y: number) => ({ x: mmToUm(x), y: mmToUm(y) });

export const size = (width: number, depth: number, height = 60) => ({
  width: mmToUm(width),
  depth: mmToUm(depth),
  usableHeight: mmToUm(height),
});

export const part = (id: string) => ({
  kind: "catalog" as const,
  partId: partId(id),
});

export const customPart = (width: number, depth: number, height = 20) => ({
  kind: "custom" as const,
  width: mmToUm(width),
  depth: mmToUm(depth),
  height: mmToUm(height),
});

export const placed = (
  id: string,
  name: string,
  x: number,
  y: number,
): CatalogPlacedPart => ({
  kind: "catalog",
  id: placedPartId(id),
  origin: "user",
  partId: partId(name),
  mount: mountAt(name, x, y),
  rotation: 0,
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

export const HOME = {
  kind: "project",
  projectId: projectId("home"),
} as const;
export const CHEST = groupId("chest");
export const A = spaceId("a");
export const B = spaceId("b");
export const C = spaceId("c");
export const SPACE_TYPE = spaceTypeId("spaceType");

/** 3 x 2 cells of Gridfinity. */
const spaceType: SpaceType = {
  id: SPACE_TYPE,
  name: "Drawer",
  outline: rectMm(0, 0, 126, 84),
  usableHeight: mmToUm(60),
};

export const drawer = (
  id: string,
  placedParts: readonly PlacedPart[] = [],
  change: Partial<Space> = {},
): Space => ({
  id: spaceId(id),
  groupId: CHEST,
  name: `Drawer ${id}`,
  kind: "drawer",
  spaceTypeId: SPACE_TYPE,
  zones: [],
  layout: {
    ...createEmptyLayout(),
    grids: gridsBelow(placedParts),
    placedParts,
  },
  ...change,
});

export const rule = (
  id: string,
  value: RuleContent,
  scope: Scope = HOME,
): Rule => ({
  id: ruleId(id),
  scope,
  strength: "hard",
  content: value,
});

export const systems = (...ids: readonly string[]): RuleContent => ({
  kind: "allowedSystems",
  systemIds: ids.map((id) => systemId(id)),
});

export const atLeast = (
  count: number,
  name: string,
  per: "total" | "space" = "total",
): RuleContent => ({
  kind: "keepAtLeast",
  partId: partId(name),
  count,
  per,
});

/** A chest that permits only Gridfinity. Its parts are not refilled yet. */
export const chest = (
  spaces: readonly Space[] = [drawer("a"), drawer("b")],
  rules: readonly Rule[] = [rule("systems", systems("gridfinity"))],
): Project => ({
  ...createEmptyProject(projectId("home"), "Home"),
  groups: [{ id: CHEST, name: "Chest" }],
  spaceTypes: [spaceType],
  spaces,
  rules: rules,
});

export const planOf = (project: Project): Plan => ({
  project,
  history: EMPTY_HISTORY,
});

export type Done = Extract<CommandResult, { readonly ok: true }>;

/** The step number gives each command its own event ID and ID seed. */
export const run = (plan: Plan, command: PlanCommand, step?: number): Done => {
  const result = applyCommand(
    plan,
    command,
    context(step ?? plan.history.events.length),
  );
  if (!result.ok) throw new Error(`${command.kind}: ${JSON.stringify(result)}`);
  return result;
};

/** A plan after a refill, so that it has automatic parts and grids. */
export const filled = (project: Project = chest()): Plan =>
  planOf(
    run(planOf(project), { kind: "refill", scope: HOME }, 900).plan.project,
  );

export const spaceOf = (plan: Plan, id: string): Space => {
  const found = plan.project.spaces.find((space) => space.id === id);
  if (found === undefined) throw new Error(`no space ${id}`);
  return found;
};

export const partsOf = (plan: Plan, id: string): readonly PlacedPart[] =>
  spaceOf(plan, id).layout.placedParts;

export const partOf = (plan: Plan, id: string): PlacedPart => {
  const found = plan.project.spaces
    .flatMap((space) => space.layout.placedParts)
    .find((placedPart) => placedPart.id === id);
  if (found === undefined) throw new Error(`no part ${id}`);
  return found;
};

/** The corner and the size of a part on its space, in millimetres. */
export const placeOf = (plan: Plan, id: string) => {
  const space = plan.project.spaces.find(({ layout }) =>
    layout.placedParts.some((item) => item.id === id),
  );
  const footprint = placedPartFootprint(
    partOf(plan, id),
    CATALOG,
    space?.layout.grids ?? [],
  );
  if (!footprint.ok) throw new Error(footprint.reason);
  const { x, y, width, height } = footprint.occupied;
  return {
    x: x / 1_000,
    y: y / 1_000,
    width: width / 1_000,
    depth: height / 1_000,
    rotation: footprint.rotation,
  };
};

export const placesIn = (plan: Plan, id: string) =>
  partsOf(plan, id).map((item) => placeOf(plan, item.id));

/** The cells of the grids of a space, as rectangles on it. */
export const cellsIn = (plan: Plan, id: string): readonly (readonly Rect[])[] =>
  spaceOf(plan, id).layout.grids.map((grid) => {
    const pitch = CATALOG.grids.find((item) => item.id === grid.gridId)?.pitch;
    if (pitch === undefined) throw new Error("unknown grid");
    return gridRects(grid, pitch);
  });

export const autoParts = (plan: Plan, id: string): readonly PlacedPart[] =>
  partsOf(plan, id).filter((placedPart) => placedPart.origin === "auto");
