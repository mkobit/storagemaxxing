import { describe, expect, test } from "bun:test";
import { gridId, partId, systemId } from "@storagemaxxing/domain/Ids";
import { inchesToUm, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { AKROMILS_CATALOG } from "./akromils";
import type { BinSpec } from "./bin";
import {
  BUILTIN_GRIDS,
  BUILTIN_GRID_TILES,
  BUILTIN_PARTS,
  BUILTIN_SYSTEMS,
} from "./builtinCatalog";
import {
  findGridById,
  findGridTileById,
  findPartById,
  findSystemById,
  partsForSystems,
} from "./catalogLookup";
import { occupiedLength } from "./Clearance";
import type {
  DimensionEvidence,
  EvidenceStatus,
} from "@storagemaxxing/domain/Evidence";
import { GRIDFINITY_CATALOG } from "./gridfinity";
import { GridSchema } from "./Grid";
import { GridTileSchema } from "./GridTile";
import { OPENGRID_CATALOG } from "./opengrid";
import { PartSchema, type ContainerPart } from "@storagemaxxing/domain/Part";
import { SCHALLER_CATALOG } from "./schaller";
import { SystemSchema } from "@storagemaxxing/domain/System";
import { validateParams } from "./validateParams";

const containers = BUILTIN_PARTS.filter(
  (part): part is ContainerPart => part.kind === "container",
);

const containersOf = (system: string): readonly ContainerPart[] =>
  containers.filter((part) => part.systemId === systemId(system));

const allItems = [...BUILTIN_PARTS, ...BUILTIN_GRID_TILES];

const unique = (values: readonly string[]): boolean =>
  new Set(values).size === values.length;

describe("built-in data integrity", () => {
  test("every entry satisfies its schema", () => {
    expect(
      BUILTIN_PARTS.filter((p) => !PartSchema.safeParse(p).success),
    ).toEqual([]);
    expect(
      BUILTIN_GRID_TILES.filter((t) => !GridTileSchema.safeParse(t).success),
    ).toEqual([]);
    expect(
      BUILTIN_GRIDS.filter((g) => !GridSchema.safeParse(g).success),
    ).toEqual([]);
    expect(
      BUILTIN_SYSTEMS.filter((s) => !SystemSchema.safeParse(s).success),
    ).toEqual([]);
  });

  test("ids are unique and references resolve", () => {
    expect(unique(allItems.map((item) => item.id))).toBe(true);
    expect(unique(BUILTIN_SYSTEMS.map((s) => s.id))).toBe(true);
    expect(unique(BUILTIN_GRIDS.map((g) => g.id))).toBe(true);
    expect(
      allItems.filter((i) => !findSystemById(BUILTIN_SYSTEMS, i.systemId)),
    ).toEqual([]);
    expect(
      BUILTIN_SYSTEMS.flatMap((s) => s.gridIds).filter(
        (id) => !findGridById(BUILTIN_GRIDS, id),
      ),
    ).toEqual([]);
  });

  test("defaults of every entry are valid parameters", () => {
    expect(
      allItems.filter((i) => !validateParams(i.params, undefined).ok),
    ).toEqual([]);
  });

  test("a system has one part for each size, in any rotation", () => {
    const sizes = containers.map(({ systemId: system, size }) =>
      [
        system,
        Math.max(size.width, size.depth),
        Math.min(size.width, size.depth),
        size.height,
      ].join(" "),
    );
    expect(unique(sizes)).toBe(true);
  });

  test("has no channel, holder, or divider data", () => {
    expect(BUILTIN_PARTS.every((p) => p.kind === "container")).toBe(true);
  });
});

describe("legacy bins convert to containers", () => {
  const legacy: ReadonlyArray<readonly [string, readonly BinSpec[]]> = [
    ["schaller", SCHALLER_CATALOG],
    ["akromils", AKROMILS_CATALOG],
    ["gridfinity", GRIDFINITY_CATALOG],
    ["opengrid", OPENGRID_CATALOG],
  ];

  /** The old grid catalogs have a second bin for each rotated footprint. */
  const isRotatedCopy = (system: string, { actual }: BinSpec): boolean =>
    ["gridfinity", "opengrid"].includes(system) && actual.w < actual.l;

  test.each(legacy)("%s keeps ids and body sizes", (system, bins) => {
    const expected = bins
      .filter((bin) => bin.kind === "bin" && !isRotatedCopy(system, bin))
      .map((bin) => ({
        id: String(bin.id),
        width: inchesToUm(bin.actual.w),
        depth: inchesToUm(bin.actual.l),
        height: inchesToUm(bin.actual.h),
        cents:
          bin.price === undefined ? undefined : Math.round(bin.price * 100),
      }));
    const actual = containersOf(system).map((part) => ({
      id: String(part.id),
      ...part.size,
      cents: part.price?.amountCents,
    }));
    expect(actual).toEqual(expected);
  });

  test("Akro-Mils tolerance is already per side", () => {
    const bin = findPartById(BUILTIN_PARTS, partId("akromils-30010"));
    expect(bin?.clearancePerSide).toBe(inchesToUm(0.05));
    expect(
      bin?.kind === "container" &&
        occupiedLength(bin.size.width, bin.clearancePerSide),
    ).toBe(inchesToUm(4));
  });

  test("each Schaller bin occupies its nominal inches, so a row of bins never overfills a drawer", () => {
    SCHALLER_CATALOG.forEach((bin) => {
      const part = containersOf("schaller").find(
        (p) => String(p.id) === String(bin.id),
      );
      expect(
        part && occupiedLength(part.size.width, part.clearancePerSide),
      ).toBe(inchesToUm(bin.nominal.w));
      expect(
        part && occupiedLength(part.size.depth, part.clearancePerSide),
      ).toBe(inchesToUm(bin.nominal.l));
    });
  });

  test("Gridfinity total tolerance is half on each side, so a bin fills its cells", () => {
    const bin = findPartById(BUILTIN_PARTS, partId("gridfinity-2x1x1"));
    expect(bin?.clearancePerSide).toBe(mmToUm(0.25));
    containersOf("gridfinity").forEach((part) => {
      expect(occupiedLength(part.size.width, part.clearancePerSide)).toBe(
        mmToUm(42 * (part.gridFootprint?.cellsX ?? 0)),
      );
      expect(occupiedLength(part.size.depth, part.clearancePerSide)).toBe(
        mmToUm(42 * (part.gridFootprint?.cellsY ?? 0)),
      );
    });
  });

  test("illustrative openGrid total allowance is half on each side", () => {
    const bin = findPartById(BUILTIN_PARTS, partId("opengrid-2x2x1"));
    expect(bin?.clearancePerSide).toBe(mmToUm(1.5));
  });
});

describe("evidence and attribution", () => {
  test("openGrid bins are never presented as upstream products", () => {
    const status: EvidenceStatus = "illustrative";
    containersOf("opengrid").forEach((part) => {
      const evidence: DimensionEvidence = part.evidence;
      expect(evidence.footprint).toBe(status);
      expect(evidence.height).toBe(status);
      expect(part.name).toContain("illustrative");
      expect(part.attribution.author).toBe("storagemaxxing");
    });
  });

  test("vendor dimensions that no source confirmed are unverified", () => {
    [...containersOf("schaller"), ...containersOf("akromils")].forEach(
      (part) => {
        expect(part.evidence).toMatchObject({
          footprint: "unverified",
          height: "unverified",
        });
        expect(part.price?.status).toBe("estimated");
      },
    );
  });

  test("Gridfinity footprint is confirmed by a CAD source and height is not", () => {
    containersOf("gridfinity").forEach((part) => {
      expect(part.evidence).toMatchObject({
        footprint: "verified",
        height: "unverified",
      });
    });
  });

  test("openGrid boards carry the CC BY 4.0 attribution", () => {
    BUILTIN_GRID_TILES.filter(
      (tile) => tile.systemId === systemId("opengrid"),
    ).forEach((tile) => {
      expect(tile.attribution).toMatchObject({
        author: "David D",
        license: "CC-BY-4.0",
      });
    });
  });

  test("uses no non-commercial or AGPL license", () => {
    const licenses = [...allItems, ...BUILTIN_SYSTEMS, ...BUILTIN_GRIDS].map(
      (entry) => entry.attribution.license,
    );
    expect(licenses.filter((l) => /AGPL|-NC/.test(l))).toEqual([]);
  });
});

test("Gridfinity has one baseplate of 5 mm, with the MIT license", () => {
  const tiles = BUILTIN_GRID_TILES.filter(
    (tile) => tile.gridId === gridId("gridfinity"),
  );
  expect(tiles).toMatchObject([
    {
      id: "gridfinity-baseplate-thin",
      thickness: mmToUm(5),
      attribution: { license: "MIT" },
    },
  ]);
});

describe("openGrid boards", () => {
  test.each([
    ["opengrid-board-full", 6.8],
    ["opengrid-board-lite", 4],
  ])("%s has its documented thickness and seam rule", (id, thicknessMm) => {
    const tile = findGridTileById(BUILTIN_GRID_TILES, partId(id));
    expect(tile?.thickness).toBe(mmToUm(thicknessMm));
    expect(tile?.gridId).toBe(gridId("opengrid"));
    expect(tile?.hardware).toMatchObject([
      { kind: "seamConnector", perSeamCell: 1, offset: -1 },
    ]);
  });

  test("grid pitches are 42 mm and 28 mm", () => {
    expect(findGridById(BUILTIN_GRIDS, gridId("gridfinity"))?.pitch).toBe(
      mmToUm(42),
    );
    expect(findGridById(BUILTIN_GRIDS, gridId("opengrid"))?.pitch).toBe(
      mmToUm(28),
    );
  });
});

describe("lookup", () => {
  test("returns undefined for an unknown id", () => {
    expect(findPartById(BUILTIN_PARTS, partId("nope"))).toBeUndefined();
  });

  test("filters by allowed systems, and null means no restriction", () => {
    const akro = partsForSystems(BUILTIN_PARTS, [systemId("akromils")]);
    expect(akro).toEqual(containersOf("akromils"));
    expect(partsForSystems(BUILTIN_PARTS, null)).toEqual(BUILTIN_PARTS);
    expect(partsForSystems(BUILTIN_PARTS, [])).toEqual([]);
  });
});
