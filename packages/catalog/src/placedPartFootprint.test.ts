import { describe, expect, test } from "bun:test";
import {
  gridId,
  gridInstallationId,
  partId,
  placedPartId,
} from "@storagemaxxing/domain/Ids";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import { BUILTIN_GRIDS, BUILTIN_PARTS } from "./builtinCatalog";
import { placedPartFootprint } from "./placedPartFootprint";

const catalog = { parts: BUILTIN_PARTS, grids: BUILTIN_GRIDS };
const um = micrometres;
const rect = (x: number, y: number, w: number, h: number) =>
  createRect(um(x), um(y), um(w), um(h));

const shared = {
  id: placedPartId("box"),
  origin: "user" as const,
  position: { x: um(1_000), y: um(2_000) },
  settings: DEFAULT_PLACED_PART_SETTINGS,
};

const custom = (rotation: 0 | 90): PlacedPart => ({
  ...shared,
  kind: "custom",
  rotation,
  width: um(30_000),
  depth: um(10_000),
  height: um(5_000),
});

const grid = (id: string, width: number): GridInstallation => ({
  id: gridInstallationId(`${id}-${width}`),
  origin: "auto",
  gridId: gridId(id),
  extent: rect(0, 0, width, 84_000),
  splitStrategy: { kind: "none" },
});

describe("placedPartFootprint", () => {
  test("adds the clearance to a rotated catalog body", () => {
    const result = placedPartFootprint(
      {
        ...shared,
        kind: "catalog",
        partId: partId("gridfinity-2x1x4"),
        rotation: 90,
      },
      catalog,
      [],
    );
    expect(result).toEqual({
      ok: true,
      nominal: rect(1_000, 2_000, 42_000, 84_000),
      body: rect(1_250, 2_250, 41_500, 83_500),
      height: um(28_000),
    });
  });

  test("uses zero clearance for a custom container that is not on a grid", () => {
    expect(placedPartFootprint(custom(90), catalog, [])).toEqual({
      ok: true,
      nominal: rect(1_000, 2_000, 10_000, 30_000),
      body: rect(1_000, 2_000, 10_000, 30_000),
      height: um(5_000),
    });
  });

  test("uses the grid clearance for a custom container on one grid", () => {
    expect(
      placedPartFootprint(custom(0), catalog, [grid("gridfinity", 84_000)]),
    ).toMatchObject({
      nominal: rect(1_000, 2_000, 30_500, 10_500),
      body: rect(1_250, 2_250, 30_000, 10_000),
    });
  });

  test("uses zero clearance when the grid is ambiguous or partial", () => {
    const zero = { nominal: rect(1_000, 2_000, 30_000, 10_000) };
    expect(
      placedPartFootprint(custom(0), catalog, [
        grid("gridfinity", 84_000),
        grid("opengrid", 84_000),
      ]),
    ).toMatchObject(zero);
    expect(
      placedPartFootprint(custom(0), catalog, [grid("gridfinity", 20_000)]),
    ).toMatchObject(zero);
  });

  test("gives a result for a part that the catalog does not have", () => {
    const missing: PlacedPart = {
      ...shared,
      kind: "catalog",
      partId: partId("gone"),
      rotation: 0,
    };
    expect(placedPartFootprint(missing, catalog, [])).toEqual({
      ok: false,
      reason: "unknown-part",
      partId: partId("gone"),
    });
  });
});
