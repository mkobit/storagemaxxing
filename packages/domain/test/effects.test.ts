import { describe, expect, test } from "bun:test";
import {
  ConflictReasonSchema,
  ConstraintEffectSchema,
  SpaceEffectSchema,
  type ConflictReason,
  type ConstraintTarget,
  type SpaceChange,
} from "../src/Effects";
import {
  keepTogetherGroupId,
  partId,
  placedPartId,
  ruleId,
  spaceId,
} from "../src/Ids";
import { PartLinkSchema } from "../src/PartLinks";
import { rect } from "./fixtures";

const conflict = {
  status: "conflict",
  reason: "overlap",
  spaceId: spaceId("a"),
  placedPartIds: [placedPartId("1"), placedPartId("2")],
  outline: rect(0, 0, 5, 5),
} as const;

describe("constraint effects", () => {
  const targets: readonly (readonly [string, ConstraintTarget])[] = [
    ["a rule", { kind: "rule", ruleId: ruleId("c") }],
    ["a part", { kind: "placedPart", placedPartId: placedPartId("1") }],
    [
      "a part setting",
      {
        kind: "setting",
        placedPartId: placedPartId("1"),
        setting: "fixedPosition",
      },
    ],
    ["an inventory count", { kind: "inventory", partId: partId("bin") }],
    [
      "a keep-together group",
      { kind: "keepTogether", groupId: keepTogetherGroupId("kt") },
    ],
  ];

  test.each(targets)("can name %s and its conflict", (_label, target) => {
    expect(ConstraintEffectSchema.parse({ target, ...conflict })).toEqual({
      target,
      ...conflict,
    });
  });

  test("covers the required reasons", () => {
    expect<readonly ConflictReason[]>(
      [...ConflictReasonSchema.options].toSorted(),
    ).toEqual([
      "above-inventory-count",
      "count-not-met",
      "crosses-zone-edge",
      "left-open",
      "mount-not-permitted",
      "not-adjacent",
      "obstructed",
      "outside-grid",
      "outside-space",
      "overlap",
      "system-not-allowed",
      "too-high",
    ]);
  });

  const target = { kind: "rule", ruleId: ruleId("c") };

  test("only a problem needs a reason", () => {
    const parse = (value: object) =>
      ConstraintEffectSchema.safeParse({ target, placedPartIds: [], ...value })
        .success;
    expect(parse({ status: "satisfied" })).toBe(true);
    expect(parse({ status: "violated" })).toBe(false);
    expect(parse({ status: "violated", reason: "count-not-met" })).toBe(true);
    expect(parse({ status: "conflict", reason: "other" })).toBe(false);
  });
});

describe("space effects", () => {
  const changes: readonly SpaceChange[] = [
    "added",
    "removed",
    "resized",
    "changed",
  ];

  test.each(changes)("says that a space was %s", (change) => {
    const effect = {
      spaceId: spaceId("a"),
      change,
      placedPartsAdded: 0,
      placedPartsRemoved: 0,
      placedPartsMoved: 0,
      gapAreaChanged: false,
    };
    expect<unknown>(SpaceEffectSchema.parse(effect)).toEqual(effect);
  });
});

describe("part links", () => {
  test.each([
    ["https://example.com/bin?a=1", true],
    ["http://example.com", true],
    ["javascript:alert(1)", false],
    ["data:text/html,x", false],
    ["ftp://example.com/x", false],
    ["//example.com/x", false],
    ["/relative", false],
    ["https:relative", false],
    ["https://", false],
    ["", false],
  ])("%s is accepted: %p", (url, accepted) => {
    expect(PartLinkSchema.safeParse(url).success).toBe(accepted);
  });
});
