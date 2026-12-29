import {
  BUILTIN_GRIDS,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "@storagemaxxing/catalog/builtinCatalog";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import { gridsBelow, mountAt } from "@storagemaxxing/catalog/testing";
import type { Rule, RuleContent } from "@storagemaxxing/domain/Rules";
import {
  ruleId,
  groupId,
  partId,
  placedPartId,
  projectId,
  spaceId,
  spaceTypeId,
  systemId,
  zoneId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import { createEmptyLayout, type Space } from "@storagemaxxing/domain/Planning";
import {
  createEmptyProject,
  type Project,
} from "@storagemaxxing/domain/Project";
import {
  projectScope,
  zoneScope,
  type Scope,
} from "@storagemaxxing/domain/Scope";
import type { Zone } from "@storagemaxxing/domain/Zone";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect, type Rect } from "@storagemaxxing/geometry/Outline";
import type { FillCatalog } from "../src/FillInput";

export const CATALOG: FillCatalog = {
  systems: BUILTIN_SYSTEMS,
  grids: BUILTIN_GRIDS,
  parts: BUILTIN_PARTS,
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
  /** `zone-0`, `zone-1`, and so on, without a rule. */
  readonly zones?: readonly Rect[];
  /** Zones with only a maximum height. Without a number, it is 0. */
  readonly limits?: readonly (readonly [Rect, number?])[];
  readonly placedParts?: readonly PlacedPart[];
  readonly rules?: readonly Rule[];
  /** Number of equal drawers in the chest. */
  readonly drawers?: number;
};

const zonesOf = ({ zones = [], limits = [] }: DrawerOptions): readonly Zone[] =>
  [
    ...zones.map((outline, at) => [`zone-${at}`, outline] as const),
    ...limits.map(([outline], at) => [`limit-${at}`, outline] as const),
  ].map(([id, outline]) => ({ id: zoneId(id), name: id, outline }));

const limitRules = (space: Space, { limits = [] }: DrawerOptions) =>
  limits.map(([, limit = 0], at): Rule => ({
    id: ruleId(`${space.id}-limit-${at}`),
    scope: zoneScope(space.id, zoneId(`limit-${at}`)),
    strength: "hard",
    content: { kind: "maxHeight", maxHeight: mmToUm(limit) },
  }));

/** A chest with drawers of one size. All lengths are in millimetres. */
export const chest = (options: DrawerOptions): Project => {
  const outline = rectMm(0, 0, options.width, options.depth);
  const space = (index: number): Space => ({
    id: spaceId(`drawer-${index + 1}`),
    groupId: groupId("chest"),
    name: `Drawer ${index + 1}`,
    kind: "drawer",
    spaceTypeId: spaceTypeId("spaceType"),
    zones: zonesOf(options),
    layout: {
      ...createEmptyLayout(),
      grids: index === 0 ? gridsBelow(options.placedParts ?? []) : [],
      placedParts: index === 0 ? (options.placedParts ?? []) : [],
    },
  });
  const spaces = Array.from({ length: options.drawers ?? 1 }, (_, i) =>
    space(i),
  );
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
    spaces,
    rules: [
      ...(options.rules ?? []),
      ...spaces.flatMap((item) => limitRules(item, options)),
    ],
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
    { kind: "keepAtLeast", partId: partId(part), count, per: "total" },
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
  mount: mountAt(part, x, y),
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
  mount: { kind: "loose", position: createUmPoint(rect.x, rect.y) },
  rotation: 0,
  width: rect.width,
  depth: rect.height,
  height: mmToUm(height),
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

/** The real chest drawer: 24 x 15 3/4 x 6 in. */
export const REAL_DRAWER = { width: 609.6, depth: 400.05, height: 152.4 };
