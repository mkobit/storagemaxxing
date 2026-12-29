import {
  micrometres,
  mmToUm,
  mulUm,
  subUm,
} from "@storagemaxxing/geometry/Micrometres";
import type { Attribution } from "@storagemaxxing/domain/Attribution";
import type { CatalogLink } from "@storagemaxxing/domain/CatalogLink";
import { clearanceFromTotal } from "./Clearance";
import { GridSchema, type Grid } from "./Grid";
import { GRID_COMBINATIONS } from "./gridCombinations";
import {
  HardwareRuleSchema,
  type HardwareRule,
} from "@storagemaxxing/domain/HardwareRule";
import type { CellSize } from "@storagemaxxing/domain/LayoutGrid";
import type { Mount } from "@storagemaxxing/domain/Mount";
import {
  BasePartSchema,
  ContainerPartSchema,
  type BasePart,
  type Part,
} from "@storagemaxxing/domain/Part";
import { SystemSchema, type System } from "@storagemaxxing/domain/System";

const PRINTABLES_URL =
  "https://www.printables.com/model/1214361-opengrid-walldesk-mounting-framework-and-ecosystem";

const ATTRIBUTION: Attribution = {
  author: "David D",
  sourceUrl: PRINTABLES_URL,
  license: "CC-BY-4.0",
};

/** For the internal bin model. These bins are not work of the openGrid author. */
const INTERNAL_ATTRIBUTION: Attribution = {
  author: "storagemaxxing",
  sourceUrl:
    "https://github.com/mkobit/storagemaxxing/blob/main/docs/research/catalog-evidence.md",
  license: "LicenseRef-storagemaxxing-internal",
};

const LINKS: readonly CatalogLink[] = [
  { kind: "store", label: "openGrid on Printables", url: PRINTABLES_URL },
  {
    kind: "generator",
    label: "openGrid tile generator",
    url: "https://makerworld.com/en/models/1304337-opengrid-tile-generator",
  },
];

const PITCH = mmToUm(28);

export const OPENGRID_GRID: Grid = GridSchema.parse({
  id: "opengrid",
  name: "openGrid 28 mm",
  pitch: PITCH,
  pitchEvidence: "verified",
  clearancePerSide: micrometres(0),
  attribution: ATTRIBUTION,
});

export const OPENGRID_SYSTEM: System = SystemSchema.parse({
  id: "opengrid",
  name: "openGrid",
  attribution: ATTRIBUTION,
  gridIds: [OPENGRID_GRID.id],
  hardware: [],
  packs: [],
  links: LINKS,
});

/** `k - 1` connectors for each seam of `k` cells. */
const SEAM_CONNECTOR: HardwareRule = HardwareRuleSchema.parse({
  kind: "seamConnector",
  item: {
    id: "opengrid-connector",
    name: "openGrid connector",
    links: LINKS,
  },
  perSeamCell: 1,
  offset: -1,
});

const BOARDS: ReadonlyArray<readonly [string, string, number]> = [
  ["full", "openGrid Full board", 6.8],
  ["lite", "openGrid Lite board", 4],
];

export const OPENGRID_BASES: readonly BasePart[] = BOARDS.map(
  ([key, name, thicknessMm]) =>
    BasePartSchema.parse({
      kind: "base",
      id: `opengrid-board-${key}`,
      systemId: OPENGRID_SYSTEM.id,
      name,
      attribution: ATTRIBUTION,
      evidence: { footprint: "verified", height: "verified" },
      clearancePerSide: micrometres(0),
      params: {},
      hardware: [SEAM_CONNECTOR],
      links: LINKS,
      gridId: OPENGRID_GRID.id,
      thickness: mmToUm(thicknessMm),
    }),
);

/** Divider thickness of the internal model, removed once from each axis. */
const TOTAL_DIVIDER_ALLOWANCE = mmToUm(3);

const bodyLength = (cells: number) =>
  subUm(mulUm(PITCH, cells), TOTAL_DIVIDER_ALLOWANCE);

/** Without a board first, because the user must select one of the two. */
const mountsOf = (cells: CellSize): readonly Mount[] => [
  { kind: "grid", gridId: OPENGRID_GRID.id, cells },
  ...OPENGRID_BASES.map((base) => ({
    kind: "base" as const,
    basePartId: base.id,
    cells,
  })),
];

export const OPENGRID_PARTS: readonly Part[] = GRID_COMBINATIONS.map(
  ({ cellsX, cellsY, heightUnits }) =>
    ContainerPartSchema.parse({
      kind: "container",
      id: `opengrid-${cellsX}x${cellsY}x${heightUnits}`,
      systemId: OPENGRID_SYSTEM.id,
      name: `openGrid ${cellsX}x${cellsY}x${heightUnits} (illustrative)`,
      attribution: INTERNAL_ATTRIBUTION,
      evidence: {
        footprint: "illustrative",
        height: "illustrative",
        note: "Internal 28 mm divider model. Not an upstream openGrid product.",
      },
      clearancePerSide: clearanceFromTotal(TOTAL_DIVIDER_ALLOWANCE),
      params: {},
      hardware: [],
      links: [],
      size: {
        width: bodyLength(cellsX),
        depth: bodyLength(cellsY),
        height: mulUm(PITCH, heightUnits),
      },
      mounts: mountsOf({ x: cellsX, y: cellsY }),
    }),
);
