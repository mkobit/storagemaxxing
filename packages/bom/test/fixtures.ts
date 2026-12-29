import type { BomCatalog } from "@storagemaxxing/bom/BomCatalog";
import { GridSchema } from "@storagemaxxing/catalog/Grid";
import {
  HardwareRuleSchema,
  type HardwareRule,
} from "@storagemaxxing/domain/HardwareRule";
import { PartSchema } from "@storagemaxxing/domain/Part";
import { SystemSchema } from "@storagemaxxing/domain/System";
import type { Base, LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import {
  gridId,
  groupId,
  layoutGridId,
  partId,
  placedPartId,
  projectId,
  spaceId,
  spaceTypeId,
} from "@storagemaxxing/domain/Ids";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type CatalogPlacedPart,
  type CustomPlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import {
  createEmptyLayout,
  type Layout,
  type Space,
} from "@storagemaxxing/domain/Planning";
import {
  createEmptyProject,
  type Project,
} from "@storagemaxxing/domain/Project";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";

const attribution = {
  author: "test",
  sourceUrl: "https://example.com/source",
  license: "CC0-1.0",
};

const entry = (id: string, name: string) => ({
  id,
  systemId: "sys",
  name,
  attribution,
  evidence: { footprint: "verified", height: "unverified" },
  clearancePerSide: 0,
  params: {},
  hardware: [],
  links: [],
});

export const seamRule = (perSeamCell = 1, offset = -1): HardwareRule =>
  HardwareRuleSchema.parse({
    kind: "seamConnector",
    item: {
      id: "connector",
      name: "Connector",
      links: [
        { kind: "store", label: "Shop", url: "https://example.com/connector" },
      ],
      price: { amountCents: 10, currency: "USD", status: "estimated" },
    },
    perSeamCell,
    offset,
  });

export const mountRule: HardwareRule = HardwareRuleSchema.parse({
  kind: "perimeterMount",
  item: { id: "screw", name: "Screw", links: [] },
  spacingCells: 4,
  minimumCount: 2,
});

export const junctionRule: HardwareRule = HardwareRuleSchema.parse({
  kind: "wallIntersection",
  item: { id: "tee", name: "Tee", links: [] },
  junction: "T",
  count: 1,
});

export const testCatalog = (
  baseRules: readonly HardwareRule[] = [seamRule()],
  systemRules: readonly HardwareRule[] = [],
): BomCatalog => ({
  systems: [
    SystemSchema.parse({
      id: "sys",
      name: "System",
      attribution,
      gridIds: ["grid"],
      hardware: systemRules,
      packs: [],
      links: [],
    }),
  ],
  grids: [
    GridSchema.parse({
      id: "grid",
      name: "Grid",
      pitch: 28_000,
      pitchEvidence: "verified",
      clearancePerSide: 0,
      attribution,
    }),
  ],
  parts: [
    PartSchema.parse({
      ...entry("bin", "Bin"),
      kind: "container",
      mounts: [{ kind: "loose" }],
      sku: "B-1",
      size: { width: 101_600, depth: 50_800, height: 25_400 },
      links: [
        { kind: "store", label: "Shop", url: "https://example.com/bin" },
        { kind: "generator", label: "Make", url: "https://example.com/make" },
      ],
      price: { amountCents: 125, currency: "USD", status: "known" },
    }),
    PartSchema.parse({
      ...entry("box", "Box"),
      kind: "container",
      mounts: [{ kind: "loose" }],
      size: { width: 10_000, depth: 10_000, height: 10_000 },
      price: { amountCents: 40, currency: "USD", status: "estimated" },
    }),
    PartSchema.parse({
      ...entry("tray", "Tray"),
      kind: "container",
      mounts: [{ kind: "loose" }],
      size: { width: 20_000, depth: 20_000, height: 10_000 },
      params: {
        lip: {
          kind: "length",
          default: 2_540,
          min: 1_270,
          max: 5_080,
        },
        slots: { kind: "integer", default: 2, min: 1, max: 4 },
      },
    }),
    PartSchema.parse({
      ...entry("plate", "Baseplate"),
      kind: "base",
      gridId: "grid",
      thickness: 4_000,
      hardware: baseRules,
    }),
  ],
});

const shared = (id: string) => ({
  id: placedPartId(id),
  origin: "auto" as const,
  mount: {
    kind: "loose" as const,
    position: createUmPoint(micrometres(0), micrometres(0)),
  },
  rotation: 0 as const,
  settings: DEFAULT_PLACED_PART_SETTINGS,
});

export const catalogPart = (
  id: string,
  part: string,
  extra: Partial<CatalogPlacedPart> = {},
): CatalogPlacedPart => ({
  ...shared(id),
  kind: "catalog",
  partId: partId(part),
  ...extra,
});

export const customPart = (
  id: string,
  [width, depth, height]: readonly [number, number, number],
  extra: Partial<CustomPlacedPart> = {},
): CustomPlacedPart => ({
  ...shared(id),
  kind: "custom",
  width: micrometres(width),
  depth: micrometres(depth),
  height: micrometres(height),
  ...extra,
});

/** A base with plates of 5 by 5 cells of 28 mm or smaller. */
export const baseOn = (extra: Partial<Base> = {}): Base => ({
  id: placedPartId("base"),
  partId: partId("plate"),
  largestPlate: { x: 5, y: 5 },
  ...extra,
});

/** A grid of `x` by `y` cells of 28 mm with a base. */
export const gridOf = (
  x: number,
  y: number,
  extra: Partial<LayoutGrid> = {},
): LayoutGrid => ({
  id: layoutGridId("layout-grid"),
  origin: "auto",
  gridId: gridId("grid"),
  position: createUmPoint(micrometres(0), micrometres(0)),
  rotation: 0,
  cells: [{ x: 0, y: 0, columns: x, rows: y }],
  base: baseOn(),
  ...extra,
});

export const drawer = (
  id: string,
  layout: Partial<Layout> = {},
  group = "chest",
): Space => ({
  id: spaceId(id),
  groupId: groupId(group),
  name: `Drawer ${id}`,
  kind: "drawer",
  spaceTypeId: spaceTypeId("spaceType"),
  zones: [],
  layout: { ...createEmptyLayout(), ...layout },
});

export const home = (
  spaces: readonly Space[],
  extra: Partial<Project> = {},
): Project => ({
  ...createEmptyProject(projectId("home"), "Home"),
  spaces,
  ...extra,
});
