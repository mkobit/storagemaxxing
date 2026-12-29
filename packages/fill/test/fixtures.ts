import {
  BUILTIN_GRID_TILES,
  BUILTIN_GRIDS,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "@storagemaxxing/catalog/builtinCatalog";
import type { Rule, RuleContent } from "@storagemaxxing/domain/Rules";
import {
  areaId,
  ruleId,
  groupId,
  obstructionId,
  partId,
  placedPartId,
  projectId,
  spaceId,
  spaceTypeId,
  systemId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import {
  createEmptyLayout,
  type Obstruction,
  type Space,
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

export const DRAWER = spaceId("drawer-1");

export type DrawerOptions = {
  readonly width: number;
  readonly depth: number;
  readonly height?: number;
  readonly areas?: readonly Rect[];
  readonly obstructions?: readonly (readonly [Rect, number?])[];
  readonly placedParts?: readonly PlacedPart[];
  readonly rules?: readonly Rule[];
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
  const space = (index: number): Space => ({
    id: spaceId(`drawer-${index + 1}`),
    groupId: groupId("chest"),
    name: `Drawer ${index + 1}`,
    kind: "drawer",
    spaceTypeId: spaceTypeId("spaceType"),
    areas: (options.areas ?? [outline]).map((box, at) => ({
      id: areaId(`area-${at}`),
      name: `Area ${at}`,
      outline: box,
    })),
    obstructions: (options.obstructions ?? []).map(obstruction),
    layout: {
      ...createEmptyLayout(),
      placedParts: index === 0 ? (options.placedParts ?? []) : [],
    },
  });
  return {
    ...createEmptyProject(projectId("home"), "Home"),
    groups: [{ id: groupId("chest"), name: "Chest" }],
    spaceTypes: [
      {
        id: spaceTypeId("spaceType"),
        name: "Drawer",
        outline,
        usableHeight: mmToUm(options.height ?? 150),
      },
    ],
    spaces: Array.from({ length: options.drawers ?? 1 }, (_, i) => space(i)),
    rules: options.rules ?? [],
  };
};

export const rule = (
  id: string,
  value: RuleContent,
  scope: Scope = projectScope(projectId("home")),
  strength: Rule["strength"] = "hard",
): Rule => ({ id: ruleId(id), scope, strength, content: value });

export const only = (...ids: readonly string[]): Rule =>
  rule("systems", {
    kind: "allowedSystems",
    systemIds: ids.map((id) => systemId(id)),
  });

export const atLeast = (count: number, part: string, scope?: Scope): Rule =>
  rule(
    `keep-${part}`,
    { kind: "keepAtLeast", partId: partId(part), count },
    scope,
  );

export const userPart = (
  id: string,
  part: string,
  x: number,
  y: number,
): PlacedPart => ({
  kind: "catalog",
  id: placedPartId(id),
  origin: "user",
  partId: partId(part),
  position: { x: mmToUm(x), y: mmToUm(y) },
  rotation: 0,
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

export const customPart = (
  id: string,
  rect: Rect,
  height = 20,
): PlacedPart => ({
  kind: "custom",
  id: placedPartId(id),
  origin: "user",
  position: { x: micrometres(rect.x), y: micrometres(rect.y) },
  rotation: 0,
  width: rect.width,
  depth: rect.height,
  height: mmToUm(height),
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

/** The real chest drawer: 24 x 15 3/4 x 6 in. */
export const REAL_DRAWER = { width: 609.6, depth: 400.05, height: 152.4 };
