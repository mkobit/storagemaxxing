import { describe, expect, test } from "bun:test";
import { isSystemAllowed, type Rule } from "@storagemaxxing/domain/Rules";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import {
  rectRight,
  rectBottom,
  type Rect,
} from "@storagemaxxing/geometry/Outline";
import { isUsableContainer } from "../src/AllowedParts";
import { fillSpace } from "../src/Fill";
import type { SpaceFill } from "../src/FillLayout";
import {
  CATALOG,
  chest,
  customPart,
  DRAWER,
  only,
  rectMm,
  userPart,
  type DrawerOptions,
} from "./fixtures";
import {
  badPieces,
  footprint,
  gapArea,
  gridCells,
  isInside,
  overlapsAny,
} from "./oracle";

/** A fixed pseudo-random value from 0 up to 1 for a seed and a position. */
const random = (seed: number, at: number): number => {
  const value = Math.sin(seed * 9301 + at * 49297) * 233280;
  return value - Math.floor(value);
};

const between = (seed: number, at: number, min: number, max: number) =>
  Math.floor(min + random(seed, at) * (max - min + 1));

const SYSTEMS: readonly (readonly string[])[] = [
  ["gridfinity"],
  ["schaller"],
  ["akromils"],
  ["gridfinity", "schaller"],
  [],
];

const scenario = (seed: number): DrawerOptions => {
  const width = between(seed, 1, 60, 450);
  const depth = between(seed, 2, 60, 350);
  const split = between(seed, 3, 30, width - 30);
  const box = (at: number) =>
    rectMm(
      between(seed, at, 0, width - 20),
      between(seed, at + 1, 0, depth - 20),
      between(seed, at + 2, 5, 90),
      between(seed, at + 3, 5, 90),
    );
  const systems = SYSTEMS[seed % SYSTEMS.length];
  return {
    width,
    depth,
    height: between(seed, 4, 10, 100),
    zones:
      random(seed, 5) < 0.5
        ? undefined
        : [rectMm(0, 0, split, depth), rectMm(split, 0, width - split, depth)],
    limits: Array.from({ length: between(seed, 6, 0, 3) }, (_, i) => [
      box(10 + i * 4),
      random(seed, 7 + i) < 0.5 ? undefined : between(seed, 8 + i, 5, 40),
    ]),
    placedParts: [
      ...Array.from({ length: between(seed, 30, 0, 2) }, (_, i) =>
        customPart(`custom-${i}`, box(40 + i * 4)),
      ),
      ...(random(seed, 50) < 0.5
        ? [userPart("user", "gridfinity-2x1x1", width - 40, depth - 20)]
        : []),
    ],
    rules: systems.length === 0 ? [] : [only(...systems)],
  };
};

const newParts = (project: Project, result: SpaceFill) => {
  const kept = project.spaces[0].layout.placedParts.length;
  return result.placedParts.slice(kept);
};

const allowedParts = (project: Project) => {
  const context = {
    projectId: project.id,
    spaceId: DRAWER,
  };
  return CATALOG.parts
    .filter((part) => isUsableContainer(part, {}))
    .filter((part) =>
      isSystemAllowed(
        project.rules satisfies readonly Rule[],
        context,
        part.systemId,
      ),
    );
};

/** The zones cover the drawer, or there is none. */
const regionsOf = ({ zones, width, depth }: DrawerOptions): readonly Rect[] =>
  zones ?? [rectMm(0, 0, width, depth)];

/** A part without a grid that fits at a corner that edges make. */
const gridlessFit = (
  project: Project,
  options: DrawerOptions,
  result: SpaceFill,
): boolean => {
  const height = project.spaceTypes[0].usableHeight;
  const footprints = [
    ...result.placedParts.map((p) => footprint(p, result).nominal),
    ...gridCells(result).flat(),
  ];
  return allowedParts(project).some((part) => {
    if (
      part.kind !== "container" ||
      part.mounts.every(({ kind }) => kind !== "loose")
    ) {
      return false;
    }
    if (part.size.height > height) return false;
    const blocked = [
      ...footprints,
      ...(options.limits ?? [])
        .filter(([, limit = 0]) => limit * 1_000 < part.size.height)
        .map(([outline]) => outline),
    ];
    const clearance = 2 * part.clearancePerSide;
    const sizes = [
      [part.size.width + clearance, part.size.depth + clearance],
      [part.size.depth + clearance, part.size.width + clearance],
    ];
    return regionsOf(options).some((outline) => {
      const xs = [outline.x, ...blocked.map((r) => rectRight(r))];
      const ys = [outline.y, ...blocked.map((r) => rectBottom(r))];
      return sizes.some(([w, d]) =>
        xs.some((x) =>
          ys.some((y) => {
            const at = { ...outline, x, y, width: w, height: d } as Rect;
            return isInside(outline, at) && !overlapsAny(at, blocked);
          }),
        ),
      );
    });
  });
};

const brokenRules = (
  project: Project,
  options: DrawerOptions,
  result: SpaceFill,
) => {
  const spaceType = project.spaceTypes[0];
  const all = result.placedParts.map((p) => footprint(p, result).nominal);
  const allowed = new Set(allowedParts(project).map((p) => p.id));
  return newParts(project, result).filter((placedPart: PlacedPart) => {
    const { nominal, height } = footprint(placedPart, result);
    const tooLow = (options.limits ?? []).some(
      ([outline, limit = 0]) =>
        limit * 1_000 < height && overlapsAny(nominal, [outline]),
    );
    return (
      placedPart.kind !== "catalog" ||
      !allowed.has(placedPart.partId) ||
      height > spaceType.usableHeight ||
      tooLow ||
      !regionsOf(options).some((region) => isInside(region, nominal)) ||
      all.filter((other) => overlapsAny(nominal, [other])).length !== 1
    );
  });
};

describe.each(Array.from({ length: 60 }, (_, i) => i + 1))(
  "generated drawer %i",
  (seed) => {
    const options = scenario(seed);
    const project = chest(options);
    const result = fillSpace(project, DRAWER, CATALOG, { idSeed: "s" });
    if (result === null) throw new Error("no space");
    const bounds = project.spaceTypes[0].outline as Rect;

    test("has bodies and gaps that cover the space exactly once", () => {
      const bodies = result.placedParts.map((p) => footprint(p, result).body);
      expect(badPieces(bounds, bodies, result.gaps)).toBe(0);
    });

    test("keeps the kept parts and adds only legal parts", () => {
      const kept = project.spaces[0].layout.placedParts;
      expect(result.placedParts.slice(0, kept.length)).toEqual([...kept]);
      expect(brokenRules(project, options, result)).toEqual([]);
    });

    test("leaves no space where an allowed part fits", () => {
      expect(gapArea(result.gaps, "free")).toBe(0);
      expect(gridlessFit(project, options, result)).toBe(false);
    });

    test("gives the same result again", () => {
      const next = {
        ...project,
        spaces: [
          {
            ...project.spaces[0],
            layout: {
              ...project.spaces[0].layout,
              placedParts: result.placedParts,
              grids: result.grids,
            },
          },
        ],
      };
      expect(fillSpace(next, DRAWER, CATALOG, { idSeed: "t" })).toEqual(result);
    });
  },
);
