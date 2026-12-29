import { describe, expect, test } from "bun:test";
import {
  placedPartId,
  projectId,
  spaceId,
  systemId,
  zoneId,
} from "@storagemaxxing/domain/Ids";
import type { ConflictReason } from "@storagemaxxing/domain/Effects";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import type { Rule, RuleContent } from "@storagemaxxing/domain/Rules";
import {
  projectScope,
  spaceScope,
  zoneScope,
  type Scope,
} from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { rectArea, type Rect } from "@storagemaxxing/geometry/Outline";
import { rectsOverlap } from "@storagemaxxing/geometry/Partition";
import { compareSystems } from "../src/Compare";
import { fillSpace, layoutEffects } from "../src/Fill";
import type { FillCatalog } from "../src/FillInput";
import type { SpaceFill } from "../src/FillLayout";
import {
  atLeast,
  CATALOG,
  chest,
  customPart,
  DRAWER,
  only,
  rectMm,
  rule,
  userPart,
} from "./fixtures";
import { badPieces, footprint, gapArea, isInside } from "./oracle";

const fill = (
  project: Project,
  catalog: FillCatalog = CATALOG,
  includeIllustrative = false,
): SpaceFill => {
  const result = fillSpace(project, DRAWER, catalog, {
    idSeed: "s",
    includeIllustrative,
  });
  if (result === null) throw new Error("no space");
  return result;
};

const withParts = (...ids: readonly string[]): FillCatalog => ({
  ...CATALOG,
  parts: CATALOG.parts.filter((part) => ids.includes(part.id)),
});

const inZone = (index: number): Scope =>
  zoneScope(DRAWER, zoneId(`zone-${index}`));

const systems = (...ids: readonly string[]): RuleContent => ({
  kind: "allowedSystems",
  systemIds: ids.map((id) => systemId(id)),
});
const leaveOpen: RuleContent = { kind: "leaveOpen" };
const upTo = (limit: number): RuleContent => ({
  kind: "maxHeight",
  maxHeight: mmToUm(limit),
});

const nominals = (result: SpaceFill) =>
  result.placedParts.map((part) => footprint(part, result).nominal);

/** The parts that touch a rectangle, as catalog IDs. */
const partsAt = (result: SpaceFill, area: Rect): readonly string[] =>
  result.placedParts
    .filter((part) => rectsOverlap(footprint(part, result).nominal, area))
    .map((part) => (part.kind === "catalog" ? part.partId : "custom"));

const reasonsOf = (result: SpaceFill) =>
  result.effects.map((e) => (e.status === "satisfied" ? "ok" : e.reason));

const expectComplete = (project: Project, result: SpaceFill) => {
  const bounds = project.spaceTypes[0].outline;
  const bodies = result.placedParts.map((p) => footprint(p, result).body);
  expect(badPieces(bounds, bodies, result.gaps)).toBe(0);
};

describe("a rail over two zones", () => {
  const rail = rectMm(0, 42, 252, 42);
  const project = chest({
    width: 252,
    depth: 126,
    height: 60,
    zones: [rectMm(0, 0, 126, 126), rectMm(126, 0, 126, 126)],
    limits: [[rail, 10]],
    rules: [
      rule("left", systems("gridfinity"), inZone(0)),
      rule("right", systems("schaller"), inZone(1)),
    ],
  });
  const result = fill(project);

  test("limits the height in the two zones, and does not divide them", () => {
    expect(result.effects).toEqual([]);
    const heights = result.placedParts
      .map((part) => footprint(part, result))
      .filter(({ nominal }) => rectsOverlap(nominal, rail))
      .map((part) => part.height);
    expect(heights.length).toBeGreaterThan(0);
    expect(Math.max(...heights)).toBeLessThanOrEqual(mmToUm(10));
    // Each Schaller bin is higher than the rail permits.
    expect(partsAt(result, rectMm(126, 42, 126, 42))).toEqual([]);
    expect(gapArea(result.gaps, "reserved")).toBe(126_000 * 42_000);
    expectComplete(project, result);
  });

  test("a low bin can go across the edge of the rail", () => {
    const low = fill(project, withParts("gridfinity-3x3x1"));
    expect(nominals(low)).toEqual([rectMm(0, 0, 126, 126)]);
  });

  test("the lowest limit wins where two limits overlap", () => {
    const both = chest({
      width: 84,
      depth: 42,
      limits: [
        [rectMm(0, 0, 84, 42), 14],
        [rectMm(42, 0, 42, 42), 7],
      ],
      rules: [only("gridfinity")],
    });
    const result = fill(
      both,
      withParts("gridfinity-1x1x1", "gridfinity-1x1x2", "gridfinity-1x1x3"),
    );
    const heights = result.placedParts.map((part) => [
      part.position.x / 1_000,
      footprint(part, result).height / 1_000,
    ]);
    expect(heights.toSorted()).toEqual([
      [0, 14],
      [42, 7],
    ]);
  });

  test.each([
    ["project", projectScope(projectId("home"))],
    ["space", spaceScope(DRAWER)],
  ])("a limit of the %s applies in each zone", (_, scope) => {
    const limited = fill(
      chest({
        width: 126,
        depth: 84,
        zones: [rectMm(0, 0, 42, 84)],
        rules: [
          only("gridfinity"),
          rule("low", upTo(14), scope),
          rule("high", upTo(50), inZone(0)),
        ],
      }),
    );
    expect(
      new Set(limited.placedParts.map((p) => footprint(p, limited).height)),
    ).toEqual(new Set([mmToUm(14)]));
  });
});

describe("a zone inside a zone", () => {
  const outer = rectMm(0, 0, 210, 210);
  const inner = rectMm(42, 42, 84, 84);
  const options = { width: 300, depth: 210, zones: [outer, inner] };

  test("the inner zone has its own systems, and the ring is complete", () => {
    const project = chest({
      ...options,
      rules: [
        only("akromils"),
        rule("outer", systems("gridfinity"), inZone(0)),
        rule("inner", systems("schaller"), inZone(1)),
      ],
    });
    const result = fill(project);
    expect(result.effects).toEqual([]);
    const inside = partsAt(result, inner);
    expect(inside.length).toBeGreaterThan(0);
    expect(inside.every((id) => id.startsWith("schaller"))).toBe(true);
    const ring = result.placedParts.filter(
      (part) => part.kind === "catalog" && part.partId.startsWith("gridfinity"),
    );
    // 5 x 5 cells without the 2 x 2 cells of the inner zone.
    expect(
      ring.reduce(
        (area, part) => area + rectArea(footprint(part, result).nominal),
        0,
      ),
    ).toBe(21 * 42_000 * 42_000);
    expectComplete(project, result);
  });

  test("an inner zone without a choice follows the outer zone", () => {
    const result = fill(
      chest({
        ...options,
        rules: [
          only("akromils"),
          rule("outer", systems("schaller"), inZone(0)),
        ],
      }),
    );
    expect(partsAt(result, inner).length).toBeGreaterThan(0);
    expect(
      partsAt(result, inner).every((id) => id.startsWith("schaller")),
    ).toBe(true);
  });

  test("the grids of the two zones do not overlap", () => {
    const result = fill(
      chest({
        ...options,
        height: 100,
        rules: [
          rule("outer", systems("gridfinity"), inZone(0)),
          rule("inner", systems("opengrid"), inZone(1)),
        ],
      }),
      CATALOG,
      true,
    );
    const grids = result.gridInstallations;
    expect(new Set(grids.map((grid) => String(grid.gridId))).size).toBe(2);
    expect(
      grids.flatMap((a, i) =>
        grids.slice(i + 1).filter((b) => rectsOverlap(a.extent, b.extent)),
      ),
    ).toEqual([]);
    expect(
      partsAt(result, inner).every((id) => id.startsWith("opengrid")),
    ).toBe(true);
  });

  test("a part in the inner zone counts for the two zones", () => {
    const scoped = (index: number): Rule => ({
      ...atLeast(1, "gridfinity-2x2x4", inZone(index)),
      ...{ id: rule(`keep-${index}`, leaveOpen).id },
    });
    const result = fill(
      chest({
        ...options,
        rules: [only("gridfinity"), scoped(0), scoped(1)],
      }),
      withParts("gridfinity-2x2x4"),
    );
    expect(partsAt(result, inner)).toEqual(["gridfinity-2x2x4"]);
    expect(result.effects).toEqual([]);
  });
});

describe("an L-shaped region", () => {
  test("a long loose bin goes across the internal cut", () => {
    // The L is 100 mm wide at the right and at the back.
    const project = chest({
      width: 400,
      depth: 400,
      zones: [rectMm(0, 0, 300, 300)],
      rules: [rule("open", leaveOpen, inZone(0))],
    });
    const result = fill(project, withParts("schaller-2x3x12"));
    expect(nominals(result)).toEqual([
      rectMm(300, 0, 76.2, 304.8),
      rectMm(0, 304.8, 304.8, 76.2),
    ]);
    expectComplete(project, result);
  });

  test("a long bin on a grid goes across the internal cut", () => {
    const project = chest({
      width: 126,
      depth: 126,
      zones: [rectMm(0, 0, 84, 84)],
      limits: [[rectMm(0, 84, 42, 42)]],
      rules: [only("gridfinity"), rule("open", leaveOpen, inZone(0))],
    });
    const result = fill(project, withParts("gridfinity-3x1x4"));
    expect(nominals(result)).toEqual([rectMm(84, 0, 42, 126)]);
    expectComplete(project, result);
    // The saved layout gives the same positions: no free place is left.
    expect(
      fill(
        {
          ...project,
          spaces: [
            {
              ...project.spaces[0],
              layout: {
                ...project.spaces[0].layout,
                placedParts: result.placedParts,
                gridInstallations: result.gridInstallations,
              },
            },
          ],
        },
        withParts("gridfinity-3x1x4"),
      ),
    ).toEqual(result);
  });

  test("a bin of the user stays in the L with no conflict", () => {
    const long = {
      ...userPart("long", "gridfinity-3x1x4", 84, 0),
      rotation: 90,
    } as const satisfies PlacedPart;
    const result = fill(
      chest({
        width: 126,
        depth: 126,
        zones: [rectMm(0, 0, 84, 84)],
        placedParts: [long],
        rules: [only("gridfinity"), rule("open", leaveOpen, inZone(0))],
      }),
    );
    expect(result.placedParts[0]).toEqual(long);
    expect(result.effects).toEqual([]);
  });

  test("a bar through the space gives each side its own grid corner", () => {
    const result = fill(
      chest({
        width: 200,
        depth: 84,
        zones: [rectMm(84, 0, 20, 84)],
        rules: [only("gridfinity"), rule("open", leaveOpen, inZone(0))],
      }),
    );
    expect(result.gridInstallations.map((grid) => grid.extent)).toEqual([
      rectMm(0, 0, 84, 84),
      rectMm(104, 0, 84, 84),
    ]);
  });
});

describe("leave open", () => {
  const zone = rectMm(0, 0, 100, 84);
  const options = { width: 226, depth: 84, zones: [zone] };
  const rules = [only("gridfinity"), rule("open", leaveOpen, inZone(0))];

  test("fill puts nothing there, and all of it is free", () => {
    const project = chest({ ...options, rules });
    const result = fill(project);
    expect(partsAt(result, zone)).toEqual([]);
    expect(result.placedParts.length).toBeGreaterThan(0);
    expect(gapArea(result.gaps, "free")).toBe(rectArea(zone));
    expectComplete(project, result);
  });

  test("a blocked part of it is reserved", () => {
    const result = fill(
      chest({
        ...options,
        rules,
        limits: [[rectMm(0, 0, 10, 84)], [rectMm(10, 0, 10, 84), 5]],
      }),
    );
    expect(gapArea(result.gaps, "reserved")).toBe(10_000 * 84_000);
    expect(gapArea(result.gaps, "free")).toBe(90_000 * 84_000);
  });

  test("a part of the user stays there and is reported", () => {
    const mine = customPart("mine", rectMm(10, 10, 20, 20));
    const result = fill(chest({ ...options, rules, placedParts: [mine] }));
    expect(result.placedParts[0]).toEqual(mine);
    expect(result.effects).toEqual([
      {
        status: "violated",
        reason: "left-open",
        target: { kind: "rule", ruleId: rules[1].id },
        spaceId: DRAWER,
        placedPartIds: [placedPartId("mine")],
      },
    ]);
  });

  test("a comparison also leaves it open", () => {
    const rows = compareSystems(
      chest({
        ...options,
        rules: [...rules, rule("inner", systems("schaller"), inZone(1))],
        zones: [zone, rectMm(0, 0, 60, 60)],
      }),
      { kind: "space", spaceId: DRAWER },
      CATALOG,
      { idSeed: "c", systemIds: [systemId("gridfinity")] },
    );
    // The inner zone uses the compared system. The rest of the zone is open.
    expect(rows[0].freeArea).toBe(rectArea(zone) - 60_000 * 60_000);
  });
});

describe("a choice applies to a part that is fully in the zone", () => {
  const project = (x: number) =>
    chest({
      width: 252,
      depth: 84,
      zones: [rectMm(126, 0, 126, 84)],
      placedParts: [userPart("mine", "gridfinity-1x1x1", x, 0)],
      rules: [rule("right", systems("schaller"), inZone(0))],
    });

  test.each<readonly [number, readonly ConflictReason[]]>([
    [0, []],
    [105, ["crosses-zone-edge"]],
    [126, ["system-not-allowed"]],
  ])("a part at %i mm", (x, reasons) => {
    expect(reasonsOf(fill(project(x)))).toEqual([...reasons]);
  });
});

test("a zone outside the space is reported, and its inside applies", () => {
  const outline = rectMm(84, 0, 84, 84);
  const project = chest({
    width: 126,
    depth: 84,
    limits: [[outline]],
    rules: [only("gridfinity")],
  });
  const result = fill(project);
  const effect = {
    status: "conflict",
    reason: "outside-space",
    target: { kind: "zone", spaceId: DRAWER, zoneId: zoneId("limit-0") },
    spaceId: DRAWER,
    placedPartIds: [],
    outline,
  } as const;
  expect(result.effects).toEqual([effect]);
  expect(layoutEffects(project, [DRAWER], CATALOG)).toEqual([effect]);
  expect(gapArea(result.gaps, "reserved")).toBe(42_000 * 84_000);
  expectComplete(project, result);
});

/** A fixed pseudo-random value from 0 up to 1 for a seed and a position. */
const random = (seed: number, at: number): number => {
  const value = Math.sin(seed * 7919 + at * 49297) * 233280;
  return value - Math.floor(value);
};

const between = (seed: number, at: number, min: number, max: number) =>
  Math.floor(min + random(seed, at) * (max - min + 1));

describe.each(Array.from({ length: 40 }, (_, i) => i + 1))(
  "generated zones %i",
  (seed) => {
    const [width, depth] = [
      between(seed, 1, 150, 420),
      between(seed, 2, 150, 320),
    ];
    const outer = rectMm(
      between(seed, 3, 0, 40),
      between(seed, 4, 0, 40),
      between(seed, 5, 80, width - 40),
      between(seed, 6, 80, depth - 40),
    );
    const inner = rectMm(
      outer.x / 1_000 + between(seed, 7, 0, 30),
      outer.y / 1_000 + between(seed, 8, 0, 30),
      between(seed, 9, 20, outer.width / 1_000 - 30),
      between(seed, 10, 20, outer.height / 1_000 - 30),
    );
    // It has no choice, so it can partly overlap the other two.
    const plain = rectMm(
      between(seed, 11, 0, width - 60),
      between(seed, 12, 0, depth - 60),
      between(seed, 13, 20, 60),
      between(seed, 14, 20, 60),
    );
    const zones = [outer, inner, plain];
    const limit = [
      rectMm(between(seed, 15, 0, width - 30), 0, 30, depth),
      between(seed, 16, 0, 1) * 21,
    ] as const;
    const names = ["gridfinity", "schaller"] as const;
    const pick = (at: number) => names[between(seed, at, 0, 1)];
    const choices = { outer: pick(17), inner: pick(18), space: pick(19) };
    const project = chest({
      width,
      depth,
      height: 50,
      zones,
      limits: [limit],
      rules: [
        only(choices.space),
        rule("outer", systems(choices.outer), inZone(0)),
        rule("inner", systems(choices.inner), inZone(1)),
      ],
    });
    const result = fill(project);

    const isOnOneSide = (rect: Rect): boolean =>
      zones.every((zone) => isInside(zone, rect) || !rectsOverlap(zone, rect));
    const systemAt = (rect: Rect): string => {
      if (isInside(inner, rect)) return choices.inner;
      return isInside(outer, rect) ? choices.outer : choices.space;
    };

    test("has bodies and gaps that cover the space exactly once", () => {
      expectComplete(project, result);
      expect(result.gaps.every((gap) => isOnOneSide(gap.outline))).toBe(true);
    });

    test("puts each part in one region, with the system of that region", () => {
      const wrong = result.placedParts.filter((part) => {
        const { nominal, height } = footprint(part, result);
        return (
          !isOnOneSide(nominal) ||
          part.kind !== "catalog" ||
          !part.partId.startsWith(systemAt(nominal)) ||
          (height > mmToUm(limit[1]) && rectsOverlap(nominal, limit[0]))
        );
      });
      expect(wrong).toEqual([]);
      expect(result.effects).toEqual([]);
    });

    test("leaves no place where a loose bin fits", () => {
      expect(gapArea(result.gaps, "free")).toBe(0);
      const taken = nominals(result);
      const edges = (from: "x" | "y", size: "width" | "height") =>
        [...taken, ...zones, limit[0], project.spaceTypes[0].outline].flatMap(
          (rect) => [rect[from] / 1_000, (rect[from] + rect[size]) / 1_000],
        );
      const bounds = rectMm(0, 0, width, depth);
      // The smallest Schaller bin that is higher than the limit.
      const sizes = [
        [25.4, 50.8],
        [50.8, 25.4],
      ];
      const spots = sizes.flatMap(([w, d]) =>
        edges("x", "width").flatMap((x) =>
          edges("y", "height").map((y) => rectMm(x, y, w, d)),
        ),
      );
      const free = spots.filter(
        (rect) =>
          isInside(bounds, rect) &&
          isOnOneSide(rect) &&
          systemAt(rect) === "schaller" &&
          ![...taken, limit[0]].some((other) => rectsOverlap(other, rect)),
      );
      expect(free).toEqual([]);
    });
  },
);

test("an unknown space has no zones to fill", () => {
  expect(
    fillSpace(chest({ width: 42, depth: 42 }), spaceId("x"), CATALOG, {
      idSeed: "s",
    }),
  ).toBeNull();
});
