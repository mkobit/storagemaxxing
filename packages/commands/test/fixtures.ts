import {
  BUILTIN_GRID_TILES,
  BUILTIN_GRIDS,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "@storagemaxxing/catalog/builtinCatalog";
import type {
  Constraint,
  ConstraintRule,
} from "@storagemaxxing/domain/Constraints";
import { EMPTY_HISTORY } from "@storagemaxxing/domain/History";
import {
  areaId,
  constraintId,
  eventId,
  groupId,
  partId,
  placementId,
  projectId,
  surfaceId,
  surfaceShapeId,
  systemId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACEMENT_CONSTRAINTS,
  type CatalogPlacement,
  type Placement,
} from "@storagemaxxing/domain/Placement";
import {
  createEmptyLayout,
  type Surface,
  type SurfaceShape,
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
  gridTiles: BUILTIN_GRID_TILES,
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

export const box = (
  id: string,
  name: string,
  x: number,
  y: number,
): CatalogPlacement => ({
  kind: "catalog",
  id: placementId(id),
  origin: "user",
  partId: partId(name),
  position: at(x, y),
  rotation: 0,
  constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
});

export const HOME = {
  kind: "project",
  projectId: projectId("home"),
} as const;
export const CHEST = groupId("chest");
export const A = surfaceId("a");
export const B = surfaceId("b");
export const C = surfaceId("c");
export const SHAPE = surfaceShapeId("shape");

/** 3 x 2 cells of Gridfinity. */
const shape: SurfaceShape = {
  id: SHAPE,
  name: "Drawer",
  outline: rectMm(0, 0, 126, 84),
  usableHeight: mmToUm(60),
};

export const drawer = (
  id: string,
  placements: readonly Placement[] = [],
  change: Partial<Surface> = {},
): Surface => ({
  id: surfaceId(id),
  groupId: CHEST,
  name: `Drawer ${id}`,
  kind: "drawer",
  shapeId: SHAPE,
  areas: [{ id: areaId("all"), name: "All", outline: shape.outline }],
  obstructions: [],
  layout: { ...createEmptyLayout(), placements },
  ...change,
});

export const rule = (
  id: string,
  value: ConstraintRule,
  scope: Scope = HOME,
): Constraint => ({
  id: constraintId(id),
  scope,
  strength: "hard",
  rule: value,
});

export const systems = (...ids: readonly string[]): ConstraintRule => ({
  kind: "allowedSystems",
  systemIds: ids.map((id) => systemId(id)),
});

export const atLeast = (count: number, name: string): ConstraintRule => ({
  kind: "keepAtLeast",
  partId: partId(name),
  count,
});

/** A chest that permits only Gridfinity. Its boxes are not refilled yet. */
export const chest = (
  surfaces: readonly Surface[] = [drawer("a"), drawer("b")],
  rules: readonly Constraint[] = [rule("systems", systems("gridfinity"))],
): Project => ({
  ...createEmptyProject(projectId("home"), "Home"),
  groups: [{ id: CHEST, name: "Chest" }],
  surfaceShapes: [shape],
  surfaces,
  constraints: rules,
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

/** A plan after a refill, so that it has automatic boxes and grids. */
export const filled = (project: Project = chest()): Plan =>
  planOf(
    run(planOf(project), { kind: "refill", scope: HOME }, 900).plan.project,
  );

export const surfaceOf = (plan: Plan, id: string): Surface => {
  const found = plan.project.surfaces.find((surface) => surface.id === id);
  if (found === undefined) throw new Error(`no surface ${id}`);
  return found;
};

export const boxesOf = (plan: Plan, id: string): readonly Placement[] =>
  surfaceOf(plan, id).layout.placements;

export const boxOf = (plan: Plan, id: string): Placement => {
  const found = plan.project.surfaces
    .flatMap((surface) => surface.layout.placements)
    .find((placement) => placement.id === id);
  if (found === undefined) throw new Error(`no box ${id}`);
  return found;
};

export const autoBoxes = (plan: Plan, id: string): readonly Placement[] =>
  boxesOf(plan, id).filter((placement) => placement.origin === "auto");
