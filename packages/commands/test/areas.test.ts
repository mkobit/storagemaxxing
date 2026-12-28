import { describe, expect, test } from "bun:test";
import { areaId } from "@storagemaxxing/domain/Ids";
import type { Area } from "@storagemaxxing/domain/Planning";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import { areaScope } from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { rectsOverlap } from "@storagemaxxing/geometry/Partition";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import type { Plan } from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  box,
  boxesOf,
  boxOf,
  chest,
  context,
  drawer,
  filled,
  rectMm,
  rule,
  run,
  surfaceOf,
  systems,
  VIEW,
} from "./fixtures";

const ALL = areaId("all");

const start = filled(chest([drawer("a"), drawer("b")]));

const divide = (
  change: Partial<Extract<PlanCommand, { readonly kind: "divideArea" }>> = {},
): PlanCommand => ({
  kind: "divideArea",
  surfaceId: A,
  areaId: ALL,
  across: "width",
  at: mmToUm(42),
  name: "Right",
  ...change,
});

const areasOf = (plan: Plan): readonly Area[] => surfaceOf(plan, "a").areas;

const outlines = (plan: Plan) => areasOf(plan).map((area) => area.outline);

const divided = run(start, divide());
const right = areasOf(divided.plan)[1].id;

/**
 * Left column over the full depth, and two areas on the right:
 * left 0..42, front right 42..126 x 0..42, back right 42..126 x 42..84.
 */
const three = run(
  divided.plan,
  divide({ areaId: right, across: "depth", at: mmToUm(42), name: "Back" }),
).plan;
const back = areasOf(three)[2].id;

const refused = (plan: Plan, command: PlanCommand, expected: object) => {
  const result: unknown = applyCommand(plan, command, context(50));
  expect(result).toEqual({ ok: false, ...expected });
};

describe("divide an area", () => {
  test("the first part keeps the ID, and the second part is new", () => {
    expect(areasOf(divided.plan)).toEqual([
      { id: ALL, name: "All", outline: rectMm(0, 0, 42, 84) },
      { id: right, name: "Right", outline: rectMm(42, 0, 84, 84) },
    ]);
    expect(right).not.toBe(ALL);
  });

  test("refills only this surface, with no box across the edge", () => {
    expect(divided.effects.surfaceEffects.map((e) => e.surfaceId)).toEqual([A]);
    expect(boxesOf(divided.plan, "b")).toEqual(boxesOf(start, "b"));
    expect(boxesOf(divided.plan, "a").length).toBeGreaterThan(0);
    expect(divided.effects.constraintEffects).not.toContainEqual(
      expect.objectContaining({ reason: "crosses-area-edge" }),
    );
  });

  test("a rule of the area stays with the first part", () => {
    const ruled = filled(
      chest(
        [drawer("a")],
        [rule("part", systems("gridfinity"), areaScope(A, ALL))],
      ),
    );
    const { plan } = run(ruled, divide());
    expect(plan.project.constraints).toEqual(ruled.project.constraints);
  });

  test("a box of the user stays, and is reported when it crosses the edge", () => {
    const plan = filled(
      chest([drawer("a", [box("mine", "gridfinity-2x1x1", 0, 0)])]),
    );
    const { plan: after, effects } = run(plan, divide());
    expect(boxOf(after, "mine")).toEqual(boxOf(plan, "mine"));
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({
        reason: "crosses-area-edge",
        placementIds: ["mine"],
      }),
    );
  });

  test("undo restores the exact project", () => {
    const result = undo(divided.plan, VIEW);
    expect(result.ok && result.plan.project).toEqual(start.project);
  });

  test.each([0, 126, 500, -5])("refuses an edge at %i mm", (at) => {
    refused(start, divide({ at: mmToUm(at) }), {
      reason: "area-would-disappear",
      surfaceId: A,
      areaIds: [ALL],
    });
  });

  test("refuses an unknown area", () => {
    refused(start, divide({ areaId: areaId("gone") }), {
      reason: "unknown-target",
      entity: "area",
      id: "gone",
    });
  });
});

describe("move the edge of an area", () => {
  const move = (
    id: typeof ALL,
    side: "left" | "right" | "front" | "back",
    to: number,
  ): PlanCommand => ({
    kind: "moveAreaEdge",
    surfaceId: A,
    areaId: id,
    side,
    to: mmToUm(to),
  });

  test("moves each area that has this edge", () => {
    const expected = [
      rectMm(0, 0, 84, 84),
      rectMm(84, 0, 42, 42),
      rectMm(84, 42, 42, 42),
    ];
    expect(outlines(run(three, move(ALL, "right", 84)).plan)).toEqual(expected);
    expect(outlines(run(three, move(back, "left", 84)).plan)).toEqual(expected);
  });

  test("does not move an edge that is only on the same line", () => {
    // Four quarters: the left pair and the right pair have separate edges.
    const four = run(three, divide({ across: "depth", name: "Back left" }));
    const { plan } = run(four.plan, move(back, "front", 21));
    expect(outlines(plan)).toEqual([
      rectMm(0, 0, 42, 42),
      rectMm(42, 0, 84, 21),
      rectMm(42, 21, 84, 63),
      rectMm(0, 42, 42, 42),
    ]);
  });

  test("refuses the border of the surface, and an edge past an area", () => {
    refused(three, move(ALL, "left", 10), {
      reason: "edge-at-border",
      areaId: ALL,
    });
    refused(three, move(ALL, "right", 126), {
      reason: "area-would-disappear",
      surfaceId: A,
      areaIds: [right, back],
    });
    refused(three, move(ALL, "right", 0), {
      reason: "area-would-disappear",
      surfaceId: A,
      areaIds: [ALL],
    });
  });
});

describe("join two areas", () => {
  const join = (keep: typeof ALL, remove: typeof ALL): PlanCommand => ({
    kind: "joinAreas",
    surfaceId: A,
    keepAreaId: keep,
    removeAreaId: remove,
  });

  test("the rules of the removed area go away", () => {
    const ruled = run(divided.plan, {
      kind: "addRule",
      scope: areaScope(A, right),
      strength: "hard",
      rule: systems("schaller"),
    }).plan;
    const { plan } = run(ruled, join(ALL, right));
    expect(areasOf(plan)).toEqual(areasOf(start));
    expect(plan.project.constraints).toEqual(start.project.constraints);
    expect(boxesOf(plan, "a").length).toBe(boxesOf(start, "a").length);
  });

  test("refuses two areas that do not make a rectangle, or one area", () => {
    refused(three, join(ALL, back), {
      reason: "areas-not-a-rectangle",
      areaIds: [ALL, back],
    });
    refused(three, join(ALL, ALL), {
      reason: "areas-not-a-rectangle",
      areaIds: [ALL, ALL],
    });
  });
});

test("rename an area without a refill", () => {
  const { plan, effects } = run(divided.plan, {
    kind: "renameArea",
    surfaceId: A,
    areaId: right,
    name: "Small parts",
  });
  expect(areasOf(plan)[1].name).toBe("Small parts");
  expect(boxesOf(plan, "a")).toEqual(boxesOf(divided.plan, "a"));
  expect(effects.constraintEffects).toEqual([]);
});

test("the areas stay a partition after many changes", () => {
  /** A repeatable value from 0 up to 1. */
  const random = (seed: number): number => {
    const value = Math.sin(seed * 9301) * 233280;
    return value - Math.floor(value);
  };
  const last = Array.from({ length: 300 }).reduce<{
    readonly plan: Plan;
    readonly kinds: readonly string[];
  }>(
    (state, _, step) => {
      const areas = areasOf(state.plan);
      const pick = (at: number) =>
        areas[Math.floor(random(step * 10 + at) * areas.length)].id;
      const length = mmToUm(Math.floor(random(step * 10 + 3) * 126));
      const across = random(step * 10 + 4) < 0.5 ? "width" : "depth";
      const side = (["left", "right", "front", "back"] as const)[
        Math.floor(random(step * 10 + 5) * 4)
      ];
      const command: PlanCommand = (
        [
          divide({ areaId: pick(1), across, at: length }),
          {
            kind: "moveAreaEdge",
            surfaceId: A,
            areaId: pick(1),
            side,
            to: length,
          },
          {
            kind: "joinAreas",
            surfaceId: A,
            keepAreaId: pick(1),
            removeAreaId: pick(2),
          },
        ] satisfies readonly PlanCommand[]
      )[step % 3];
      const result = applyCommand(state.plan, command, context(1000 + step));
      if (!result.ok) {
        expect(result.reason).not.toBe("inconsistent-project");
        return state;
      }
      const { plan } = result;
      expect(validateProject(plan.project)).toEqual([]);
      const rects = outlines(plan);
      expect(
        rects.some((a, i) =>
          rects.slice(i + 1).some((b) => rectsOverlap(a, b)),
        ),
      ).toBe(false);
      return { plan, kinds: [...state.kinds, command.kind] };
    },
    { plan: start, kinds: [] },
  );
  expect([...new Set(last.kinds)].toSorted()).toEqual([
    "divideArea",
    "joinAreas",
    "moveAreaEdge",
  ]);
});
