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
import {
  areaId,
  constraintId,
  groupId,
  obstructionId,
  partId,
  placementId,
  projectId,
  surfaceId,
  surfaceShapeId,
  systemId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACEMENT_CONSTRAINTS,
  type Placement,
} from "@storagemaxxing/domain/Placement";
import {
  createEmptyLayout,
  type Obstruction,
  type Surface,
} from "@storagemaxxing/domain/Planning";
import {
  createEmptyProject,
  type Project,
} from "@storagemaxxing/domain/Project";
import { projectScope, type Scope } from "@storagemaxxing/domain/Scope";
import { micrometres, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import type { FillCatalog } from "../src/FillInput";

export const CATALOG: FillCatalog = {
  systems: BUILTIN_SYSTEMS,
  grids: BUILTIN_GRIDS,
  parts: BUILTIN_PARTS,
  gridTiles: BUILTIN_GRID_TILES,
};

export const rectMm = (
  x: number,
  y: number,
  width: number,
  height: number,
): Rect => createRect(mmToUm(x), mmToUm(y), mmToUm(width), mmToUm(height));

export const DRAWER = surfaceId("drawer-1");

export type DrawerOptions = {
  readonly width: number;
  readonly depth: number;
  readonly height?: number;
  readonly areas?: readonly Rect[];
  readonly obstructions?: readonly (readonly [Rect, number?])[];
  readonly placements?: readonly Placement[];
  readonly constraints?: readonly Constraint[];
  /** Number of equal drawers in the chest. */
  readonly drawers?: number;
};

const obstruction = (
  [outline, limit]: readonly [Rect, number?],
  index: number,
): Obstruction => ({
  id: obstructionId(`obstruction-${index}`),
  name: `Obstruction ${index}`,
  outline,
  maxAllowedHeight: limit === undefined ? undefined : mmToUm(limit),
});

/** A chest with drawers of one size. All lengths are in millimetres. */
export const chest = (options: DrawerOptions): Project => {
  const outline = rectMm(0, 0, options.width, options.depth);
  const surface = (index: number): Surface => ({
    id: surfaceId(`drawer-${index + 1}`),
    groupId: groupId("chest"),
    name: `Drawer ${index + 1}`,
    kind: "drawer",
    shapeId: surfaceShapeId("shape"),
    areas: (options.areas ?? [outline]).map((box, at) => ({
      id: areaId(`area-${at}`),
      name: `Area ${at}`,
      outline: box,
    })),
    obstructions: (options.obstructions ?? []).map(obstruction),
    layout: {
      ...createEmptyLayout(),
      placements: index === 0 ? (options.placements ?? []) : [],
    },
  });
  return {
    ...createEmptyProject(projectId("home"), "Home"),
    groups: [{ id: groupId("chest"), name: "Chest" }],
    surfaceShapes: [
      {
        id: surfaceShapeId("shape"),
        name: "Drawer",
        outline,
        usableHeight: mmToUm(options.height ?? 150),
      },
    ],
    surfaces: Array.from({ length: options.drawers ?? 1 }, (_, i) =>
      surface(i),
    ),
    constraints: options.constraints ?? [],
  };
};

export const rule = (
  id: string,
  value: ConstraintRule,
  scope: Scope = projectScope(projectId("home")),
  strength: Constraint["strength"] = "hard",
): Constraint => ({ id: constraintId(id), scope, strength, rule: value });

export const only = (...ids: readonly string[]): Constraint =>
  rule("systems", {
    kind: "allowedSystems",
    systemIds: ids.map((id) => systemId(id)),
  });

export const atLeast = (
  count: number,
  part: string,
  scope?: Scope,
): Constraint =>
  rule(
    `keep-${part}`,
    { kind: "keepAtLeast", partId: partId(part), count },
    scope,
  );

export const userBox = (
  id: string,
  part: string,
  x: number,
  y: number,
): Placement => ({
  kind: "catalog",
  id: placementId(id),
  origin: "user",
  partId: partId(part),
  position: { x: mmToUm(x), y: mmToUm(y) },
  rotation: 0,
  constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
});

export const customBox = (id: string, rect: Rect, height = 20): Placement => ({
  kind: "custom",
  id: placementId(id),
  origin: "user",
  position: { x: micrometres(rect.x), y: micrometres(rect.y) },
  rotation: 0,
  width: rect.width,
  depth: rect.height,
  height: mmToUm(height),
  constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
});

/** The real chest drawer: 24 x 15 3/4 x 6 in. */
export const REAL_DRAWER = { width: 609.6, depth: 400.05, height: 152.4 };
