import { describe, expect, test } from "bun:test";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import { partId, placementId, surfaceId } from "@storagemaxxing/domain/Ids";
import type { Placement } from "@storagemaxxing/domain/Placement";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import type { PlanFailure } from "../src/PlanFailure";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  at,
  autoBoxes,
  B,
  box,
  boxesOf,
  boxOf,
  chest,
  context,
  customPart,
  drawer,
  filled,
  part,
  run,
  surfaceOf,
} from "./fixtures";

const ONE = placementId("one");
const TWO = placementId("two");

/** Two boxes of the user, side by side, and automatic boxes around them. */
const start = filled(
  chest([
    drawer("a", [
      box("one", "gridfinity-1x1x1", 0, 0),
      box("two", "gridfinity-1x1x1", 42, 0),
    ]),
    drawer("b"),
  ]),
);

const refused = (
  command: PlanCommand,
  expected: Omit<PlanFailure, "ok">,
  plan = start,
) => {
  expect(applyCommand(plan, command, context(70))).toEqual<unknown>({
    ok: false,
    ...expected,
  });
};

const fix = (
  constraint: "fixedPosition" | "fixedSize" | "fixedSurface",
  value = true,
) =>
  ({
    kind: "setBoxConstraint",
    placementId: ONE,
    constraint,
    value,
  }) as const;

describe("add a box", () => {
  test("keeps the box where the user puts it and fills around it", () => {
    const { plan, effects } = run(filled(), {
      kind: "addBox",
      surfaceId: A,
      part: part("gridfinity-1x1x2"),
      position: at(42, 0),
    });
    const mine = boxesOf(plan, "a").filter((item) => item.origin === "user");
    expect(mine).toMatchObject([
      {
        kind: "catalog",
        partId: partId("gridfinity-1x1x2"),
        position: at(42, 0),
        rotation: 0,
        constraints: {
          fixedPosition: false,
          fixedSize: false,
          fixedSurface: false,
        },
      },
    ]);
    expect(autoBoxes(plan, "a").length).toBeGreaterThan(0);
    expect(effects.constraintEffects.map((e) => e.status)).toEqual([
      "satisfied",
    ]);
  });

  test("adds a container with the dimensions of the user", () => {
    const { plan } = run(filled(), {
      kind: "addBox",
      surfaceId: A,
      part: customPart(30, 50),
      position: at(5, 5),
      rotation: 90,
    });
    expect(boxesOf(plan, "a")[0]).toMatchObject({
      kind: "custom",
      origin: "user",
      width: mmToUm(30),
      depth: mmToUm(50),
      rotation: 90,
    });
  });

  test("reports an overlap and does not refuse it", () => {
    const { effects } = run(start, {
      kind: "addBox",
      surfaceId: A,
      part: part("gridfinity-1x1x1"),
      position: at(0, 0),
    });
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({ status: "conflict", reason: "overlap" }),
    );
  });

  const addBox = {
    kind: "addBox",
    surfaceId: A,
    part: part("gridfinity-1x1x1"),
    position: at(0, 0),
  } as const;

  test("refuses an unknown surface or part, and a wrong parameter", () => {
    refused({ ...addBox, surfaceId: surfaceId("gone") }, {
      reason: "unknown-target",
      entity: "surface",
      id: "gone",
    } as never);
    refused({ ...addBox, part: part("gone") }, {
      reason: "unknown-part",
      partId: "gone",
    } as never);
    refused({ ...addBox, part: { ...addBox.part, params: { magnets: 2 } } }, {
      reason: "invalid-params",
      errors: [{ key: "magnets", reason: "unknownKey" }],
    } as never);
  });
});

describe("move, rotate, and swap", () => {
  test("a move makes the box a box of the user", () => {
    const from = filled();
    const auto = autoBoxes(from, "a")[0];
    const { plan, effects } = run(from, {
      kind: "moveBox",
      placementId: auto.id,
      position: at(20, 20),
    });
    expect(boxOf(plan, auto.id)).toEqual({
      ...auto,
      origin: "user",
      position: at(20, 20),
    });
    expect(effects.surfaceEffects).toMatchObject([
      { surfaceId: A, change: "changed", placementsMoved: 1 },
    ]);
  });

  test("a box moves to another surface", () => {
    const { plan, effects } = run(start, {
      kind: "moveBox",
      placementId: ONE,
      surfaceId: B,
      position: at(84, 42),
    });
    expect(boxesOf(plan, "a").map((item) => item.id)).not.toContain(ONE);
    expect(boxesOf(plan, "b").find((item) => item.id === ONE)).toEqual({
      ...boxOf(start, "one"),
      position: at(84, 42),
    });
    expect(effects.surfaceEffects.map((e) => e.surfaceId)).toEqual([A, B]);
  });

  test("a rotation keeps the minimum corner", () => {
    const { plan } = run(start, {
      kind: "rotateBox",
      placementId: ONE,
      rotation: 90,
    });
    expect(boxOf(plan, "one")).toEqual({
      ...boxOf(start, "one"),
      rotation: 90,
    });
  });

  test("a swap changes the part and keeps the label", () => {
    const labeled = run(start, {
      kind: "setBoxLabel",
      placementId: ONE,
      label: "M3",
    }).plan;
    const { plan } = run(labeled, {
      kind: "swapBox",
      placementId: ONE,
      part: part("gridfinity-1x2x1"),
    });
    expect(boxOf(plan, "one")).toEqual({
      ...boxOf(labeled, "one"),
      partId: partId("gridfinity-1x2x1"),
    } as Placement);
    const custom = run(plan, {
      kind: "swapBox",
      placementId: ONE,
      part: customPart(10, 10),
    }).plan;
    expect(boxOf(custom, "one")).toMatchObject({ kind: "custom", label: "M3" });
    expect(boxOf(custom, "one")).not.toHaveProperty("partId");
  });
});

describe("remove a box", () => {
  test("fill can use the space", () => {
    const { plan } = run(start, { kind: "removeBox", placementId: ONE });
    expect(boxesOf(plan, "a").map((item) => item.id)).not.toContain(ONE);
    expect(
      autoBoxes(plan, "a").some((item) => item.position.x === mmToUm(0)),
    ).toBe(true);
  });

  test("refuses an unknown box", () => {
    refused({ kind: "removeBox", placementId: placementId("gone") }, {
      reason: "unknown-target",
      entity: "placement",
      id: "gone",
    } as never);
  });
});

describe("label and color", () => {
  const auto = autoBoxes(start, "a")[0];
  const red = createPartColor("#ff0000", "Red");

  test("change only the box, without a refill", () => {
    const labeled = run(start, {
      kind: "setBoxLabel",
      placementId: auto.id,
      label: "Nuts",
    });
    expect(boxOf(labeled.plan, auto.id)).toEqual({ ...auto, label: "Nuts" });
    const colored = run(labeled.plan, {
      kind: "setBoxColor",
      placementId: auto.id,
      partColor: red,
    });
    expect(boxOf(colored.plan, auto.id)).toEqual({
      ...auto,
      label: "Nuts",
      partColor: red,
    });
    expect(boxesOf(colored.plan, "a").map((item) => item.id)).toEqual(
      boxesOf(start, "a").map((item) => item.id),
    );
    expect(colored.effects.surfaceEffects).toHaveLength(1);
  });

  test("null removes them completely", () => {
    const set = run(
      run(start, { kind: "setBoxLabel", placementId: ONE, label: "M3" }).plan,
      { kind: "setBoxColor", placementId: ONE, partColor: red },
    ).plan;
    const cleared = run(
      run(set, { kind: "setBoxLabel", placementId: ONE, label: null }).plan,
      { kind: "setBoxColor", placementId: ONE, partColor: null },
    ).plan;
    expect(Object.keys(boxOf(cleared, "one"))).toEqual(
      Object.keys(boxOf(start, "one")),
    );
  });
});

describe("placement constraints", () => {
  test("a fixed position stops a move and a rotation until it is clear", () => {
    const fixed = run(start, fix("fixedPosition")).plan;
    const move = {
      kind: "moveBox",
      placementId: ONE,
      position: at(0, 42),
    } as const;
    const expected = { reason: "fixed-position", placementId: ONE } as never;
    refused(move, expected, fixed);
    refused(
      { kind: "rotateBox", placementId: ONE, rotation: 90 },
      expected,
      fixed,
    );
    const free = run(fixed, fix("fixedPosition", false)).plan;
    expect(boxOf(run(free, move).plan, "one").position).toEqual(at(0, 42));
  });

  test("a fixed size permits only a part of the same size", () => {
    const fixed = run(start, fix("fixedSize")).plan;
    const swap = (to: ReturnType<typeof part | typeof customPart>) =>
      ({ kind: "swapBox", placementId: ONE, part: to }) as const;
    const expected = { reason: "fixed-size", placementId: ONE } as never;
    refused(swap(part("gridfinity-1x2x1")), expected, fixed);
    refused(swap(part("gridfinity-1x1x2")), expected, fixed);
    refused(swap(customPart(41.5, 41.4, 7)), expected, fixed);
    expect(
      boxOf(run(fixed, swap(customPart(41.5, 41.5, 7))).plan, "one").kind,
    ).toBe("custom");
  });

  test("a fixed surface permits a move only in the drawer", () => {
    const fixed = run(start, fix("fixedSurface")).plan;
    refused(
      {
        kind: "moveBox",
        placementId: ONE,
        surfaceId: B,
        position: at(0, 0),
      },
      { reason: "fixed-surface", placementId: ONE } as never,
      fixed,
    );
    const moved = run(fixed, {
      kind: "moveBox",
      placementId: ONE,
      surfaceId: A,
      position: at(0, 42),
    });
    expect(boxOf(moved.plan, "one").position).toEqual(at(0, 42));
  });

  const keep = {
    kind: "keepBoxesTogether",
    placementIds: [ONE, TWO],
  } as const;
  const groupOf = (plan: typeof start, id: string) =>
    boxOf(plan, id).constraints.keepTogether?.groupId;

  test("keeps two boxes together and reports when they are apart", () => {
    const kept = run(start, keep);
    expect(groupOf(kept.plan, "one")).toBeDefined();
    expect(groupOf(kept.plan, "one")).toBe(groupOf(kept.plan, "two"));
    const apart = run(kept.plan, {
      kind: "moveBox",
      placementId: TWO,
      position: at(84, 42),
    });
    expect(apart.effects.constraintEffects).toContainEqual(
      expect.objectContaining({ reason: "not-adjacent" }),
    );
    refused(keep, { reason: "no-change" } as never, kept.plan);
  });

  test("a group of one box does not stay", () => {
    const kept = run(start, keep).plan;
    const released = run(kept, {
      kind: "stopKeepingTogether",
      placementIds: [ONE],
    }).plan;
    const removed = run(kept, { kind: "removeBox", placementId: ONE }).plan;
    expect(boxOf(released, "one")).toEqual(boxOf(start, "one"));
    expect(boxOf(released, "two")).toEqual(boxOf(start, "two"));
    expect(boxOf(removed, "two")).toEqual(boxOf(start, "two"));
  });

  test("refuses boxes on different surfaces", () => {
    const other = boxesOf(start, "b")[0].id;
    refused({ kind: "keepBoxesTogether", placementIds: [ONE, other] }, {
      reason: "different-surfaces",
    } as never);
  });
});

test("the input plan does not change", () => {
  const copy = structuredClone(start);
  expect(run(start, fix("fixedSize")).ok).toBe(true);
  expect(start).toEqual(copy);
  expect(surfaceOf(start, "a").layout).toEqual(surfaceOf(copy, "a").layout);
});
