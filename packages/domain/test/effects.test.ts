import { describe, expect, test } from "bun:test";
import {
  ConflictReasonSchema,
  ConstraintEffectSchema,
  SurfaceEffectSchema,
  type ConflictReason,
  type ConstraintTarget,
  type SurfaceChange,
} from "../src/Effects";
import {
  constraintId,
  keepTogetherGroupId,
  placementId,
  surfaceId,
} from "../src/Ids";
import { PartLinkSchema } from "../src/PartLinks";
import { rect } from "./fixtures";

const conflict = {
  status: "conflict",
  reason: "overlap",
  surfaceId: surfaceId("a"),
  placementIds: [placementId("1"), placementId("2")],
  outline: rect(0, 0, 5, 5),
} as const;

describe("constraint effects", () => {
  const targets: readonly (readonly [string, ConstraintTarget])[] = [
    ["a rule", { kind: "rule", constraintId: constraintId("c") }],
    ["a box", { kind: "placement", placementId: placementId("1") }],
    [
      "a box constraint",
      {
        kind: "placementConstraint",
        placementId: placementId("1"),
        constraint: "fixedPosition",
      },
    ],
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
      "count-not-met",
      "crosses-area-edge",
      "not-adjacent",
      "obstructed",
      "outside-surface",
      "overlap",
      "system-not-allowed",
      "too-high",
    ]);
  });

  const target = { kind: "rule", constraintId: constraintId("c") };

  test("only a problem needs a reason", () => {
    const parse = (value: object) =>
      ConstraintEffectSchema.safeParse({ target, placementIds: [], ...value })
        .success;
    expect(parse({ status: "satisfied" })).toBe(true);
    expect(parse({ status: "violated" })).toBe(false);
    expect(parse({ status: "violated", reason: "count-not-met" })).toBe(true);
    expect(parse({ status: "conflict", reason: "other" })).toBe(false);
  });
});

describe("surface effects", () => {
  const changes: readonly SurfaceChange[] = [
    "added",
    "removed",
    "resized",
    "changed",
  ];

  test.each(changes)("says that a surface was %s", (change) => {
    const effect = {
      surfaceId: surfaceId("a"),
      change,
      placementsAdded: 0,
      placementsRemoved: 0,
      placementsMoved: 0,
      gapAreaChanged: false,
    };
    expect<unknown>(SurfaceEffectSchema.parse(effect)).toEqual(effect);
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
