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
  BasePartSchema,
  ContainerPartSchema,
  type BasePart,
  type Part,
} from "@storagemaxxing/domain/Part";
import type { CellSize } from "@storagemaxxing/domain/LayoutGrid";
import type { Mount } from "@storagemaxxing/domain/Mount";
import { SystemSchema, type System } from "@storagemaxxing/domain/System";

const ATTRIBUTION: Attribution = {
  author: "Zack Freedman (system), Kenneth Hodson (Gridfinity Rebuilt CAD)",
  sourceUrl: "https://github.com/kennetek/gridfinity-rebuilt-openscad",
  license: "MIT",
};

const LINKS: readonly CatalogLink[] = [
  {
    kind: "generator",
    label: "Gridfinity Rebuilt",
    url: "https://github.com/kennetek/gridfinity-rebuilt-openscad",
  },
];

const PITCH = mmToUm(42);
const HEIGHT_UNIT = mmToUm(7);
/** The source states one total gap for each axis: 42 mm cell, 41.5 mm base. */
const TOTAL_FIT_TOLERANCE = mmToUm(0.5);

export const GRIDFINITY_GRID: Grid = GridSchema.parse({
  id: "gridfinity",
  name: "Gridfinity 42 mm",
  pitch: PITCH,
  pitchEvidence: "verified",
  clearancePerSide: clearanceFromTotal(TOTAL_FIT_TOLERANCE),
  attribution: ATTRIBUTION,
});

export const GRIDFINITY_SYSTEM: System = SystemSchema.parse({
  id: "gridfinity",
  name: "Gridfinity",
  attribution: ATTRIBUTION,
  gridIds: [GRIDFINITY_GRID.id],
  hardware: [],
  packs: [],
  links: LINKS,
});

/**
 * The thin style of Gridfinity Rebuilt. Its height is `BASEPLATE_HEIGHT` in
 * `src/core/gridfinity-baseplate.scad`. Magnets and screws make it higher.
 */
export const GRIDFINITY_BASES: readonly BasePart[] = [
  BasePartSchema.parse({
    kind: "base",
    id: "gridfinity-baseplate-thin",
    systemId: GRIDFINITY_SYSTEM.id,
    name: "Gridfinity baseplate, thin",
    attribution: ATTRIBUTION,
    evidence: { footprint: "verified", height: "verified" },
    clearancePerSide: micrometres(0),
    params: {},
    hardware: [],
    links: LINKS,
    gridId: GRIDFINITY_GRID.id,
    thickness: mmToUm(5),
  }),
];

const bodyLength = (cells: number) =>
  subUm(mulUm(PITCH, cells), TOTAL_FIT_TOLERANCE);

/**
 * The foot of a bin goes into the thin baseplate until its bottom is level with
 * the bottom of the plate. This comes from `BASE_PROFILE` in
 * `src/core/standard.scad` and `_BASEPLATE_PROFILE` in
 * `src/core/gridfinity-baseplate.scad`: the top slopes touch at that height.
 * A plate with magnets or screws has material below the foot.
 */
const THIN_HEIGHT_OFFSET = {
  length: micrometres(0),
  evidence: "unverified",
  note: "Calculated from the profiles of the bin and the baseplate, not measured.",
} as const;

/** On a baseplate first, so a new grid gets a baseplate. */
const mountsOf = (cells: CellSize): readonly Mount[] => [
  ...GRIDFINITY_BASES.map((base) => ({
    kind: "base" as const,
    basePartId: base.id,
    cells,
    heightOffset: THIN_HEIGHT_OFFSET,
  })),
  { kind: "grid", gridId: GRIDFINITY_GRID.id, cells },
];

export const GRIDFINITY_PARTS: readonly Part[] = GRID_COMBINATIONS.map(
  ({ cellsX, cellsY, heightUnits }) =>
    ContainerPartSchema.parse({
      kind: "container",
      id: `gridfinity-${cellsX}x${cellsY}x${heightUnits}`,
      systemId: GRIDFINITY_SYSTEM.id,
      name: `Gridfinity ${cellsX}x${cellsY}x${heightUnits}`,
      attribution: ATTRIBUTION,
      evidence: {
        footprint: "verified",
        height: "unverified",
        note: "The total height with the stacking lip is not confirmed.",
      },
      clearancePerSide: GRIDFINITY_GRID.clearancePerSide,
      params: {},
      hardware: [],
      links: LINKS,
      size: {
        width: bodyLength(cellsX),
        depth: bodyLength(cellsY),
        height: mulUm(HEIGHT_UNIT, heightUnits),
      },
      mounts: mountsOf({ x: cellsX, y: cellsY }),
    }),
);
