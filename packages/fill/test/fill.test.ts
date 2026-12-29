import { describe, expect, test } from "bun:test";
import {
  gridId,
  gridInstallationId,
  groupId,
  keepTogetherGroupId,
  partId,
  placedPartId,
  spaceId,
} from "@storagemaxxing/domain/Ids";
import { HexColorSchema } from "@storagemaxxing/domain/Colors";
import type { ConflictReason } from "@storagemaxxing/domain/Effects";
import type { GridInstallation } from "@storagemaxxing/domain/GridInstallation";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import { spaceScope } from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import {
  fillScope,
  fillSpace,
  fillSpaceList,
  layoutEffects,
  spaceGaps,
} from "../src/Fill";
import type { SpaceFill } from "../src/FillLayout";
import {
  atLeast,
  CATALOG,
  chest,
  customPart,
  DRAWER,
  only,
  REAL_DRAWER,
  rectMm,
  rule,
  userPart,
  type DrawerOptions,
} from "./fixtures";
import { footprint, gapArea, overlapsAny } from "./oracle";

const fill = (project: Project, idSeed = "s", includeIllustrative = false) => {
  const result = fillSpace(project, DRAWER, CATALOG, {
    idSeed,
    includeIllustrative,
  });
  if (result === null) throw new Error("no space");
  return result;
};

const apply = (project: Project, result: SpaceFill): Project => ({
  ...project,
  spaces: project.spaces.map((space) =>
    space.id === result.spaceId
      ? {
          ...space,
          layout: {
            ...space.layout,
            placedParts: result.placedParts,
            gridInstallations: result.gridInstallations,
          },
        }
      : space,
  ),
});

const cellsOf = (result: SpaceFill): number =>
  result.placedParts.reduce((total, placedPart) => {
    const { nominal } = footprint(placedPart, result);
    return total + (nominal.width / 42_000) * (nominal.height / 42_000);
  }, 0);

const partsOf = (placedParts: readonly PlacedPart[]) =>
  placedParts.map((p) => (p.kind === "catalog" ? p.partId : "custom"));

const reasonsOf = (result: SpaceFill) =>
  result.effects.map((e) => (e.status === "satisfied" ? "ok" : e.reason));

describe("fill on a grid", () => {
  const project = chest({ ...REAL_DRAWER, rules: [only("gridfinity")] });
  const result = fill(project);

  test("fills all 14 x 9 cells of the real drawer", () => {
    expect(cellsOf(result)).toBe(126);
    expect(result.gridInstallations.map((g) => g.extent)).toEqual([
      rectMm(0, 0, 588, 378),
    ]);
  });

  test("mixes sizes and uses the tallest height", () => {
    const sizes = new Set(partsOf(result.placedParts));
    expect(sizes.size).toBeGreaterThanOrEqual(5);
    expect([...sizes].every((id) => id.endsWith("x4"))).toBe(true);
  });

  test("gives a deep-equal result with the same IDs on a refill", () => {
    expect(fill(project)).toEqual(result);
    expect(fill(apply(project, result), "other")).toEqual(result);
  });

  test("makes short IDs that the project does not have", () => {
    const taken = chest({
      ...REAL_DRAWER,
      placedParts: [userPart("s-0", "gridfinity-1x1x4", 0, 0)],
      rules: [only("gridfinity")],
    });
    const ids = fill(taken).placedParts.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(Math.max(...ids.map((id) => id.length))).toBeLessThanOrEqual(4);
  });

  test("labels the space outside the cells off grid", () => {
    expect(gapArea(result.gaps, "off-grid")).toBe(
      609_600 * 400_050 - 588_000 * 378_000,
    );
    expect(gapArea(result.gaps, "free")).toBe(0);
  });
});

describe("kept parts", () => {
  const base = userPart("mine", "gridfinity-1x1x1", 84, 42);
  const auto: PlacedPart = { ...base, origin: "auto" };
  const red = {
    kind: "part" as const,
    color: HexColorSchema.parse("#ff0000"),
  };
  const kept: ReadonlyArray<readonly [string, PlacedPart]> = [
    ["added, moved, or swapped", base],
    ["labeled", { ...auto, label: "Screws" }],
    ["colored", { ...auto, partColor: red }],
    [
      "fixed in size",
      { ...auto, settings: { ...auto.settings, fixedSize: true } },
    ],
  ];

  test.each(kept)("keeps a part that is %s, unchanged", (_, part) => {
    const project = chest({
      width: 210,
      depth: 126,
      placedParts: [part],
      rules: [only("gridfinity")],
    });
    const result = fill(project);
    expect(result.placedParts[0]).toEqual(part);
    expect(result.placedParts.length).toBeGreaterThan(1);
    expect(cellsOf(result)).toBe(15);
    expect(result.effects).toEqual([]);
  });

  test("replaces an automatic part", () => {
    const project = chest({
      width: 210,
      depth: 126,
      placedParts: [auto],
      rules: [only("gridfinity")],
    });
    expect(fill(project).placedParts.map((p) => p.id)).not.toContain(
      placedPartId("mine"),
    );
  });

  test("stays and is reported when two parts overlap", () => {
    const result = fill(
      chest({
        width: 210,
        depth: 126,
        placedParts: [
          userPart("a", "gridfinity-2x2x1", 0, 0),
          userPart("b", "gridfinity-2x2x1", 42, 42),
        ],
        rules: [only("gridfinity")],
      }),
    );
    expect(result.effects).toEqual([
      {
        status: "conflict",
        reason: "overlap",
        target: { kind: "placedPart", placedPartId: placedPartId("a") },
        spaceId: DRAWER,
        placedPartIds: [placedPartId("a"), placedPartId("b")],
        outline: rectMm(42, 42, 42, 42),
      },
    ]);
  });

  test.each<readonly [ConflictReason, Partial<DrawerOptions>]>([
    ["obstructed", { obstructions: [[rectMm(0, 0, 10, 10)] as const] }],
    ["too-high", { obstructions: [[rectMm(0, 0, 10, 10), 5] as const] }],
    ["too-high", { height: 6 }],
    ["outside-space", { width: 40 }],
    [
      "crosses-area-edge",
      { areas: [rectMm(0, 0, 20, 126), rectMm(20, 0, 190, 126)] },
    ],
    ["system-not-allowed", { rules: [only("schaller")] }],
  ])("reports %s", (reason, options) => {
    const part = userPart("a", "gridfinity-1x1x1", 0, 0);
    const result = fill(
      chest({ width: 210, depth: 126, placedParts: [part], ...options }),
    );
    expect(result.placedParts[0]).toEqual(part);
    expect(reasonsOf(result)).toEqual([reason]);
    expect(result.effects[0]?.placedPartIds).toEqual([part.id]);
  });

  test.each<readonly [string, number, readonly ConflictReason[]]>([
    ["adjacent", 42, []],
    ["apart", 84, ["not-adjacent"]],
  ])("checks a keep-together group that is %s", (_, x, reasons) => {
    const together = (id: string, at: number): PlacedPart => ({
      ...userPart(id, "gridfinity-1x1x1", at, 0),
      settings: {
        ...base.settings,
        keepTogether: {
          groupId: keepTogetherGroupId("g"),
          mode: "adjacent",
        },
      },
    });
    const parts = [together("a", 0), together("b", x)];
    const result = fill(chest({ width: 210, depth: 42, placedParts: parts }));
    expect(result.placedParts.slice(0, 2)).toEqual(parts);
    expect(reasonsOf(result)).toEqual([...reasons]);
  });

  test("reports a placed part with an unknown catalog part and does not fail", () => {
    const part = userPart("a", "gone", 0, 0);
    const result = fill(chest({ width: 210, depth: 126, placedParts: [part] }));
    expect(result.placedParts[0]).toEqual(part);
    expect(result.unresolved).toEqual([
      {
        placedPartId: part.id,
        partId: partId("gone"),
        reason: "unknown-part",
      },
    ]);
  });
});

describe("rules", () => {
  test("fills a preferred system first and does not exclude the others", () => {
    const soft = rule(
      "pref",
      { kind: "allowedSystems", systemIds: [CATALOG.systems[1].id] },
      undefined,
      "soft",
    );
    const result = fill(chest({ width: 115, depth: 84, rules: [soft] }));
    expect(partsOf(result.placedParts)[0]).toStartWith("gridfinity-");
    expect(
      partsOf(result.placedParts).some((id) => !id.startsWith("gridfinity-")),
    ).toBe(true);
  });

  test("uses illustrative parts only when the caller asks", () => {
    const project = chest({
      width: 280,
      depth: 280,
      rules: [only("opengrid")],
    });
    expect(fill(project).placedParts).toEqual([]);
    expect(gapArea(fill(project).gaps, "too-small")).toBe(280_000 * 280_000);
    expect(fill(project, "s", true).placedParts.length).toBeGreaterThan(0);
  });

  test("puts the required count first", () => {
    const result = fill(
      chest({
        width: 126,
        depth: 126,
        rules: [only("gridfinity"), atLeast(2, "gridfinity-3x1x2")],
      }),
    );
    expect(partsOf(result.placedParts).slice(0, 2)).toEqual([
      partId("gridfinity-3x1x2"),
      partId("gridfinity-3x1x2"),
    ]);
    expect(result.effects).toEqual([]);
  });

  test("passes the remaining count to the next space", () => {
    const scope = { kind: "group", groupId: groupId("chest") } as const;
    const project = chest({
      width: 126,
      depth: 126,
      drawers: 3,
      rules: [only("gridfinity"), atLeast(4, "gridfinity-3x3x4", scope)],
    });
    const result = fillScope(project, scope, CATALOG, { idSeed: "s" });
    expect(result.spaces.map((s) => partsOf(s.placedParts))).toEqual([
      [partId("gridfinity-3x3x4")],
      [partId("gridfinity-3x3x4")],
      [partId("gridfinity-3x3x4")],
    ]);
    expect(result.effects).toEqual([
      {
        status: "violated",
        reason: "count-not-met",
        target: {
          kind: "rule",
          ruleId: project.rules[1].id,
        },
        spaceId: undefined,
        placedPartIds: result.spaces.flatMap((s) =>
          s.placedParts.map((p) => p.id),
        ),
      },
    ]);
    const ids = result.spaces.flatMap((s) => s.placedParts.map((p) => p.id));
    expect(new Set(ids).size).toBe(3);
  });

  test("reports a count that cannot be met on one space", () => {
    const result = fill(
      chest({
        width: 126,
        depth: 126,
        rules: [
          only("gridfinity"),
          atLeast(2, "gridfinity-3x3x4", spaceScope(DRAWER)),
        ],
      }),
    );
    expect(reasonsOf(result)).toEqual(["count-not-met"]);
  });
});

describe("gap reasons", () => {
  const twoByTwo = {
    ...CATALOG,
    parts: CATALOG.parts.filter((p) => p.id === "gridfinity-2x2x4"),
  };

  test("finds free space that a division into strips hides", () => {
    const project = chest({
      width: 126,
      depth: 126,
      placedParts: [customPart("a", rectMm(0, 42, 42, 42))],
    });
    const gaps = spaceGaps(project, DRAWER, twoByTwo, {}) ?? [];
    expect(gapArea(gaps, "free")).toBe(84_000 * 126_000);
    expect(gapArea(gaps, "too-small")).toBe(2 * 42_000 * 42_000);
    expect(gapArea(gaps, "off-grid")).toBe(0);
  });

  test("changes too small to free when a smaller system is allowed", () => {
    const options = { width: 30, depth: 60, height: 50 };
    const before = spaceGaps(
      chest({ ...options, rules: [only("gridfinity")] }),
      DRAWER,
      CATALOG,
      {},
    );
    const after = spaceGaps(
      chest({ ...options, rules: [only("schaller")] }),
      DRAWER,
      CATALOG,
      {},
    );
    expect(gapArea(before ?? [], "too-small")).toBe(30_000 * 60_000);
    expect(gapArea(after ?? [], "free")).toBe(30_000 * 60_000);
  });

  test("is reserved only where no allowed part can go", () => {
    const project = chest({
      width: 126,
      depth: 84,
      obstructions: [
        [rectMm(0, 0, 42, 42)],
        [rectMm(42, 0, 42, 42), 10],
        [rectMm(84, 0, 42, 42), 3],
      ],
      rules: [only("gridfinity")],
    });
    const result = fill(project);
    expect(gapArea(result.gaps, "reserved")).toBe(2 * 42_000 * 42_000);
    const low = result.placedParts.filter(
      (p) => p.position.y === mmToUm(0) && p.position.x === mmToUm(42),
    );
    expect(partsOf(low)).toEqual([partId("gridfinity-1x1x1")]);
  });

  test("counts the difference between the footprint and the body", () => {
    const result = fill(
      chest({ width: 42, depth: 42, rules: [only("gridfinity")] }),
    );
    expect(gapArea(result.gaps, "clearance")).toBe(
      42_000 * 42_000 - 41_500 * 41_500,
    );
  });
});

test("returns null for an unknown space", () => {
  const project = chest({ width: 42, depth: 42 });
  expect(
    fillSpace(project, spaceId("nope"), CATALOG, { idSeed: "s" }),
  ).toBeNull();
});

test("does not overlap a custom part that a new grid makes larger", () => {
  const project = chest({
    width: 126,
    depth: 42,
    placedParts: [customPart("a", rectMm(0, 0, 42, 42))],
    rules: [only("gridfinity")],
  });
  const result = fill(project);
  const [custom, ...added] = result.placedParts.map(
    (p) => footprint(p, result).nominal,
  );
  expect(added.length).toBeGreaterThan(0);
  expect(overlapsAny(custom, added)).toBe(false);
  expect(fill(apply(project, result))).toEqual(result);
});

describe("grids on a refill", () => {
  const drawer = { width: 420, depth: 336, height: 60 };
  const gridfinity = chest({ ...drawer, rules: [only("gridfinity")] });
  const gridsOf = (result: SpaceFill) =>
    result.gridInstallations.map((grid) => String(grid.gridId));
  const withGrid = (
    project: Project,
    change: (grid: GridInstallation) => GridInstallation,
  ): Project => ({
    ...project,
    spaces: project.spaces.map((space) => ({
      ...space,
      layout: {
        ...space.layout,
        gridInstallations: space.layout.gridInstallations.map(change),
      },
    })),
  });

  test("replaces the automatic grid when the allowed system changes", () => {
    const saved = apply(gridfinity, fill(gridfinity));
    const changed = { ...saved, rules: [only("opengrid")] };
    const result = fill(changed, "t", true);
    expect(result.placedParts.length).toBeGreaterThan(0);
    expect(result.gridInstallations).toHaveLength(1);
    expect(gridsOf(result)).toEqual(gridsOf(fill(changed, "u", true)));
    expect(gridsOf(result)).not.toEqual(gridsOf(fill(gridfinity)));
  });

  test("removes the automatic grid when no part uses it", () => {
    const saved = apply(gridfinity, fill(gridfinity));
    const result = fill({ ...saved, rules: [only("schaller")] });
    expect(result.gridInstallations).toEqual([]);
  });

  test("keeps a grid of the user", () => {
    const mine: GridInstallation = {
      id: gridInstallationId("mine"),
      origin: "user",
      gridId: gridId("gridfinity"),
      extent: rectMm(10, 10, 84, 84),
      splitStrategy: { kind: "none" },
    };
    const project = apply(gridfinity, {
      ...fill(gridfinity),
      placedParts: [],
      gridInstallations: [mine],
    });
    expect(fill(project).gridInstallations).toEqual([mine]);
    expect(
      fill({ ...project, rules: [only("schaller")] }).gridInstallations,
    ).toEqual([mine]);
  });

  test("grows with the drawer when a kept part is on it", () => {
    const placedParts = [userPart("mine", "gridfinity-1x1x1", 84, 42)];
    const rules = [only("gridfinity")];
    const small = chest({ ...drawer, placedParts, rules });
    const first = fill(small);
    const large = chest({ ...drawer, width: 630, placedParts, rules });
    const saved = apply(small, first).spaces[0];
    const result = fill({
      ...large,
      spaces: [{ ...saved, areas: large.spaces[0].areas }],
    });
    expect(result.gridInstallations.map((grid) => grid.extent)).toEqual([
      rectMm(0, 0, 630, 336),
    ]);
    expect(result.gridInstallations[0].id).toBe(first.gridInstallations[0].id);
    expect(cellsOf(result)).toBe(15 * 8);
  });

  test("gives a kept part its grid when fill adds no part to the grid", () => {
    const result = fill(
      chest({
        ...drawer,
        placedParts: [userPart("mine", "gridfinity-1x1x1", 0, 0)],
        rules: [only("schaller")],
      }),
    );
    expect(gridsOf(result)).toEqual(gridsOf(fill(gridfinity)));
  });

  test("selects the tile of a new grid when the catalog has only one", () => {
    expect(fill(gridfinity).gridInstallations[0].tilePartId).toBe(
      partId("gridfinity-baseplate-thin"),
    );
    // openGrid has two boards, so the user must select one.
    const other = chest({ ...drawer, rules: [only("opengrid")] });
    expect(
      fill(other, "s", true).gridInstallations[0].tilePartId,
    ).toBeUndefined();
  });

  test("keeps the tile and the split of an automatic grid", () => {
    const tilePartId = partId("my-baseplate");
    const splitStrategy = {
      kind: "uniformGrid",
      maxTileCellsX: 5,
      maxTileCellsY: 4,
    } as const;
    const saved = withGrid(apply(gridfinity, fill(gridfinity)), (grid) => ({
      ...grid,
      tilePartId,
      splitStrategy,
    }));
    const result = fill(saved, "t");
    expect(result.gridInstallations).toEqual(
      saved.spaces[0].layout.gridInstallations,
    );
  });

  test("does not rebuild a grid with a custom split", () => {
    const saved = withGrid(apply(gridfinity, fill(gridfinity)), (grid) => ({
      ...grid,
      splitStrategy: { kind: "custom", tileExtents: [grid.extent] },
    }));
    const result = fill({ ...saved, rules: [only("schaller")] }, "t");
    expect(result.gridInstallations).toEqual(
      saved.spaces[0].layout.gridInstallations,
    );
  });
});

describe("a list of spaces", () => {
  const group = { kind: "group", groupId: groupId("chest") } as const;
  const three = chest({
    width: 126,
    depth: 126,
    drawers: 3,
    rules: [only("gridfinity"), atLeast(4, "gridfinity-3x3x4", group)],
  });
  const ids = three.spaces.map((space) => space.id);
  const settings = { idSeed: "s" };

  test("fills in project order and gives the counts to the next space", () => {
    const listed = fillSpaceList(three, ids.toReversed(), CATALOG, settings);
    expect(listed).toEqual(fillScope(three, group, CATALOG, settings));
    expect(listed.effects).toHaveLength(1);
  });

  test("fills only the spaces in the list", () => {
    const listed = fillSpaceList(three, [ids[1]], CATALOG, settings);
    expect(listed.spaces.map((item) => item.spaceId)).toEqual([ids[1]]);
  });

  test("a group scope does not contain a space with no group", () => {
    const [{ groupId: _, ...first }, ...others] = three.spaces;
    const project = { ...three, spaces: [first, ...others] };
    const filled = fillScope(project, group, CATALOG, settings);
    expect(filled.spaces.map((item) => item.spaceId)).toEqual(ids.slice(1));
  });
});

describe("effects of a saved layout", () => {
  test("are the same as the effects of the refill that made it", () => {
    const project = chest({
      width: 210,
      depth: 126,
      placedParts: [
        userPart("a", "gridfinity-2x2x1", 0, 0),
        userPart("b", "gridfinity-2x2x1", 42, 42),
      ],
      rules: [only("schaller"), atLeast(90, "schaller-1x2")],
    });
    const result = fill(project);
    expect(result.effects.length).toBeGreaterThan(2);
    expect(layoutEffects(apply(project, result), [DRAWER], CATALOG)).toEqual(
      result.effects,
    );
  });
});
