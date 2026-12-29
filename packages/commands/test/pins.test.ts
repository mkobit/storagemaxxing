import { describe, expect, test } from "bun:test";
import { placedPartId } from "@storagemaxxing/domain/Ids";
import type { PlanCommand } from "../src/PlanCommand";
import { applyCommand } from "../src/applyCommand";
import { redo, undo } from "../src/navigateHistory";
import type { NavigationResult, Plan } from "../src/Plan";
import {
  A,
  at,
  autoParts,
  B,
  chest,
  context,
  drawer,
  filled,
  HOME,
  part,
  partOf,
  placed,
  placeOf,
  run,
  size,
} from "./fixtures";

const ONE = placedPartId("one");

const start = filled(
  chest([
    drawer("a", [
      placed("one", "gridfinity-1x1x1", 0, 0),
      placed("two", "gridfinity-1x1x1", 42, 0),
    ]),
    drawer("b"),
  ]),
);

const move = (x: number, y: number, id = ONE) =>
  ({ kind: "movePart", placedPartId: id, position: at(x, y) }) as const;

const pin = (pinned: boolean, id = ONE) =>
  ({ kind: "setPartPinned", placedPartId: id, pinned }) as const;

const refill = { kind: "refill", scope: HOME } as const;

const strengthOf = (plan: Plan, id: string = ONE) =>
  partOf(plan, id).settings.fixedPosition;

const navigated = (result: NavigationResult): Plan => {
  if (!result.ok) throw new Error(result.reason);
  return result.plan;
};

const moved = run(start, move(84, 42)).plan;
const pinned = run(moved, pin(true)).plan;

describe("a move by hand", () => {
  test("sets prefer, and the user can move the part again", () => {
    expect(strengthOf(start)).toBe("none");
    expect(strengthOf(moved)).toBe("prefer");
    const again = run(moved, move(0, 42)).plan;
    expect(placeOf(again, ONE)).toMatchObject({ x: 0, y: 42 });
    expect(strengthOf(again)).toBe("prefer");
  });

  test("a rotation and a swap keep prefer", () => {
    const turned = run(moved, {
      kind: "rotatePart",
      placedPartId: ONE,
      rotation: 90,
    }).plan;
    const swapped = run(turned, {
      kind: "swapPart",
      placedPartId: ONE,
      part: part("schaller-1x1x2"),
    }).plan;
    expect([strengthOf(turned), strengthOf(swapped)]).toEqual([
      "prefer",
      "prefer",
    ]);
  });
});

describe("a pin", () => {
  test("changes only the strength of the position", () => {
    const before = partOf(moved, ONE);
    expect(partOf(pinned, ONE)).toEqual({
      ...before,
      settings: { ...before.settings, fixedPosition: "must" },
    });
  });

  test.each<readonly [string, PlanCommand]>([
    ["a move", move(0, 42)],
    ["a move to another space", { ...move(0, 0), spaceId: B }],
    ["a rotation", { kind: "rotatePart", placedPartId: ONE, rotation: 90 }],
    [
      "a swap, also for a part of the same size",
      {
        kind: "swapPart",
        placedPartId: ONE,
        part: part("gridfinity-1x1x1"),
      },
    ],
  ])("refuses %s", (_, command) => {
    expect(applyCommand(pinned, command, context(70))).toEqual({
      ok: false,
      reason: "fixed-position",
      placedPartId: ONE,
    });
  });

  test("permits the user to remove the part and to change its label", () => {
    const label = {
      kind: "setPartLabel",
      placedPartId: ONE,
      label: "M3",
    } as const;
    expect(partOf(run(pinned, label).plan, ONE).label).toBe("M3");
    const removed = run(pinned, { kind: "removePart", placedPartId: ONE }).plan;
    expect(() => partOf(removed, ONE)).toThrow();
  });

  test("permits a move after the release, and the position stays prefer", () => {
    const released = run(pinned, pin(false)).plan;
    expect(partOf(released, ONE)).toEqual(partOf(moved, ONE));
    expect(placeOf(run(released, move(0, 42)).plan, ONE)).toMatchObject({
      x: 0,
      y: 42,
    });
  });

  test("on a part from fill leaves no trace after the release", () => {
    const auto = autoParts(start, "a")[0];
    const held = run(start, pin(true, auto.id)).plan;
    expect(strengthOf(held, auto.id)).toBe("must");
    expect(run(held, pin(false, auto.id)).plan.project).toEqual(start.project);
  });

  test("refuses a repeated pin, a release without a pin, and an unknown part", () => {
    const refusal = (plan: Plan, command: PlanCommand) =>
      applyCommand(plan, command, context(70));
    const noChange = { ok: false, reason: "no-change" };
    expect<unknown>(refusal(pinned, pin(true))).toEqual(noChange);
    expect<unknown>(refusal(moved, pin(false))).toEqual(noChange);
    expect<unknown>(refusal(start, pin(false))).toEqual(noChange);
    expect(refusal(start, pin(true, placedPartId("gone")))).toMatchObject({
      reason: "unknown-target",
      entity: "placedPart",
    });
  });
});

describe.each([
  ["prefer", moved],
  ["must", pinned],
] as const)("a refill with a part that has %s", (strength, plan) => {
  test("keeps the part and its strength", () => {
    // Without the origin of the user, only the strength can keep the part.
    const project = {
      ...plan.project,
      spaces: plan.project.spaces.map((space) => ({
        ...space,
        layout: {
          ...space.layout,
          placedParts: space.layout.placedParts.flatMap((item) =>
            item.id === ONE ? [{ ...item, origin: "auto" as const }] : [],
          ),
        },
      })),
    };
    const after = run({ ...plan, project }, refill).plan;
    expect(partOf(after, ONE)).toEqual(partOf({ ...plan, project }, ONE));
    expect(autoParts(after, "a").length).toBeGreaterThan(1);
  });

  test("keeps the part outside a smaller drawer and reports a conflict", () => {
    const { plan: after, effects } = run(plan, {
      kind: "resizeSpace",
      spaceId: A,
      size: size(84, 84),
    });
    expect(partOf(after, ONE)).toEqual(partOf(plan, ONE));
    expect(strengthOf(after)).toBe(strength);
    expect(effects.constraintEffects).toContainEqual({
      status: "conflict",
      reason: "outside-space",
      target: { kind: "setting", placedPartId: ONE, setting: "fixedPosition" },
      spaceId: A,
      placedPartIds: [ONE],
    });
  });
});

test("an overlap names the pinned part before the part that was moved", () => {
  const two = placedPartId("two");
  const { effects } = run(pinned, move(84, 42, two));
  expect(effects.constraintEffects).toContainEqual(
    expect.objectContaining({
      reason: "overlap",
      target: { kind: "setting", placedPartId: ONE, setting: "fixedPosition" },
    }),
  );
});

test("undo and redo restore each strength", () => {
  const released = run(pinned, pin(false)).plan;
  const view = context(0);
  const back1 = navigated(undo(released, view));
  const back2 = navigated(undo(back1, view));
  const back3 = navigated(undo(back2, view));
  expect([back1, back2, back3].map((plan) => strengthOf(plan))).toEqual([
    "must",
    "prefer",
    "none",
  ]);
  const next1 = navigated(redo(back3, view));
  const next2 = navigated(redo(next1, view));
  const next3 = navigated(redo(next2, view));
  expect([next1, next2, next3].map((plan) => strengthOf(plan))).toEqual([
    "prefer",
    "must",
    "prefer",
  ]);
});
