import { describe, expect, test } from "bun:test";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import { partId, placedPartId, spaceId } from "@storagemaxxing/domain/Ids";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import type { PlanFailure } from "../src/PlanFailure";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  at,
  autoParts,
  B,
  placed,
  partsOf,
  partOf,
  chest,
  context,
  customPart,
  drawer,
  filled,
  part,
  run,
  spaceOf,
} from "./fixtures";

const ONE = placedPartId("one");
const TWO = placedPartId("two");

/** Two parts of the user, side by side, and automatic parts around them. */
const start = filled(
  chest([
    drawer("a", [
      placed("one", "gridfinity-1x1x1", 0, 0),
      placed("two", "gridfinity-1x1x1", 42, 0),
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
  setting: "fixedPosition" | "fixedSize" | "fixedSpace",
  value = true,
) =>
  ({
    kind: "setPartSetting",
    placedPartId: ONE,
    setting,
    value,
  }) as const;

describe("add a part", () => {
  test("keeps the part where the user puts it and fills around it", () => {
    const { plan, effects } = run(filled(), {
      kind: "addPart",
      spaceId: A,
      part: part("gridfinity-1x1x2"),
      position: at(42, 0),
    });
    const mine = partsOf(plan, "a").filter((item) => item.origin === "user");
    expect(mine).toMatchObject([
      {
        kind: "catalog",
        partId: partId("gridfinity-1x1x2"),
        position: at(42, 0),
        rotation: 0,
        settings: {
          fixedPosition: false,
          fixedSize: false,
          fixedSpace: false,
        },
      },
    ]);
    expect(autoParts(plan, "a").length).toBeGreaterThan(0);
    expect(effects.constraintEffects.map((e) => e.status)).toEqual([
      "satisfied",
    ]);
  });

  test("adds a container with the dimensions of the user", () => {
    const { plan } = run(filled(), {
      kind: "addPart",
      spaceId: A,
      part: customPart(30, 50),
      position: at(5, 5),
      rotation: 90,
    });
    expect(partsOf(plan, "a")[0]).toMatchObject({
      kind: "custom",
      origin: "user",
      width: mmToUm(30),
      depth: mmToUm(50),
      rotation: 90,
    });
  });

  test("reports an overlap and does not refuse it", () => {
    const { effects } = run(start, {
      kind: "addPart",
      spaceId: A,
      part: part("gridfinity-1x1x1"),
      position: at(0, 0),
    });
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({ status: "conflict", reason: "overlap" }),
    );
  });

  const addPart = {
    kind: "addPart",
    spaceId: A,
    part: part("gridfinity-1x1x1"),
    position: at(0, 0),
  } as const;

  test("refuses an unknown space or part, and a wrong parameter", () => {
    refused({ ...addPart, spaceId: spaceId("gone") }, {
      reason: "unknown-target",
      entity: "space",
      id: "gone",
    } as never);
    refused({ ...addPart, part: part("gone") }, {
      reason: "unknown-part",
      partId: "gone",
    } as never);
    refused({ ...addPart, part: { ...addPart.part, params: { magnets: 2 } } }, {
      reason: "invalid-params",
      errors: [{ key: "magnets", reason: "unknownKey" }],
    } as never);
  });
});

describe("move, rotate, and swap", () => {
  test("a move makes the part a part of the user", () => {
    const from = filled();
    const auto = autoParts(from, "a")[0];
    const { plan, effects } = run(from, {
      kind: "movePart",
      placedPartId: auto.id,
      position: at(20, 20),
    });
    expect(partOf(plan, auto.id)).toEqual({
      ...auto,
      origin: "user",
      position: at(20, 20),
    });
    expect(effects.spaceEffects).toMatchObject([
      { spaceId: A, change: "changed", placedPartsMoved: 1 },
    ]);
  });

  test("a part moves to another space", () => {
    const { plan, effects } = run(start, {
      kind: "movePart",
      placedPartId: ONE,
      spaceId: B,
      position: at(84, 42),
    });
    expect(partsOf(plan, "a").map((item) => item.id)).not.toContain(ONE);
    expect(partsOf(plan, "b").find((item) => item.id === ONE)).toEqual({
      ...partOf(start, "one"),
      position: at(84, 42),
    });
    expect(effects.spaceEffects.map((e) => e.spaceId)).toEqual([A, B]);
  });

  test("a rotation keeps the minimum corner", () => {
    const { plan } = run(start, {
      kind: "rotatePart",
      placedPartId: ONE,
      rotation: 90,
    });
    expect(partOf(plan, "one")).toEqual({
      ...partOf(start, "one"),
      rotation: 90,
    });
  });

  test("a swap changes the part and keeps the label", () => {
    const labeled = run(start, {
      kind: "setPartLabel",
      placedPartId: ONE,
      label: "M3",
    }).plan;
    const { plan } = run(labeled, {
      kind: "swapPart",
      placedPartId: ONE,
      part: part("gridfinity-3x1x1"),
    });
    expect(partOf(plan, "one")).toEqual({
      ...partOf(labeled, "one"),
      partId: partId("gridfinity-3x1x1"),
    } as PlacedPart);
    const custom = run(plan, {
      kind: "swapPart",
      placedPartId: ONE,
      part: customPart(10, 10),
    }).plan;
    expect(partOf(custom, "one")).toMatchObject({
      kind: "custom",
      label: "M3",
    });
    expect(partOf(custom, "one")).not.toHaveProperty("partId");
  });
});

describe("remove a part", () => {
  test("fill can use the space", () => {
    const { plan } = run(start, { kind: "removePart", placedPartId: ONE });
    expect(partsOf(plan, "a").map((item) => item.id)).not.toContain(ONE);
    expect(
      autoParts(plan, "a").some((item) => item.position.x === mmToUm(0)),
    ).toBe(true);
  });

  test("refuses an unknown part", () => {
    refused({ kind: "removePart", placedPartId: placedPartId("gone") }, {
      reason: "unknown-target",
      entity: "placedPart",
      id: "gone",
    } as never);
  });
});

describe("label and color", () => {
  const auto = autoParts(start, "a")[0];
  const red = createPartColor("#ff0000", "Red");

  test("change only the part, without a refill", () => {
    const labeled = run(start, {
      kind: "setPartLabel",
      placedPartId: auto.id,
      label: "Nuts",
    });
    expect(partOf(labeled.plan, auto.id)).toEqual({ ...auto, label: "Nuts" });
    const colored = run(labeled.plan, {
      kind: "setPartColor",
      placedPartId: auto.id,
      partColor: red,
    });
    expect(partOf(colored.plan, auto.id)).toEqual({
      ...auto,
      label: "Nuts",
      partColor: red,
    });
    expect(partsOf(colored.plan, "a").map((item) => item.id)).toEqual(
      partsOf(start, "a").map((item) => item.id),
    );
    expect(colored.effects.spaceEffects).toHaveLength(1);
  });

  test("null removes them completely", () => {
    const set = run(
      run(start, { kind: "setPartLabel", placedPartId: ONE, label: "M3" }).plan,
      { kind: "setPartColor", placedPartId: ONE, partColor: red },
    ).plan;
    const cleared = run(
      run(set, { kind: "setPartLabel", placedPartId: ONE, label: null }).plan,
      { kind: "setPartColor", placedPartId: ONE, partColor: null },
    ).plan;
    expect(Object.keys(partOf(cleared, "one"))).toEqual(
      Object.keys(partOf(start, "one")),
    );
  });
});

describe("placed part settings", () => {
  test("a fixed position stops a move and a rotation until it is clear", () => {
    const fixed = run(start, fix("fixedPosition")).plan;
    const move = {
      kind: "movePart",
      placedPartId: ONE,
      position: at(0, 42),
    } as const;
    const expected = { reason: "fixed-position", placedPartId: ONE } as never;
    refused(move, expected, fixed);
    refused(
      { kind: "rotatePart", placedPartId: ONE, rotation: 90 },
      expected,
      fixed,
    );
    const free = run(fixed, fix("fixedPosition", false)).plan;
    expect(partOf(run(free, move).plan, "one").position).toEqual(at(0, 42));
  });

  test("a fixed size permits only a part of the same size", () => {
    const fixed = run(start, fix("fixedSize")).plan;
    const swap = (to: ReturnType<typeof part | typeof customPart>) =>
      ({ kind: "swapPart", placedPartId: ONE, part: to }) as const;
    const expected = { reason: "fixed-size", placedPartId: ONE } as never;
    refused(swap(part("gridfinity-3x1x1")), expected, fixed);
    refused(swap(part("gridfinity-1x1x2")), expected, fixed);
    refused(swap(customPart(41.5, 41.4, 7)), expected, fixed);
    expect(
      partOf(run(fixed, swap(customPart(41.5, 41.5, 7))).plan, "one").kind,
    ).toBe("custom");
  });

  test("a fixed space permits a move only in the drawer", () => {
    const fixed = run(start, fix("fixedSpace")).plan;
    refused(
      {
        kind: "movePart",
        placedPartId: ONE,
        spaceId: B,
        position: at(0, 0),
      },
      { reason: "fixed-space", placedPartId: ONE } as never,
      fixed,
    );
    const moved = run(fixed, {
      kind: "movePart",
      placedPartId: ONE,
      spaceId: A,
      position: at(0, 42),
    });
    expect(partOf(moved.plan, "one").position).toEqual(at(0, 42));
  });

  const keep = {
    kind: "keepPartsTogether",
    placedPartIds: [ONE, TWO],
  } as const;
  const groupOf = (plan: typeof start, id: string) =>
    partOf(plan, id).settings.keepTogether?.groupId;

  test("keeps two parts together and reports when they are apart", () => {
    const kept = run(start, keep);
    expect(groupOf(kept.plan, "one")).toBeDefined();
    expect(groupOf(kept.plan, "one")).toBe(groupOf(kept.plan, "two"));
    const apart = run(kept.plan, {
      kind: "movePart",
      placedPartId: TWO,
      position: at(84, 42),
    });
    expect(apart.effects.constraintEffects).toContainEqual(
      expect.objectContaining({ reason: "not-adjacent" }),
    );
    refused(keep, { reason: "no-change" } as never, kept.plan);
  });

  test("a group of one part does not stay", () => {
    const kept = run(start, keep).plan;
    const released = run(kept, {
      kind: "stopKeepingTogether",
      placedPartIds: [ONE],
    }).plan;
    const removed = run(kept, { kind: "removePart", placedPartId: ONE }).plan;
    expect(partOf(released, "one")).toEqual(partOf(start, "one"));
    expect(partOf(released, "two")).toEqual(partOf(start, "two"));
    expect(partOf(removed, "two")).toEqual(partOf(start, "two"));
  });

  test("refuses parts on different spaces", () => {
    const other = partsOf(start, "b")[0].id;
    refused({ kind: "keepPartsTogether", placedPartIds: [ONE, other] }, {
      reason: "different-spaces",
    } as never);
  });
});

test("the input plan does not change", () => {
  const copy = structuredClone(start);
  expect(run(start, fix("fixedSize")).ok).toBe(true);
  expect(start).toEqual(copy);
  expect(spaceOf(start, "a").layout).toEqual(spaceOf(copy, "a").layout);
});
