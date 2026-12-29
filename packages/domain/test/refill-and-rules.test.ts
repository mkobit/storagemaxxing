import { describe, expect, test } from "bun:test";
import {
  isSystemAllowed,
  listKeepAtLeastTotals,
  orderSystemsByPreference,
  resolveAllowedSystems,
  resolvePreferredSystems,
  type Rule,
  type RuleContent,
} from "../src/Rules";
import {
  groupId,
  keepTogetherGroupId,
  partId,
  projectId,
  spaceId,
  systemId,
  zoneId,
} from "../src/Ids";
import { createPartColor } from "../src/Colors";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  isKeptOnRefill,
  type PlacedPart,
  type PlacedPartOrigin,
} from "../src/PlacedPart";
import { findSpaceScopeContext, listScopeSpaces } from "../src/Project";
import {
  groupScope,
  projectScope,
  resolveNearestScoped,
  spaceScope,
  zoneScope,
} from "../src/Scope";
import { part, drawer, home, rule, ungroupedDrawer } from "./fixtures";

const withSettings = (change: Partial<PlacedPart["settings"]>): PlacedPart => ({
  ...part("x"),
  settings: { ...DEFAULT_PLACED_PART_SETTINGS, ...change },
});

const fromUser: PlacedPartOrigin = "user";

describe("refill", () => {
  const cases: readonly (readonly [string, PlacedPart, boolean])[] = [
    ["a part from fill", part("x"), false],
    ["a part from the user", { ...part("x"), origin: fromUser }, true],
    ["a preferred position", withSettings({ fixedPosition: "prefer" }), true],
    ["a pinned position", withSettings({ fixedPosition: "must" }), true],
    ["a fixed size", withSettings({ fixedSize: true }), true],
    ["a fixed space", withSettings({ fixedSpace: true }), true],
    [
      "a keep-together group",
      withSettings({
        keepTogether: {
          groupId: keepTogetherGroupId("kt"),
          mode: "adjacent",
        },
      }),
      true,
    ],
    ["a label", { ...part("x"), label: "Screws" }, true],
    [
      "a part color",
      { ...part("x"), partColor: createPartColor("#000") },
      true,
    ],
  ];

  test.each(cases)("%s is kept: %#", (_label, placedPart, kept) => {
    expect(isKeptOnRefill(placedPart)).toBe(kept);
  });
});

const [a, b, c] = ["a", "b", "c"].map((name) => systemId(name));
const context = {
  projectId: projectId("home"),
  groupId: groupId("chest"),
  spaceId: spaceId("a"),
};

const systems = (ids: readonly ReturnType<typeof systemId>[]) =>
  ({ kind: "allowedSystems", systemIds: ids }) satisfies RuleContent;

describe("allowed systems", () => {
  const softOnly: readonly Rule[] = [
    rule("soft", spaceScope(spaceId("a")), systems([c]), "soft"),
  ];
  const mixed: readonly Rule[] = [
    rule("hard", projectScope(projectId("home")), systems([a, b])),
    rule("soft", spaceScope(spaceId("a")), systems([c, b]), "soft"),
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
        rule("1", spaceScope(spaceId("a")), systems([a]), strength),
        rule("2", spaceScope(spaceId("a")), systems([b]), strength),
      ];
      const resolve =
        strength === "hard" ? resolveAllowedSystems : resolvePreferredSystems;
      expect(resolve(rules, context)).toEqual([b]);
      expect(resolveNearestScoped(rules, context)?.id).toBe(rules[1].id);
    },
  );
});

describe("keep at least", () => {
  const keep = (count: number): RuleContent => ({
    kind: "keepAtLeast",
    partId: partId("bin"),
    count,
    per: "total",
  });

  test("all of them apply, also two rules of one scope", () => {
    const chest = groupScope(groupId("chest"));
    const one = spaceScope(spaceId("a"));
    const totals = listKeepAtLeastTotals([
      rule("chest-old", chest, keep(2)),
      rule("drawer", one, keep(1)),
      rule("chest-soft", chest, keep(9), "soft"),
      rule("chest-new", chest, keep(4)),
      rule("systems", chest, systems([a])),
    ]);
    expect<unknown>(
      totals.map((c) => [c.id, c.scope.kind, c.content.count]).toSorted(),
    ).toEqual([
      ["chest-new", "group", 4],
      ["chest-old", "group", 2],
      ["chest-soft", "group", 9],
      ["drawer", "space", 1],
    ]);
  });

  const project = {
    ...home(),
    spaces: [drawer("a"), drawer("k", "kitchen"), drawer("b")],
  };

  test.each([
    ["project", projectScope(projectId("home")), ["a", "k", "b"]],
    ["group", groupScope(groupId("chest")), ["a", "b"]],
    ["space", spaceScope(spaceId("b")), ["b"]],
    ["zone", zoneScope(spaceId("a"), zoneId("a-all")), ["a"]],
    ["other project", projectScope(projectId("other")), []],
    ["missing zone", zoneScope(spaceId("a"), zoneId("nope")), []],
  ])("lists the spaces of a %s scope in order", (_label, scope, ids) => {
    expect<unknown>(listScopeSpaces(project, scope).map((s) => s.id)).toEqual(
      ids,
    );
  });
});

describe("a space with no group", () => {
  const project = {
    ...home(),
    spaces: [ungroupedDrawer("a"), drawer("b")],
    rules: [
      rule("group", groupScope(groupId("chest")), {
        kind: "allowedSystems",
        systemIds: [systemId("schaller")],
      }),
    ],
  };
  const allowed = (id: string) => {
    const context = findSpaceScopeContext(project, spaceId(id));
    return context && resolveAllowedSystems(project.rules, context);
  };

  test("is not in the scope of a group", () => {
    expect(
      listScopeSpaces(project, groupScope(groupId("chest"))).map((s) => s.id),
    ).toEqual([spaceId("b")]);
  });

  test("does not get a rule of a group", () => {
    expect(allowed("a")).toBeNull();
    expect(allowed("b")).toEqual([systemId("schaller")]);
  });
});
