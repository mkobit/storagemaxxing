import { describe, expect, test } from "bun:test";
import {
  gridId,
  layoutGridId,
  partId,
  placedPartId,
} from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { Part } from "@storagemaxxing/domain/Part";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import type { RotationQuarterTurns } from "@storagemaxxing/domain/Rotation";
import { micrometres, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import { BUILTIN_GRIDS, BUILTIN_PARTS } from "./builtinCatalog";
import { findPartById } from "./catalogLookup";
import { placedPartFootprint } from "./placedPartFootprint";

const um = micrometres;
const rect = (x: number, y: number, w: number, h: number) =>
  createRect(um(x), um(y), um(w), um(h));

/** The box is 3.5 x 3.5 x 1 inch on 4 x 4 cells of 1 inch. */
const box = findPartById(BUILTIN_PARTS, partId("gridfinity-2x1x4"));
const INCH = 25_400;
const inchGrid = {
  ...BUILTIN_GRIDS[0],
  id: gridId("inch"),
  pitch: um(INCH),
};
const smallBody: readonly Part[] =
  box?.kind === "container"
    ? [
        {
          ...box,
          id: partId("small-body"),
          clearancePerSide: um(0),
          size: { width: um(88_900), depth: um(88_900), height: um(INCH) },
          mounts: [
            { kind: "grid", gridId: gridId("inch"), cells: { x: 4, y: 4 } },
          ],
        },
      ]
    : [];

const catalog = {
  parts: [...BUILTIN_PARTS, ...smallBody],
  grids: [...BUILTIN_GRIDS, inchGrid],
};

const LOOSE = {
  kind: "loose" as const,
  position: { x: um(1_000), y: um(2_000) },
};

const ON_GRID = {
  kind: "grid" as const,
  layoutGridId: layoutGridId("grid"),
  cell: { x: 1, y: 0 },
};

const bin = (
  mount: PlacedPart["mount"],
  rotation: RotationQuarterTurns = 0,
  id = "gridfinity-2x1x4",
): PlacedPart => ({
  id: placedPartId("box"),
  origin: "user",
  settings: DEFAULT_PLACED_PART_SETTINGS,
  kind: "catalog",
  partId: partId(id),
  mount,
  rotation,
});

const custom = (
  mount: PlacedPart["mount"],
  options: { readonly clearance?: number; readonly cells?: number } = {},
): PlacedPart => ({
  id: placedPartId("box"),
  origin: "user",
  settings: DEFAULT_PLACED_PART_SETTINGS,
  kind: "custom",
  mount,
  rotation: 0,
  width: um(30_000),
  depth: um(10_000),
  height: um(5_000),
  ...(options.clearance === undefined
    ? {}
    : { clearancePerSide: um(options.clearance) }),
  ...(options.cells === undefined ? {} : { cells: { x: options.cells, y: 1 } }),
});

/** 4 x 2 cells at 10 mm, 20 mm. */
const grid = (
  rotation: RotationQuarterTurns = 0,
  id = "gridfinity",
): LayoutGrid => ({
  id: layoutGridId("grid"),
  origin: "auto",
  gridId: gridId(id),
  position: { x: mmToUm(10), y: mmToUm(20) },
  rotation,
  cells: [{ x: 0, y: 0, columns: 4, rows: 2 }],
});

describe("a loose part", () => {
  test("adds the clearance to a rotated catalog body", () => {
    const nominal = rect(1_000, 2_000, 42_000, 84_000);
    expect(placedPartFootprint(bin(LOOSE, 90), catalog, [])).toEqual({
      ok: true,
      occupied: nominal,
      nominal,
      body: rect(1_250, 2_250, 41_500, 83_500),
      height: um(28_000),
      rotation: 90,
    });
  });

  test("uses the clearance of a custom container, or none", () => {
    expect(placedPartFootprint(custom(LOOSE), catalog, [])).toMatchObject({
      nominal: rect(1_000, 2_000, 30_000, 10_000),
      body: rect(1_000, 2_000, 30_000, 10_000),
    });
    expect(
      placedPartFootprint(custom(LOOSE, { clearance: 250 }), catalog, []),
    ).toMatchObject({
      nominal: rect(1_000, 2_000, 30_500, 10_500),
      body: rect(1_250, 2_250, 30_000, 10_000),
    });
  });
});

describe("a part on a grid", () => {
  test("gets its place from its cell", () => {
    expect(placedPartFootprint(bin(ON_GRID), catalog, [grid()])).toMatchObject({
      occupied: rect(52_000, 20_000, 84_000, 42_000),
      nominal: rect(52_000, 20_000, 84_000, 42_000),
      rotation: 0,
    });
  });

  test("turns with its grid", () => {
    expect(
      placedPartFootprint(bin(ON_GRID, 180), catalog, [grid(90)]),
    ).toMatchObject({
      occupied: rect(52_000, 62_000, 42_000, 84_000),
      rotation: 270,
    });
  });

  test("uses full cells when its body is smaller", () => {
    const small = bin({ ...ON_GRID, cell: { x: 0, y: 0 } }, 0, "small-body");
    const at = (rotation: RotationQuarterTurns) =>
      placedPartFootprint(small, catalog, [grid(rotation, "inch")]);
    expect(at(0)).toMatchObject({
      occupied: rect(10_000, 20_000, 4 * INCH, 4 * INCH),
      nominal: rect(10_000, 20_000, 88_900, 88_900),
    });
    // The free strip goes to the other side of the body.
    expect(at(180)).toMatchObject({
      nominal: rect(
        10_000 + 12_700,
        20_000 - 2 * INCH + 12_700,
        88_900,
        88_900,
      ),
    });
  });

  test("uses the cells of a custom container", () => {
    expect(
      placedPartFootprint(custom(ON_GRID, { cells: 3 }), catalog, [grid()]),
    ).toMatchObject({
      occupied: rect(52_000, 20_000, 126_000, 42_000),
      nominal: rect(52_000, 20_000, 30_000, 10_000),
    });
  });
});

describe("a footprint that has no result", () => {
  test("names the part that the catalog does not have", () => {
    expect(placedPartFootprint(bin(LOOSE, 0, "gone"), catalog, [])).toEqual({
      ok: false,
      reason: "unknown-part",
      partId: partId("gone"),
    });
  });

  test("tells that a base is not a container, and that a grid is unknown", () => {
    expect(
      placedPartFootprint(
        bin(LOOSE, 0, "gridfinity-baseplate-thin"),
        catalog,
        [],
      ),
    ).toMatchObject({ ok: false, reason: "not-a-container" });
    expect(placedPartFootprint(bin(ON_GRID), catalog, [])).toMatchObject({
      ok: false,
      reason: "unknown-grid",
    });
  });
});
