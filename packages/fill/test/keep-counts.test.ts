import { describe, expect, test } from "bun:test";
import {
  groupId,
  partId,
  placedPartId,
  projectId,
  ruleId,
  zoneId,
} from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { Project } from "@storagemaxxing/domain/Project";
import {
  groupScope,
  zoneScope,
  type Scope,
} from "@storagemaxxing/domain/Scope";
import { fillScope, layoutEffects } from "../src/Fill";
import type { FillCatalog } from "../src/FillInput";
import { quantityResults } from "../src/KeepCounts";
import { resolveParts } from "../src/KeptParts";
import {
  CATALOG,
  chest,
  DRAWER,
  only,
  rectMm,
  rule,
  userPart,
} from "./fixtures";

const BIN = "gridfinity-1x1x1";
/** Only these parts, so that the mix of the other sizes is known. */
const catalogOf = (...ids: readonly string[]): FillCatalog => ({
  ...CATALOG,
  parts: CATALOG.parts.filter((part) => ids.includes(part.id)),
});

const CHEST = groupScope(groupId("chest"));
type KeepOptions = {
  readonly per?: "total" | "space";
  readonly part?: string;
};
const keep = (
  id: string,
  count: number,
  scope: Scope = CHEST,
  { per = "total", part = BIN }: KeepOptions = {},
) => rule(id, { kind: "keepAtLeast", partId: partId(part), count, per }, scope);

/** The project after a refill of all its drawers. */
const refill = (project: Project, catalog: FillCatalog = CATALOG): Project => {
  const { spaces } = fillScope(
    project,
    { kind: "project", projectId: projectId("home") },
    catalog,
    { idSeed: "s" },
  );
  return {
    ...project,
    spaces: project.spaces.map((space, index) => ({
      ...space,
      layout: {
        ...space.layout,
        placedParts: spaces[index].placedParts,
        grids: spaces[index].grids,
      },
    })),
  };
};

const allIds = (project: Project) => project.spaces.map((space) => space.id);

/** `[rule, is it met, number of parts in each drawer]`. */
const summary = (project: Project, spaceIds = allIds(project)) =>
  quantityResults(project, spaceIds, CATALOG).map((result) => [
    String(result.ruleId),
    result.isMet,
    result.spaces.map((space) => space.placedPartIds.length),
  ]);

const violations = (project: Project) =>
  layoutEffects(project, allIds(project), CATALOG).map((effect) => [
    effect.target.kind === "rule" ? String(effect.target.ruleId) : null,
    effect.spaceId,
    effect.placedPartIds.length,
  ]);

describe("three drawers", () => {
  /** Each drawer has 2 cells, and the 2 x 1 bin fills them if nothing asks. */
  const drawers = { width: 84, depth: 42, drawers: 3 };

  test("six in total: each drawer shows its part of the count", () => {
    const project = refill(
      chest({ ...drawers, rules: [only("gridfinity"), keep("six", 6)] }),
    );
    expect(summary(project)).toEqual([["six", true, [2, 2, 2]]]);
    expect(violations(project)).toEqual([]);
    const [result] = quantityResults(project, [DRAWER], CATALOG);
    expect(result.spaces).toEqual(
      project.spaces.map((space) => ({
        spaceId: space.id,
        placedPartIds: space.layout.placedParts.map((part) => part.id),
      })),
    );
  });

  test("a total that the first drawers meet leaves a drawer with none", () => {
    const project = refill(
      chest({ ...drawers, rules: [only("gridfinity"), keep("four", 4)] }),
      catalogOf(BIN, "gridfinity-2x1x1"),
    );
    expect(summary(project)).toEqual([["four", true, [2, 2, 0]]]);
  });

  test("a count in each drawer asks each drawer", () => {
    const rules = [only("gridfinity"), keep("two", 2, CHEST, { per: "space" })];
    const project = refill(
      chest({ ...drawers, rules }),
      catalogOf(BIN, "gridfinity-2x1x1"),
    );
    expect(summary(project)).toEqual([["two", true, [2, 2, 2]]]);
    expect(violations(project)).toEqual([]);
  });

  test("six in each drawer names each drawer that has too few", () => {
    const project = chest({
      width: 126,
      depth: 84,
      drawers: 3,
      rules: [only("gridfinity"), keep("six", 6, CHEST, { per: "space" })],
    });
    const full = refill(project);
    expect(summary(full)).toEqual([["six", true, [6, 6, 6]]]);

    const [first, second, third] = full.spaces;
    const taken = {
      ...full,
      spaces: [
        first,
        { ...second, layout: { ...second.layout, placedParts: [] } },
        {
          ...third,
          layout: {
            ...third.layout,
            placedParts: third.layout.placedParts.slice(1),
          },
        },
      ],
    };
    expect(summary(taken)).toEqual([["six", false, [6, 0, 5]]]);
    expect(violations(taken)).toEqual([
      ["six", second.id, 0],
      ["six", third.id, 5],
    ]);
    // The view of one drawer reports only that drawer.
    expect(layoutEffects(taken, [first.id], CATALOG)).toEqual([]);
  });

  test("all rules apply, and one part counts for each of them", () => {
    const project = refill(
      chest({
        ...drawers,
        rules: [
          only("gridfinity"),
          keep("old", 5),
          keep("new", 3),
          keep("each", 1, CHEST, { per: "space" }),
        ],
      }),
      catalogOf(BIN),
    );
    expect(summary(project)).toEqual([
      ["old", true, [2, 2, 2]],
      ["new", true, [2, 2, 2]],
      ["each", true, [2, 2, 2]],
    ]);
  });
});

describe("zones", () => {
  const inZone = (index: number) => zoneScope(DRAWER, zoneId(`zone-${index}`));
  const two = "gridfinity-2x2x4";

  /** Two zones of 2 x 2 cells with a shared edge at 84 mm. */
  const halves = (
    scope: Scope,
    placedParts: readonly PlacedPart[] = [],
  ): Project =>
    chest({
      width: 168,
      depth: 84,
      zones: [rectMm(0, 0, 84, 84), rectMm(84, 0, 84, 84)],
      placedParts,
      rules: [only("gridfinity"), keep("one", 1, scope, { part: two })],
    });

  test.each([
    ["left", 0, 0],
    ["right", 1, 84],
  ])("a bin on the shared edge counts for the %s zone", (_, index, x) => {
    const project = refill(halves(inZone(index)));
    expect(summary(project)).toEqual([["one", true, [1]]]);
    expect(violations(project)).toEqual([]);
    const [{ spaces }] = quantityResults(project, [DRAWER], CATALOG);
    const { placedParts, grids } = project.spaces[0].layout;
    const counted = resolveParts(placedParts, CATALOG, grids).parts.filter(
      ({ placedPart }) => spaces[0].placedPartIds.includes(placedPart.id),
    );
    expect(counted.map((part) => part.occupied.x0 / 1_000)).toEqual([x]);
  });

  test("a bin across the edge counts for the drawer and for no zone", () => {
    const across = [userPart("across", two, 42, 0)];
    const counted = [inZone(0), inZone(1), CHEST].map((scope) =>
      quantityResults(halves(scope, across), [DRAWER], CATALOG).flatMap(
        (result) => result.spaces.flatMap((space) => space.placedPartIds),
      ),
    );
    expect(counted).toEqual([[], [], [placedPartId("across")]]);
  });

  test("a turned bin counts by its turned footprint", () => {
    const long = userPart("long", "gridfinity-3x1x4", 0, 0);
    const project = (rotation: 0 | 90) =>
      chest({
        width: 126,
        depth: 126,
        zones: [rectMm(0, 0, 42, 126)],
        placedParts: [{ ...long, rotation }],
        rules: [keep("one", 1, inZone(0), { part: "gridfinity-3x1x4" })],
      });
    expect(summary(project(0))).toEqual([["one", false, [0]]]);
    expect(summary(project(90))).toEqual([["one", true, [1]]]);
  });

  test("a bin in the inner zone also counts for the outer zone", () => {
    const project = chest({
      width: 168,
      depth: 84,
      zones: [rectMm(0, 0, 126, 84), rectMm(0, 0, 42, 84)],
      placedParts: [
        userPart("inner", BIN, 0, 0),
        userPart("outer", BIN, 84, 0),
        userPart("rest", BIN, 126, 0),
      ],
      rules: [
        keep("in-outer", 2, inZone(0)),
        keep("in-inner", 2, inZone(1)),
        keep("in-drawer", 3),
      ],
    });
    expect(summary(project)).toEqual([
      ["in-outer", true, [2]],
      ["in-inner", false, [1]],
      ["in-drawer", true, [3]],
    ]);
    expect(violations(project)).toEqual([["in-inner", DRAWER, 1]]);
  });
});

test("only the rules on the given drawers have a result", () => {
  const project = chest({
    width: 42,
    depth: 42,
    drawers: 2,
    rules: [
      keep("first", 1, { kind: "space", spaceId: DRAWER }),
      keep("all", 1),
    ],
  });
  const ids = (index: number) =>
    quantityResults(project, [project.spaces[index].id], CATALOG).map(
      (result) => result.ruleId,
    );
  expect([ids(0), ids(1)]).toEqual([
    [ruleId("first"), ruleId("all")],
    [ruleId("all")],
  ]);
});
