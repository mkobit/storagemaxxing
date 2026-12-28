import { describe, expect, test } from "bun:test";
import {
  isSystemAllowed,
  type Constraint,
} from "@storagemaxxing/domain/Constraints";
import type { Placement } from "@storagemaxxing/domain/Placement";
import type { Project } from "@storagemaxxing/domain/Project";
import {
  rectRight,
  rectBottom,
  type Rect,
} from "@storagemaxxing/geometry/Outline";
import { isUsableContainer } from "../src/AllowedParts";
import { fillSurface } from "../src/Fill";
import type { SurfaceFill } from "../src/FillLayout";
import {
  CATALOG,
  chest,
  customBox,
  DRAWER,
  only,
  rectMm,
  userBox,
  type DrawerOptions,
} from "./fixtures";
import { badPieces, footprint, gapArea, isInside, overlapsAny } from "./oracle";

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
    areas:
      random(seed, 5) < 0.5
        ? undefined
        : [rectMm(0, 0, split, depth), rectMm(split, 0, width - split, depth)],
    obstructions: Array.from({ length: between(seed, 6, 0, 3) }, (_, i) => [
      box(10 + i * 4),
      random(seed, 7 + i) < 0.5 ? undefined : between(seed, 8 + i, 5, 40),
    ]),
    placements: [
      ...Array.from({ length: between(seed, 30, 0, 2) }, (_, i) =>
        customBox(`custom-${i}`, box(40 + i * 4)),
      ),
      ...(random(seed, 50) < 0.5
        ? [userBox("user", "gridfinity-2x1x1", width - 40, depth - 20)]
        : []),
    ],
    constraints: systems.length === 0 ? [] : [only(...systems)],
  };
};

const newBoxes = (project: Project, result: SurfaceFill) => {
  const kept = project.surfaces[0].layout.placements.length;
  return result.placements.slice(kept);
};

const allowedParts = (project: Project) => {
  const context = {
    projectId: project.id,
    surfaceId: DRAWER,
  };
  return CATALOG.parts
    .filter((part) => isUsableContainer(part, {}))
    .filter((part) =>
      isSystemAllowed(
        project.constraints satisfies readonly Constraint[],
        context,
        part.systemId,
      ),
    );
};

/** A part without a grid that fits at a corner that edges make. */
const gridlessFit = (project: Project, result: SurfaceFill): boolean => {
  const surface = project.surfaces[0];
  const height = project.surfaceShapes[0].usableHeight;
  const boxes = result.placements.map((p) => footprint(p, result).nominal);
  return allowedParts(project).some((part) => {
    if (part.kind !== "container" || part.gridFootprint !== undefined) {
      return false;
    }
    if (part.size.height > height) return false;
    const blocked = [
      ...boxes,
      ...surface.obstructions
        .filter((o) => (o.maxAllowedHeight ?? 0) < part.size.height)
        .map((o) => o.outline),
    ];
    const clearance = 2 * part.clearancePerSide;
    const sizes = [
      [part.size.width + clearance, part.size.depth + clearance],
      [part.size.depth + clearance, part.size.width + clearance],
    ];
    return surface.areas.some(({ outline }) => {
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

const brokenRules = (project: Project, result: SurfaceFill) => {
  const surface = project.surfaces[0];
  const shape = project.surfaceShapes[0];
  const all = result.placements.map((p) => footprint(p, result).nominal);
  const allowed = new Set(allowedParts(project).map((p) => p.id));
  return newBoxes(project, result).filter((placement: Placement) => {
    const { nominal, height } = footprint(placement, result);
    const tooLow = surface.obstructions.some(
      (o) =>
        (o.maxAllowedHeight ?? 0) < height && overlapsAny(nominal, [o.outline]),
    );
    return (
      placement.kind !== "catalog" ||
      !allowed.has(placement.partId) ||
      height > shape.usableHeight ||
      tooLow ||
      !surface.areas.some((area) => isInside(area.outline, nominal)) ||
      all.filter((other) => overlapsAny(nominal, [other])).length !== 1
    );
  });
};

describe.each(Array.from({ length: 60 }, (_, i) => i + 1))(
  "generated drawer %i",
  (seed) => {
    const project = chest(scenario(seed));
    const result = fillSurface(project, DRAWER, CATALOG, { idSeed: "s" });
    if (result === null) throw new Error("no surface");
    const bounds = project.surfaceShapes[0].outline as Rect;

    test("has bodies and gaps that cover the surface exactly once", () => {
      const bodies = result.placements.map((p) => footprint(p, result).body);
      expect(badPieces(bounds, bodies, result.gaps)).toBe(0);
    });

    test("keeps the kept boxes and adds only legal boxes", () => {
      const kept = project.surfaces[0].layout.placements;
      expect(result.placements.slice(0, kept.length)).toEqual([...kept]);
      expect(brokenRules(project, result)).toEqual([]);
    });

    test("leaves no space where an allowed part fits", () => {
      expect(gapArea(result.gaps, "free")).toBe(0);
      expect(gridlessFit(project, result)).toBe(false);
    });

    test("gives the same result again", () => {
      const next = {
        ...project,
        surfaces: [
          {
            ...project.surfaces[0],
            layout: {
              ...project.surfaces[0].layout,
              placements: result.placements,
              gridInstallations: result.gridInstallations,
            },
          },
        ],
      };
      expect(fillSurface(next, DRAWER, CATALOG, { idSeed: "t" })).toEqual(
        result,
      );
    });
  },
);
