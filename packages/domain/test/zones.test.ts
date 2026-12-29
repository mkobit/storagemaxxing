import { describe, expect, test } from "bun:test";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import type { Rect } from "@storagemaxxing/geometry/Outline";
import {
  groupId,
  partId,
  projectId,
  spaceId,
  systemId,
  zoneId,
} from "../src/Ids";
import {
  resolveAllowedSystems,
  resolveHardChoice,
  resolvePreferredSystems,
  RuleSchema,
  type Rule,
  type RuleContent,
} from "../src/Rules";
import {
  groupScope,
  projectScope,
  spaceScope,
  zoneScope,
  type ScopeContext,
} from "../src/Scope";
import { nearestZonesFirst, type Zone } from "../src/Zone";
import {
  hasHeightLimit,
  hasOnlyHeightLimit,
  listZoneConflicts,
} from "../src/ZoneRules";
import { drawer, rect, rule } from "./fixtures";

const S = spaceId("a");
const scopeOf = (id: string) => zoneScope(S, zoneId(id));

const zone = (id: string, outline: Rect): Zone => ({
  id: zoneId(id),
  name: id,
  outline,
});

const use = (...ids: readonly string[]): RuleContent => ({
  kind: "allowedSystems",
  systemIds: ids.map((id) => systemId(id)),
});
const height = (limit: number): RuleContent => ({
  kind: "maxHeight",
  maxHeight: micrometres(limit),
});
const leaveOpen: RuleContent = { kind: "leaveOpen" };

const outer = rect(0, 0, 60, 60);
const inner = rect(10, 10, 20, 20);

describe("nearest zone", () => {
  const ids = (zones: readonly Zone[]) =>
    nearestZonesFirst(zones).map((item) => String(item.id));

  test("an inner zone is nearer than its outer zone, in each order", () => {
    const [o, i] = [zone("outer", outer), zone("inner", inner)];
    expect(ids([o, i])).toEqual(["inner", "outer"]);
    expect(ids([i, o])).toEqual(["inner", "outer"]);
  });

  test("of two equal outlines, the later zone is nearer", () => {
    expect(ids([zone("1", outer), zone("2", outer)])).toEqual(["2", "1"]);
  });
});

describe("choices", () => {
  const context: ScopeContext = {
    projectId: projectId("home"),
    groupId: groupId("chest"),
    spaceId: S,
    zoneIds: [zoneId("inner"), zoneId("outer")],
  };
  /** From the nearest to the broadest. */
  const levels: readonly Rule[] = [
    rule("inner", scopeOf("inner"), use("1")),
    rule("outer", scopeOf("outer"), use("2")),
    rule("space", spaceScope(S), use("3")),
    rule("group", groupScope(groupId("chest")), use("4")),
    rule("project", projectScope(projectId("home")), use("5")),
  ];

  test.each([0, 1, 2, 3, 4])(
    "inner zone, zone, space, group, then project: %i",
    (index) => {
      const rules = levels.slice(index);
      const expected = [systemId(String(index + 1))];
      expect(resolveAllowedSystems(rules, context)).toEqual(expected);
      expect(resolveAllowedSystems(rules.toReversed(), context)).toEqual(
        expected,
      );
    },
  );

  test("leave open and a systems rule replace each other", () => {
    const open = rule("open", scopeOf("inner"), leaveOpen);
    const rules = [...levels.slice(1), open];
    expect(resolveAllowedSystems(rules, context)).toEqual([]);
    expect(resolveHardChoice(rules, context)?.id).toBe(open.id);
    const outside = { ...context, zoneIds: [zoneId("outer")] };
    expect(resolveAllowedSystems(rules, outside)).toEqual([systemId("2")]);
    const openOutside = [
      rule("open", spaceScope(S), leaveOpen),
      rule("inner", scopeOf("inner"), use("1")),
    ];
    expect(resolveAllowedSystems(openOutside, context)).toEqual([
      systemId("1"),
    ]);
  });

  test("a preference does not put parts in a place to leave open", () => {
    const rules = [
      rule("open", scopeOf("outer"), leaveOpen),
      rule("soft", scopeOf("inner"), use("1"), "soft"),
    ];
    expect(resolvePreferredSystems(rules, context)).toEqual([]);
  });
});

describe("rule kinds", () => {
  const parse = (content: object, strength: string) =>
    RuleSchema.safeParse({ id: "r", scope: spaceScope(S), strength, content })
      .success;

  test("a limit and leave open are never a preference", () => {
    expect(parse(height(0), "hard")).toBe(true);
    expect(parse(height(0), "soft")).toBe(false);
    expect(parse(leaveOpen, "hard")).toBe(true);
    expect(parse(leaveOpen, "soft")).toBe(false);
    expect(parse(use("1"), "soft")).toBe(true);
  });

  test("a maximum height is not negative", () => {
    expect(parse({ kind: "maxHeight", maxHeight: -1 }, "hard")).toBe(false);
  });

  test.each([
    ["project", projectScope(projectId("home")), true],
    ["group", groupScope(groupId("chest")), true],
    ["space", spaceScope(S), false],
    ["zone", scopeOf("z"), false],
  ])("a count in each space of a %s: %p", (_, scope, isValid) => {
    const parse = (per: string) =>
      RuleSchema.safeParse({
        id: "r",
        scope,
        strength: "hard",
        content: { kind: "keepAtLeast", partId: "bin", count: 6, per },
      }).success;
    expect([parse("space"), parse("total")]).toEqual([isValid, true]);
  });

  test("a zone with only a height limit has no other rule", () => {
    const low = rule("low", scopeOf("z"), height(5));
    const keep = rule("keep", scopeOf("z"), {
      kind: "keepAtLeast",
      partId: partId("bin"),
      count: 1,
      per: "total",
    });
    const both = (rules: readonly Rule[]) => [
      hasHeightLimit(rules, S, zoneId("z")),
      hasOnlyHeightLimit(rules, S, zoneId("z")),
    ];
    expect(both([])).toEqual([false, false]);
    expect(both([low])).toEqual([true, true]);
    expect(both([low, keep])).toEqual([true, false]);
    expect(both([rule("other", scopeOf("y"), height(5))])).toEqual([
      false,
      false,
    ]);
  });
});

describe("zone conflicts", () => {
  const conflicts = (
    second: Rect,
    contents: readonly [RuleContent | null, RuleContent | null],
  ) =>
    listZoneConflicts(
      ["1", "2"].flatMap((id, index) => {
        const content = contents[index];
        return content === null ? [] : [rule(id, scopeOf(id), content)];
      }),
      { ...drawer("a"), zones: [zone("1", outer), zone("2", second)] },
    );
  const pair = [[zoneId("1"), zoneId("2")]];
  const partly = rect(50, 0, 50, 50);

  test("names two zones with a choice that partly overlap", () => {
    expect<unknown>(conflicts(partly, [use("1"), use("1")])).toEqual(pair);
    expect<unknown>(conflicts(partly, [leaveOpen, use("1")])).toEqual(pair);
  });

  test.each([
    ["inside", inner],
    ["equal", outer],
    ["beside, on the same edge", rect(60, 0, 40, 60)],
  ])("a zone that is %s has no conflict", (_, second) => {
    expect(conflicts(second, [use("1"), leaveOpen])).toEqual([]);
  });

  test("a zone without a choice can overlap each other zone", () => {
    expect(conflicts(partly, [use("1"), height(0)])).toEqual([]);
    expect(conflicts(partly, [use("1"), null])).toEqual([]);
    expect(conflicts(partly, [height(5), height(0)])).toEqual([]);
  });
});
