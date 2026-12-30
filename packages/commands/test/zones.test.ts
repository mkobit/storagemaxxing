import { describe, expect, test } from "bun:test";
import { spaceId, zoneId } from "@storagemaxxing/domain/Ids";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import type { RuleContent } from "@storagemaxxing/domain/Rules";
import { zoneScope } from "@storagemaxxing/domain/Scope";
import type { Zone } from "@storagemaxxing/domain/Zone";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import {
  rectArea,
  rectBottom,
  rectRight,
  type Rect,
} from "@storagemaxxing/geometry/Outline";
import { rectsOverlap } from "@storagemaxxing/geometry/Partition";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import type { Plan } from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  at,
  placed,
  partsOf,
  partOf,
  chest,
  context,
  drawer,
  filled,
  rectMm,
  rule,
  run,
  spaceOf,
  systems,
  VIEW,
  placesIn,
  placeOf,
} from "./fixtures";

const ALL = zoneId("all");

const zone = (id: string, outline: Rect): Zone => ({
  id: zoneId(id),
  name: id,
  outline,
});

/** One zone covers the drawer "a". */
const start = filled(
  chest([
    drawer("a", [], { zones: [zone("all", rectMm(0, 0, 126, 84))] }),
    drawer("b"),
  ]),
);

const split = (
  change: Partial<Extract<PlanCommand, { readonly kind: "splitZone" }>> = {},
): PlanCommand => ({
  kind: "splitZone",
  spaceId: A,
  zoneId: ALL,
  across: "width",
  at: mmToUm(42),
  name: "Right",
  ...change,
});

const limit = (height: number): RuleContent => ({
  kind: "maxHeight",
  maxHeight: mmToUm(height),
});
const blocked = { strength: "hard", content: limit(0) } as const;

const zonesOf = (plan: Plan): readonly Zone[] => spaceOf(plan, "a").zones;

const outlines = (plan: Plan) => zonesOf(plan).map((item) => item.outline);

const halves = run(start, split());
const right = zonesOf(halves.plan)[1].id;

/**
 * Left column over the full depth, and two zones on the right:
 * left 0..42, front right 42..126 x 0..42, back right 42..126 x 42..84.
 */
const three = run(
  halves.plan,
  split({ zoneId: right, across: "depth", at: mmToUm(42), name: "Back" }),
).plan;
const back = zonesOf(three)[2].id;

const refused = (plan: Plan, command: PlanCommand, expected: object) => {
  const result: unknown = applyCommand(plan, command, context(50));
  expect(result).toEqual({ ok: false, ...expected });
};

describe("split a zone", () => {
  test("the first part keeps the ID, and the second part is new", () => {
    expect(zonesOf(halves.plan)).toEqual([
      { id: ALL, name: "all", outline: rectMm(0, 0, 42, 84) },
      { id: right, name: "Right", outline: rectMm(42, 0, 84, 84) },
    ]);
    expect(right).not.toBe(ALL);
  });

  test("refills only this space, with no part across the edge", () => {
    expect(halves.effects.spaceEffects.map((e) => e.spaceId)).toEqual([A]);
    expect(partsOf(halves.plan, "b")).toEqual(partsOf(start, "b"));
    expect(partsOf(halves.plan, "a").length).toBeGreaterThan(0);
    expect(halves.effects.constraintEffects).not.toContainEqual(
      expect.objectContaining({ reason: "crosses-zone-edge" }),
    );
  });

  test("a rule of the zone stays with the first part", () => {
    const ruled = filled(
      chest(
        [drawer("a", [], { zones: [zone("all", rectMm(0, 0, 126, 84))] })],
        [rule("part", systems("gridfinity"), zoneScope(A, ALL))],
      ),
    );
    const { plan } = run(ruled, split());
    expect(plan.project.rules).toEqual(ruled.project.rules);
  });

  test("a part of the user stays, and is reported when it crosses the edge", () => {
    const plan = filled(
      chest([
        drawer("a", [placed("mine", "gridfinity-2x1x1", 0, 0)], {
          zones: [zone("all", rectMm(0, 0, 126, 84))],
        }),
      ]),
    );
    const { plan: after, effects } = run(plan, split());
    expect(partOf(after, "mine")).toEqual(partOf(plan, "mine"));
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({
        reason: "crosses-zone-edge",
        placedPartIds: ["mine"],
      }),
    );
  });

  test("undo restores the exact project", () => {
    const result = undo(halves.plan, VIEW);
    expect(result.ok && result.plan.project).toEqual(start.project);
  });

  test.each([0, 126, 500, -5])("refuses an edge at %i mm", (edge) => {
    refused(start, split({ at: mmToUm(edge) }), {
      reason: "split-outside",
      spaceId: A,
      zoneId: ALL,
    });
  });

  test("refuses an unknown zone", () => {
    refused(start, split({ zoneId: zoneId("gone") }), {
      reason: "unknown-target",
      entity: "zone",
      id: "gone",
    });
  });
});

describe("move the edge of a zone", () => {
  const move = (
    id: typeof ALL,
    side: "left" | "right" | "front" | "back",
    to: number,
  ): PlanCommand => ({
    kind: "moveZoneEdge",
    spaceId: A,
    zoneId: id,
    side,
    to: mmToUm(to),
  });

  test("moves each zone that has this edge", () => {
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
    const four = run(three, split({ across: "depth", name: "Back left" }));
    const { plan } = run(four.plan, move(back, "front", 21));
    expect(outlines(plan)).toEqual([
      rectMm(0, 0, 42, 42),
      rectMm(42, 0, 84, 21),
      rectMm(42, 21, 84, 63),
      rectMm(0, 42, 42, 42),
    ]);
  });

  test("moves an edge from the edge of the space", () => {
    const { plan } = run(three, move(ALL, "left", 10));
    expect(outlines(plan)[0]).toEqual(rectMm(10, 0, 32, 84));
    expect(outlines(plan).slice(1)).toEqual(outlines(three).slice(1));
  });

  test("a rail on the same line moves only by itself", () => {
    const railed = run(halves.plan, {
      kind: "addZone",
      spaceId: A,
      name: "Rail",
      position: at(42, 0),
      width: mmToUm(5),
      depth: mmToUm(84),
      rules: [blocked],
    }).plan;
    const rail = zonesOf(railed)[2].id;
    expect(outlines(run(railed, move(ALL, "right", 84)).plan)).toEqual([
      rectMm(0, 0, 84, 84),
      rectMm(84, 0, 42, 84),
      rectMm(42, 0, 5, 84),
    ]);
    expect(outlines(run(railed, move(rail, "left", 21)).plan)).toEqual([
      ...outlines(halves.plan),
      rectMm(21, 0, 26, 84),
    ]);
  });

  test("refuses an edge past a zone", () => {
    refused(three, move(ALL, "right", 126), {
      reason: "zone-would-disappear",
      spaceId: A,
      zoneIds: [right, back],
    });
    refused(three, move(ALL, "right", 0), {
      reason: "zone-would-disappear",
      spaceId: A,
      zoneIds: [ALL],
    });
  });
});

describe("merge two zones", () => {
  const join = (keep: typeof ALL, remove: typeof ALL): PlanCommand => ({
    kind: "mergeZones",
    spaceId: A,
    keepZoneId: keep,
    removeZoneId: remove,
  });

  test("the rules of the removed zone go away", () => {
    const ruled = run(halves.plan, {
      kind: "addRule",
      scope: zoneScope(A, right),
      strength: "hard",
      content: systems("schaller"),
    }).plan;
    const { plan } = run(ruled, join(ALL, right));
    expect(zonesOf(plan)).toEqual(zonesOf(start));
    expect(plan.project.rules).toEqual(start.project.rules);
    expect(partsOf(plan, "a").length).toBe(partsOf(start, "a").length);
  });

  test("refuses two zones that do not make a rectangle, or one zone", () => {
    refused(three, join(ALL, back), {
      reason: "cannot-merge-zones",
      zoneIds: [ALL, back],
    });
    refused(three, join(ALL, ALL), {
      reason: "cannot-merge-zones",
      zoneIds: [ALL, ALL],
    });
  });
});

describe("split a space", () => {
  const empty = filled(chest([drawer("a")]));

  test("two new zones cover the space", () => {
    const { plan } = run(empty, {
      kind: "splitSpace",
      spaceId: A,
      across: "depth",
      at: mmToUm(42),
      names: ["Front", "Back"],
    });
    expect(zonesOf(plan).map(({ name, outline }) => [name, outline])).toEqual([
      ["Front", rectMm(0, 0, 126, 42)],
      ["Back", rectMm(0, 42, 126, 42)],
    ]);
    expect(new Set(zonesOf(plan).map((item) => item.id)).size).toBe(2);
  });

  test("refuses an edge outside the space", () => {
    refused(
      empty,
      {
        kind: "splitSpace",
        spaceId: A,
        across: "depth",
        at: mmToUm(84),
        names: ["Front", "Back"],
      },
      { reason: "split-outside", spaceId: A, zoneId: null },
    );
  });
});

describe("add a zone", () => {
  const empty = filled(chest([drawer("a"), drawer("b")]));
  const add = (
    change: Partial<Extract<PlanCommand, { readonly kind: "addZone" }>> = {},
  ): PlanCommand => ({
    kind: "addZone",
    spaceId: A,
    name: "Slide",
    position: at(0, 0),
    width: mmToUm(42),
    depth: mmToUm(84),
    rules: [blocked],
    ...change,
  });
  const added = run(empty, add());
  const [slide] = zonesOf(added.plan);
  const covered = (x: number, plan = added.plan) =>
    placesIn(plan, "a").some((item) => item.x < x);

  test("with a maximum height of 0, no new part goes there", () => {
    expect(slide).toEqual({
      id: slide.id,
      name: "Slide",
      outline: rectMm(0, 0, 42, 84),
    });
    expect(added.plan.project.rules.at(-1)).toMatchObject({
      scope: zoneScope(A, slide.id),
      ...blocked,
    });
    expect(covered(42)).toBe(false);
    expect(partsOf(added.plan, "a").length).toBeGreaterThan(0);
    expect(spaceOf(added.plan, "b")).toEqual(spaceOf(empty, "b"));
    expect(added.plan.history.events).toHaveLength(1);
  });

  test("moves", () => {
    const { plan } = run(added.plan, {
      kind: "moveZone",
      spaceId: A,
      zoneId: slide.id,
      position: at(84, 0),
    });
    expect(outlines(plan)).toEqual([rectMm(84, 0, 42, 84)]);
    expect(covered(42, plan)).toBe(true);
  });

  test("changes its size and its height limit", () => {
    const wide = run(added.plan, {
      kind: "resizeZone",
      spaceId: A,
      zoneId: slide.id,
      width: mmToUm(84),
      depth: mmToUm(84),
    }).plan;
    expect(outlines(wide)).toEqual([rectMm(0, 0, 84, 84)]);
    expect(covered(84, wide)).toBe(false);
    const { plan } = run(wide, {
      kind: "changeRule",
      ruleId: wide.project.rules[1].id,
      content: limit(10),
    });
    expect(covered(42, plan)).toBe(true);
  });

  test("goes away with its rules", () => {
    const { plan } = run(added.plan, {
      kind: "removeZone",
      spaceId: A,
      zoneId: slide.id,
    });
    expect(zonesOf(plan)).toEqual([]);
    expect(plan.project.rules).toEqual(empty.project.rules);
    expect(placesIn(plan, "a")).toEqual(placesIn(empty, "a"));
  });

  test("a part of the user stays and is reported", () => {
    const mine = filled(
      chest([drawer("a", [placed("mine", "gridfinity-1x1x1", 0, 0)])]),
    );
    const { plan, effects } = run(
      mine,
      add({ width: mmToUm(10), depth: mmToUm(10) }),
    );
    expect(partOf(plan, "mine")).toEqual(partOf(mine, "mine"));
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({ status: "conflict", reason: "obstructed" }),
    );
  });

  test("refuses a rule that cannot exist", () => {
    refused(
      empty,
      add({
        rules: [blocked, { strength: "hard", content: systems("gone") }],
      }),
      { reason: "unknown-system", systemId: "gone" },
    );
    refused(
      empty,
      add({ rules: [{ strength: "soft", content: { kind: "leaveOpen" } }] }),
      { reason: "always-hard", ruleKind: "leaveOpen" },
    );
    refused(empty, add({ spaceId: spaceId("gone") }), {
      reason: "unknown-target",
      entity: "space",
      id: "gone",
    });
  });
});

describe("zones with a choice that partly overlap", () => {
  const box = (
    name: string,
    x: number,
    width: number,
    content: RuleContent | null,
  ): PlanCommand => ({
    kind: "addZone",
    spaceId: A,
    name,
    position: at(x, 0),
    width: mmToUm(width),
    depth: mmToUm(42),
    rules: content === null ? [] : [{ strength: "hard", content }],
  });
  const left = run(
    filled(chest([drawer("a")])),
    box("Left", 0, 63, systems("schaller")),
  ).plan;
  const [leftId] = zonesOf(left).map((item) => item.id);

  test("a new zone is refused, and the two zones are named", () => {
    const result = applyCommand(
      left,
      box("Right", 42, 63, { kind: "leaveOpen" }),
      context(77),
    );
    expect(result).toEqual({
      ok: false,
      reason: "zones-conflict",
      conflicts: [{ spaceId: A, zoneIds: [leftId, zoneId("s77.0")] }],
    });
  });

  test("a zone without a choice can be there, but cannot get one", () => {
    const { plan } = run(left, box("Right", 42, 63, null));
    const [, rightId] = zonesOf(plan).map((item) => item.id);
    const conflict = {
      reason: "zones-conflict",
      conflicts: [{ spaceId: A, zoneIds: [leftId, rightId] }],
    };
    refused(
      plan,
      {
        kind: "addRule",
        scope: zoneScope(A, rightId),
        strength: "soft",
        content: systems("gridfinity"),
      },
      conflict,
    );
    const low = run(plan, {
      kind: "addRule",
      scope: zoneScope(A, rightId),
      strength: "hard",
      content: limit(30),
    });
    expect(low.plan.project.rules).toHaveLength(plan.project.rules.length + 1);
  });

  test("a move and a resize of a zone are refused", () => {
    const { plan } = run(left, box("Right", 63, 63, { kind: "leaveOpen" }));
    const [, rightId] = zonesOf(plan).map((item) => item.id);
    const conflict = {
      reason: "zones-conflict",
      conflicts: [{ spaceId: A, zoneIds: [leftId, rightId] }],
    };
    const target = { spaceId: A, zoneId: rightId };
    refused(
      plan,
      { kind: "moveZone", ...target, position: at(60, 0) },
      conflict,
    );
    refused(
      plan,
      {
        kind: "resizeZone",
        spaceId: A,
        zoneId: leftId,
        width: mmToUm(64),
        depth: mmToUm(42),
      },
      conflict,
    );
    // The two zones have this edge, so they stay side by side.
    const moved = run(plan, {
      kind: "moveZoneEdge",
      ...target,
      side: "left",
      to: mmToUm(42),
    });
    expect(outlines(moved.plan)).toEqual([
      rectMm(0, 0, 42, 42),
      rectMm(42, 0, 84, 42),
    ]);
  });

  test("a zone inside a zone is permitted, and has its own parts", () => {
    const { plan } = run(left, {
      kind: "addZone",
      spaceId: A,
      name: "Inner",
      position: at(0, 0),
      width: mmToUm(42),
      depth: mmToUm(42),
      rules: [{ strength: "hard", content: systems("gridfinity") }],
    });
    const inner = partsOf(plan, "a").filter(({ id }) => {
      const { x, y } = placeOf(plan, id);
      return x < 42 && y < 42;
    });
    expect(
      inner.map((item) => item.kind === "catalog" && String(item.partId)),
    ).toEqual(["gridfinity-1x1x4"]);
  });
});

test("rename a zone without a refill", () => {
  const { plan, effects } = run(halves.plan, {
    kind: "renameZone",
    spaceId: A,
    zoneId: right,
    name: "Small parts",
  });
  expect(zonesOf(plan)[1].name).toBe("Small parts");
  expect(partsOf(plan, "a")).toEqual(partsOf(halves.plan, "a"));
  expect(effects.constraintEffects).toEqual([]);
});

const BORDER = {
  left: (rect: Rect) => rect.x,
  right: rectRight,
  front: (rect: Rect) => rect.y,
  back: rectBottom,
} as const;

/** 300 changes need more than the 5 s limit when other checks run beside it. */
const MANY_CHANGES_TIMEOUT_MS = 30_000;

test(
  "zones that cover the space stay a partition after many changes",
  () => {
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
        const zones = zonesOf(state.plan);
        const pick = (step2: number) =>
          zones[Math.floor(random(step * 10 + step2) * zones.length)].id;
        const length = mmToUm(Math.floor(random(step * 10 + 3) * 126));
        const across = random(step * 10 + 4) < 0.5 ? "width" : "depth";
        const side = (["left", "right", "front", "back"] as const)[
          Math.floor(random(step * 10 + 5) * 4)
        ];
        const command: PlanCommand = (
          [
            split({ zoneId: pick(1), across, at: length }),
            {
              kind: "moveZoneEdge",
              spaceId: A,
              zoneId: pick(1),
              side,
              to: length,
            },
            {
              kind: "mergeZones",
              spaceId: A,
              keepZoneId: pick(1),
              removeZoneId: pick(2),
            },
          ] satisfies readonly PlanCommand[]
        )[step % 3];
        const outer = spaceOf(start, "a").zones[0].outline;
        const own = zones.find((item) => item.id === pick(1))?.outline;
        const isAtBorder =
          command.kind === "moveZoneEdge" &&
          own !== undefined &&
          BORDER[side](own) === BORDER[side](outer);
        // This move is permitted, but it leaves a part of the space in no zone.
        if (isAtBorder) return state;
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
        expect(rects.reduce((total, rect) => total + rectArea(rect), 0)).toBe(
          rectArea(outer),
        );
        return { plan, kinds: [...state.kinds, command.kind] };
      },
      { plan: start, kinds: [] },
    );
    expect([...new Set(last.kinds)].toSorted()).toEqual([
      "mergeZones",
      "moveZoneEdge",
      "splitZone",
    ]);
  },
  MANY_CHANGES_TIMEOUT_MS,
);
