import { describe, expect, test } from "bun:test";
import {
  isSystemAllowed,
  listKeepAtLeastTotals,
  orderSystemsByPreference,
  resolveAllowedSystems,
  resolvePreferredSystems,
  type Constraint,
  type ConstraintRule,
} from "../src/Constraints";
import {
  areaId,
  groupId,
  keepTogetherGroupId,
  partId,
  projectId,
  surfaceId,
  systemId,
} from "../src/Ids";
import { createPartColor } from "../src/Colors";
import {
  DEFAULT_PLACEMENT_CONSTRAINTS,
  isKeptOnRefill,
  type Placement,
  type PlacementOrigin,
} from "../src/Placement";
import { findSurfaceScopeContext, listScopeSurfaces } from "../src/Project";
import {
  areaScope,
  groupScope,
  projectScope,
  resolveNearestScoped,
  surfaceScope,
} from "../src/Scope";
import { box, drawer, home, rule, ungroupedDrawer } from "./fixtures";

const constrained = (change: Partial<Placement["constraints"]>): Placement => ({
  ...box("x"),
  constraints: { ...DEFAULT_PLACEMENT_CONSTRAINTS, ...change },
});

const fromUser: PlacementOrigin = "user";

describe("refill", () => {
  const cases: readonly (readonly [string, Placement, boolean])[] = [
    ["a box from fill", box("x"), false],
    ["a box from the user", { ...box("x"), origin: fromUser }, true],
    ["a fixed position", constrained({ fixedPosition: true }), true],
    ["a fixed size", constrained({ fixedSize: true }), true],
    ["a fixed surface", constrained({ fixedSurface: true }), true],
    [
      "a keep-together group",
      constrained({
        keepTogether: {
          groupId: keepTogetherGroupId("kt"),
          mode: "adjacent",
        },
      }),
      true,
    ],
    ["a label", { ...box("x"), label: "Screws" }, true],
    ["a part color", { ...box("x"), partColor: createPartColor("#000") }, true],
  ];

  test.each(cases)("%s is kept: %#", (_label, placement, kept) => {
    expect(isKeptOnRefill(placement)).toBe(kept);
  });
});

const [a, b, c] = ["a", "b", "c"].map((name) => systemId(name));
const context = {
  projectId: projectId("home"),
  groupId: groupId("chest"),
  surfaceId: surfaceId("a"),
};

const systems = (ids: readonly ReturnType<typeof systemId>[]) =>
  ({ kind: "allowedSystems", systemIds: ids }) satisfies ConstraintRule;

describe("allowed systems", () => {
  const softOnly: readonly Constraint[] = [
    rule("soft", surfaceScope(surfaceId("a")), systems([c]), "soft"),
  ];
  const mixed: readonly Constraint[] = [
    rule("hard", projectScope(projectId("home")), systems([a, b])),
    rule("soft", surfaceScope(surfaceId("a")), systems([c, b]), "soft"),
  ];

  test("a soft rule never excludes a system", () => {
    expect(resolveAllowedSystems(softOnly, context)).toBeNull();
    expect(isSystemAllowed(softOnly, context, a)).toBe(true);
    expect(resolvePreferredSystems(softOnly, context)).toEqual([c]);
    expect(orderSystemsByPreference(softOnly, context, [a, b, c])).toEqual([
      c,
      a,
      b,
    ]);
  });

  test("a soft rule never overrides a hard rule", () => {
    expect(resolveAllowedSystems(mixed, context)).toEqual([a, b]);
    expect(isSystemAllowed(mixed, context, c)).toBe(false);
    expect(resolvePreferredSystems(mixed, context)).toEqual([b]);
    expect(orderSystemsByPreference(mixed, context, [a, b, c])).toEqual([b, a]);
  });

  test("without rules, the order of the caller stays", () => {
    expect(resolvePreferredSystems([], context)).toEqual([]);
    expect(orderSystemsByPreference([], context, [b, a])).toEqual([b, a]);
  });

  test.each(["hard", "soft"] as const)(
    "the later %s rule wins at the same scope",
    (strength) => {
      const rules = [
        rule("1", surfaceScope(surfaceId("a")), systems([a]), strength),
        rule("2", surfaceScope(surfaceId("a")), systems([b]), strength),
      ];
      const resolve =
        strength === "hard" ? resolveAllowedSystems : resolvePreferredSystems;
      expect(resolve(rules, context)).toEqual([b]);
      expect(resolveNearestScoped(rules, context)?.id).toBe(rules[1].id);
    },
  );
});

describe("keep at least", () => {
  const keep = (count: number): ConstraintRule => ({
    kind: "keepAtLeast",
    partId: partId("bin"),
    count,
  });

  test("each scope and strength has its own total; the later rule wins", () => {
    const chest = groupScope(groupId("chest"));
    const one = surfaceScope(surfaceId("a"));
    const totals = listKeepAtLeastTotals([
      rule("chest-old", chest, keep(2)),
      rule("drawer", one, keep(1)),
      rule("chest-soft", chest, keep(9), "soft"),
      rule("chest-new", chest, keep(4)),
      rule("systems", chest, systems([a])),
    ]);
    expect<unknown>(
      totals.map((c) => [c.id, c.scope.kind, c.rule.count]).toSorted(),
    ).toEqual([
      ["chest-new", "group", 4],
      ["chest-soft", "group", 9],
      ["drawer", "surface", 1],
    ]);
  });

  const project = {
    ...home(),
    surfaces: [drawer("a"), drawer("k", "kitchen"), drawer("b")],
  };

  test.each([
    ["project", projectScope(projectId("home")), ["a", "k", "b"]],
    ["group", groupScope(groupId("chest")), ["a", "b"]],
    ["surface", surfaceScope(surfaceId("b")), ["b"]],
    ["area", areaScope(surfaceId("a"), areaId("a-all")), ["a"]],
    ["other project", projectScope(projectId("other")), []],
    ["missing area", areaScope(surfaceId("a"), areaId("nope")), []],
  ])("lists the surfaces of a %s scope in order", (_label, scope, ids) => {
    expect<unknown>(listScopeSurfaces(project, scope).map((s) => s.id)).toEqual(
      ids,
    );
  });
});

describe("a surface with no group", () => {
  const project = {
    ...home(),
    surfaces: [ungroupedDrawer("a"), drawer("b")],
    constraints: [
      rule("group", groupScope(groupId("chest")), {
        kind: "allowedSystems",
        systemIds: [systemId("schaller")],
      }),
    ],
  };
  const allowed = (id: string) => {
    const context = findSurfaceScopeContext(project, surfaceId(id));
    return context && resolveAllowedSystems(project.constraints, context);
  };

  test("is not in the scope of a group", () => {
    expect(
      listScopeSurfaces(project, groupScope(groupId("chest"))).map((s) => s.id),
    ).toEqual([surfaceId("b")]);
  });

  test("does not get a rule of a group", () => {
    expect(allowed("a")).toBeNull();
    expect(allowed("b")).toEqual([systemId("schaller")]);
  });
});
