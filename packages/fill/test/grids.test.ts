import { describe, expect, test } from "bun:test";
import {
  gridId,
  inventoryItemId,
  layoutGridId,
  partId,
  placedPartId,
  systemId,
  zoneId,
} from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { Mount } from "@storagemaxxing/domain/Mount";
import type { ContainerPart } from "@storagemaxxing/domain/Part";
import type { Layout } from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { zoneScope } from "@storagemaxxing/domain/Scope";
import { createUmPoint } from "@storagemaxxing/domain/UmPoint";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { rectArea, type Rect } from "@storagemaxxing/geometry/Outline";
import { fillScope, fillSpace } from "../src/Fill";
import type { FillCatalog } from "../src/FillInput";
import type { SpaceFill } from "../src/FillLayout";
import { partUsage } from "../src/PartUsage";
import {
  CATALOG,
  chest,
  customPart,
  DRAWER,
  only,
  rectMm,
  rule,
  userPart,
} from "./fixtures";
import { footprint, gapArea, gridCells, isInside, overlapsAny } from "./oracle";

const THIN = partId("gridfinity-baseplate-thin");

const fill = (project: Project, catalog: FillCatalog = CATALOG): SpaceFill => {
  const result = fillSpace(project, DRAWER, catalog, { idSeed: "s" });
  if (result === null) throw new Error("no space");
  return result;
};

const withLayout = (project: Project, layout: Partial<Layout>): Project => ({
  ...project,
  spaces: project.spaces.map((space, index) =>
    index === 0 ? { ...space, layout: { ...space.layout, ...layout } } : space,
  ),
});

const saved = (project: Project, { grids, placedParts }: SpaceFill) =>
  withLayout(project, { grids, placedParts });

const reasonsOf = (result: SpaceFill) =>
  result.effects.map((e) => (e.status === "satisfied" ? "ok" : e.reason));

const nominals = (
  { placedParts, ...rest }: SpaceFill,
  catalog = CATALOG,
): readonly Rect[] =>
  placedParts.map(
    (part) => footprint(part, { ...rest, placedParts }, catalog).nominal,
  );

const cellArea = (result: SpaceFill): number =>
  gridCells(result)
    .flat()
    .reduce((total, rect) => total + rectArea(rect), 0);

const CELL = 42_000 * 42_000;

const systems = (zone: number, id: string) =>
  rule(
    `zone-${zone}`,
    { kind: "allowedSystems", systemIds: [systemId(id)] },
    zoneScope(DRAWER, zoneId(`zone-${zone}`)),
  );

/** 4 x 3 cells, 10 mm from the corner of the space. */
const userGrid = (change: Partial<LayoutGrid> = {}): LayoutGrid => ({
  id: layoutGridId("mine"),
  origin: "user",
  gridId: gridId("gridfinity"),
  position: createUmPoint(mmToUm(10), mmToUm(0)),
  rotation: 0,
  cells: [{ x: 0, y: 0, columns: 4, rows: 3 }],
  base: { id: placedPartId("plate"), partId: THIN },
  ...change,
});

describe("the extent of a base", () => {
  test("one base is below two zones that have the same system", () => {
    const zones = [rectMm(0, 0, 100, 126), rectMm(100, 0, 110, 126)];
    const result = fill(
      chest({
        width: 210,
        depth: 126,
        zones,
        rules: [systems(0, "gridfinity"), systems(1, "gridfinity")],
      }),
    );
    expect(gridCells(result)).toEqual([[rectMm(0, 0, 210, 126)]]);
    // No bin goes across the edge of the zones, which is not at a cell edge.
    expect(
      nominals(result).every((rect) =>
        zones.some((zone) => isInside(zone, rect)),
      ),
    ).toBe(true);
    expect(gapArea(result.gaps, "off-grid")).toBe(42_000 * 126_000);
  });

  test("Gridfinity is beside loose bins, and no base is below them", () => {
    const right = rectMm(126, 0, 126, 126);
    const result = fill(
      chest({
        width: 252,
        depth: 126,
        zones: [rectMm(0, 0, 126, 126), right],
        rules: [systems(0, "gridfinity"), systems(1, "schaller")],
      }),
    );
    expect(gridCells(result)).toEqual([[rectMm(0, 0, 126, 126)]]);
    const mounts = result.placedParts.map((part) => part.mount.kind);
    expect(new Set(mounts)).toEqual(new Set(["base", "loose"]));
    expect(result.effects).toEqual([]);
  });

  test("a blocked corner is left out of one base", () => {
    const blocked = rectMm(150, 100, 60, 26);
    const result = fill(
      chest({
        width: 210,
        depth: 126,
        limits: [[blocked]],
        rules: [only("gridfinity")],
      }),
    );
    expect(result.grids).toHaveLength(1);
    expect(cellArea(result)).toBe(13 * CELL);
    expect(overlapsAny(blocked, gridCells(result).flat())).toBe(false);
    expect(new Set(result.placedParts.map((part) => part.mount.kind))).toEqual(
      new Set(["base"]),
    );
  });

  test("a base does not go below a limit that is lower than the base", () => {
    const low = (limit: number) =>
      fill(
        chest({
          width: 126,
          depth: 42,
          limits: [[rectMm(0, 0, 42, 42), limit]],
          rules: [only("gridfinity")],
        }),
      );
    expect(cellArea(low(4))).toBe(2 * CELL);
    expect(cellArea(low(6))).toBe(3 * CELL);
  });
});

describe("the base of an automatic grid", () => {
  const project = chest({
    width: 210,
    depth: 126,
    rules: [only("gridfinity")],
  });
  const first = fill(project);
  const [grid] = first.grids;

  test("stays removed: then the grid only aligns, with no warning", () => {
    const { base: _, ...rest } = grid;
    const aligned = { ...rest, baseChoice: "none" as const };
    const result = fill(withLayout(project, { grids: [aligned] }));
    expect(result.grids).toEqual([aligned]);
    expect(result.placedParts.length).toBeGreaterThan(0);
    expect(result.placedParts.every((p) => p.mount.kind === "grid")).toBe(true);
    expect(result.effects).toEqual([]);
  });

  test("keeps its largest plate when the drawer changes", () => {
    const base = {
      id: placedPartId("plate"),
      partId: THIN,
      largestPlate: { x: 3, y: 2 },
    };
    const before = saved(project, { ...first, grids: [{ ...grid, base }] });
    const large = chest({ width: 300, depth: 126, rules: project.rules });
    const result = fill({ ...large, spaces: before.spaces });
    expect(result.grids[0]).toMatchObject({ id: grid.id, base });
    expect(cellArea(result)).toBe(21 * CELL);
  });

  test("comes from the inventory, if the base is in it", () => {
    const drawers = chest({
      width: 126,
      depth: 42,
      drawers: 2,
      rules: [only("gridfinity")],
    });
    const result = fillScope(
      {
        ...drawers,
        inventory: [
          {
            id: inventoryItemId("plates"),
            type: { kind: "part", partId: THIN },
            count: 1,
            owned: true,
          },
        ],
      },
      { kind: "project", projectId: drawers.id },
      CATALOG,
      { idSeed: "s" },
    );
    expect(result.spaces.map(({ grids }) => grids[0].base?.partId)).toEqual([
      THIN,
      undefined,
    ]);
  });
});

describe("a grid of the user", () => {
  const drawer = { width: 220, depth: 126, rules: [only("gridfinity")] };
  const project = withLayout(chest(drawer), { grids: [userGrid()] });

  test("stays where it is, and the strips beside it are off grid", () => {
    const result = fill(project);
    expect(result.grids).toEqual([userGrid()]);
    expect(gapArea(result.gaps, "off-grid")).toBe(52_000 * 126_000);
    expect(result.placedParts.length).toBeGreaterThan(0);
  });

  test("has a hole at a blocked zone, and gets the cells back", () => {
    const limits = [[rectMm(60, 50, 10, 10)]] as const;
    const blocked = withLayout(chest({ ...drawer, limits }), {
      grids: [userGrid()],
    });
    const result = fill(blocked);
    expect(cellArea(result)).toBe(11 * CELL);
    const open = fill(saved(chest(drawer), result));
    expect(cellArea(open)).toBe(12 * CELL);
    expect(open.grids[0].position).toEqual(userGrid().position);
  });

  test("gives a rotated grid parts with a rotation relative to it", () => {
    const result = fill(
      withLayout(chest({ width: 126, depth: 168, rules: drawer.rules }), {
        grids: [
          userGrid({
            position: createUmPoint(mmToUm(0), mmToUm(0)),
            rotation: 90,
          }),
        ],
      }),
    );
    expect(gridCells(result)).toEqual([[rectMm(0, 0, 126, 168)]]);
    const used = nominals(result).reduce(
      (sum, rect) => sum + rectArea(rect),
      0,
    );
    expect(used).toBe(12 * CELL);
  });
});

describe("the mounts in the catalog data", () => {
  const [bin] = CATALOG.parts.filter(
    (part): part is ContainerPart => part.id === "gridfinity-1x1x1",
  );
  /** The body is 35 x 35 mm. */
  const catalogWith = (...mounts: readonly Mount[]): FillCatalog => ({
    ...CATALOG,
    parts: [
      ...CATALOG.parts.filter((part) => part.kind === "base"),
      {
        ...bin,
        clearancePerSide: mmToUm(0),
        size: { ...bin.size, width: mmToUm(35), depth: mmToUm(35) },
        mounts,
      },
    ],
  });
  const onGrid: Mount = {
    kind: "grid",
    gridId: gridId("gridfinity"),
    cells: { x: 1, y: 1 },
  };
  const project = chest({ width: 100, depth: 42 });

  test("a body that is smaller than its cells uses full cells", () => {
    const catalog = catalogWith(onGrid);
    const result = fill(project, catalog);
    expect(nominals(result, catalog)).toEqual([
      rectMm(0, 0, 35, 35),
      rectMm(42, 0, 35, 35),
    ]);
    // The rest of the two cells, and the strip beside them.
    expect(gapArea(result.gaps, "off-grid")).toBe(
      100_000 * 42_000 - 2 * 35_000 * 35_000,
    );
  });

  test("fill uses the first mount that is possible", () => {
    const loose: Mount = { kind: "loose" };
    const first = fill(project, catalogWith(loose, onGrid));
    expect(first.grids).toEqual([]);
    expect(nominals(first).map((rect) => rect.x / 1_000)).toEqual([0, 35]);
    // The grid of 80 mm has only one cell, so the second bin is loose.
    const second = fill(chest({ width: 80, depth: 42 }), {
      ...catalogWith(onGrid, loose),
    });
    expect(second.placedParts.map((part) => part.mount.kind)).toEqual([
      "grid",
      "loose",
    ]);
  });
});

describe("a kept part that cannot sit there", () => {
  const part = userPart("bin", "gridfinity-1x1x1", 0, 0);
  const onlyOnBase: FillCatalog = {
    ...CATALOG,
    parts: CATALOG.parts.map((item) =>
      item.kind === "container"
        ? {
            ...item,
            mounts: item.mounts.filter((mount) => mount.kind === "base"),
          }
        : item,
    ),
  };

  test("is a conflict for each part that needs the base that is gone", () => {
    const project = chest({
      width: 126,
      depth: 42,
      placedParts: [part],
      rules: [only("schaller")],
    });
    const [{ base: _, ...grid }] = project.spaces[0].layout.grids;
    const result = fill(
      {
        ...withLayout(project, { grids: [{ ...grid, origin: "user" }] }),
        rules: [],
      },
      onlyOnBase,
    );
    expect(result.placedParts[0]).toEqual(part);
    expect(result.effects).toMatchObject([
      { reason: "mount-not-permitted", placedPartIds: ["bin"] },
    ]);
  });

  test("is a conflict on a cell that the grid does not have", () => {
    const outside = {
      ...part,
      mount: {
        kind: "base" as const,
        layoutGridId: layoutGridId("mine"),
        cell: { x: 4, y: 0 },
      },
    };
    const result = fill(
      withLayout(chest({ width: 220, depth: 126 }), {
        grids: [userGrid()],
        placedParts: [outside],
      }),
    );
    expect(reasonsOf(result)).toEqual(["outside-grid"]);
  });

  test("is a conflict when a loose part is at the place of a base", () => {
    const loose = customPart("box", rectMm(0, 0, 20, 20));
    const result = fill(
      withLayout(chest({ width: 220, depth: 126 }), {
        grids: [userGrid()],
        placedParts: [loose],
      }),
    );
    expect(result.effects).toMatchObject([
      { reason: "overlap", placedPartIds: ["box", "plate"] },
    ]);
  });
});

describe("the installed height of a bin of 7 mm on a baseplate of 5 mm", () => {
  const bin = CATALOG.parts.find(
    (part): part is ContainerPart => part.id === "gridfinity-1x1x1",
  );
  const cells = { x: 1, y: 1 };
  const onBase = (offset?: number): Mount => ({
    kind: "base",
    basePartId: THIN,
    cells,
    ...(offset !== undefined && {
      heightOffset: { length: mmToUm(offset), evidence: "measured" },
    }),
  });
  const onGrid: Mount = { kind: "grid", gridId: gridId("gridfinity"), cells };
  const catalogWith = (...mounts: readonly Mount[]): FillCatalog => ({
    ...CATALOG,
    parts: [
      ...CATALOG.parts.filter((part) => part.kind === "base"),
      ...(bin === undefined ? [] : [{ ...bin, mounts }]),
    ],
  });
  const drawer = (height: number) => chest({ width: 84, depth: 42, height });
  const mountsIn = (project: Project, ...mounts: readonly Mount[]) =>
    fill(project, catalogWith(...mounts)).placedParts.map(
      ({ mount }) => mount.kind,
    );

  test.each<readonly [string, number | undefined, number]>([
    ["goes fully into the base", 0, 7],
    ["goes partly into the base", 2, 9],
    ["has no known offset, so the full base counts", undefined, 12],
  ])("a bin that %s", (_, offset, height) => {
    expect(mountsIn(drawer(height), onBase(offset))).toEqual(["base", "base"]);
    expect(mountsIn(drawer(height - 1), onBase(offset))).toEqual([]);
  });

  test("uses its next mount when it is too high on the base", () => {
    expect(mountsIn(drawer(8), onBase(2), onGrid)).toEqual(["grid", "grid"]);
    expect(mountsIn(drawer(9), onBase(2), onGrid)).toEqual(["base", "base"]);
  });

  test("counts for the height limit of a zone", () => {
    const limited = (limit: number) =>
      chest({
        width: 84,
        depth: 42,
        limits: [[rectMm(42, 0, 42, 42), limit]],
      });
    expect(mountsIn(limited(8), onBase(2))).toEqual(["base"]);
    expect(mountsIn(limited(9), onBase(2))).toEqual(["base", "base"]);
  });

  test("is a conflict for a bin of the user, which stays", () => {
    const part = userPart("mine", "gridfinity-1x1x1", 0, 0);
    const reasons = (height: number) =>
      reasonsOf(
        fill(
          { ...chest({ width: 42, depth: 42, height, placedParts: [part] }) },
          catalogWith(onBase(2)),
        ),
      );
    expect(reasons(8)).toEqual(["too-high"]);
    expect(reasons(9)).toEqual([]);
  });

  test("is the reason why a bin of the inventory is left over", () => {
    const project: Project = {
      ...drawer(8),
      inventory: [
        {
          id: inventoryItemId("one"),
          type: { kind: "part", partId: partId("gridfinity-1x1x1") },
          count: 1,
          owned: true,
        },
      ],
    };
    expect(partUsage(project, catalogWith(onBase(2)))).toMatchObject([
      { used: 0, left: 1, leftOverReason: "too-high" },
    ]);
  });
});
