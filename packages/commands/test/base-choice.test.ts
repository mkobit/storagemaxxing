import { describe, expect, test } from "bun:test";
import { partId, ruleId, spaceId } from "@storagemaxxing/domain/Ids";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import type { Plan } from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";
import {
  context,
  filled,
  HOME,
  partsOf,
  placeOf,
  run,
  spaceOf,
  VIEW,
} from "./fixtures";

const THIN = partId("gridfinity-baseplate-thin");

/** Drawers "a" and "b" with Gridfinity, and this number of baseplates. */
const withPlates = (count: number): Plan =>
  run(filled(), {
    kind: "addInventoryItem",
    type: { kind: "part", partId: THIN },
    count,
    owned: true,
  }).plan;

const setCount = (plan: Plan, count: number): Plan =>
  run(plan, {
    kind: "changeInventoryItem",
    inventoryItemId: plan.project.inventory[0].id,
    count,
  }).plan;

const gridIn = (plan: Plan, id: string) => {
  const [grid] = spaceOf(plan, id).layout.grids;
  return { spaceId: spaceId(id), layoutGridId: grid.id };
};

const setBase = (plan: Plan, id: string): PlanCommand => ({
  kind: "setBase",
  ...gridIn(plan, id),
  partId: THIN,
  largestPlate: { x: 2, y: 2 },
});

/** The drawers that have a baseplate. */
const based = ({ project }: Plan): readonly string[] =>
  project.spaces.flatMap(({ id, layout }) =>
    layout.grids.some(({ base }) => base !== undefined) ? [String(id)] : [],
  );

/** All that the user sees. A new baseplate and a new bin have new IDs. */
const seen = (plan: Plan) =>
  plan.project.spaces.map(({ id, layout }) => ({
    grids: layout.grids.map(({ base, ...grid }) => ({
      ...grid,
      base: base && { ...base, id: null },
    })),
    parts: partsOf(plan, id).map((part) => [
      part.kind === "catalog" ? part.partId : part.kind,
      part.mount,
      placeOf(plan, part.id),
    ]),
  }));

const expectSettled = (plan: Plan): void => {
  const again = applyCommand(
    plan,
    { kind: "refill", scope: HOME },
    context(99),
  );
  expect(again).toEqual({ ok: false, reason: "no-change" });
};

describe("a base that the inventory takes away", () => {
  test("comes back with its plates when the count goes up again", () => {
    const start = withPlates(2);
    const first = run(start, setBase(start, "a")).plan;
    const without = setCount(first, 0);
    expect(based(without)).toEqual([]);
    expectSettled(without);

    const again = setCount(without, 2);
    expect(seen(again)).toEqual(seen(first));
    expectSettled(again);

    const undone = undo(again, VIEW);
    expect(undone.ok && undone.plan.project).toEqual(without.project);
  });

  test("goes first to the grid for which the user selected it", () => {
    const start = withPlates(1);
    expect(based(start)).toEqual(["a"]);
    const chosen = run(start, setBase(start, "b")).plan;
    expect(based(chosen)).toEqual(["b"]);
    expectSettled(chosen);
    expect(seen(setCount(setCount(chosen, 0), 1))).toEqual(seen(chosen));

    // Two selected bases need two.
    const refused = applyCommand(chosen, setBase(chosen, "a"), context(98));
    expect(refused).toMatchObject({ reason: "above-inventory-count" });
  });
});

test("a base that the user removed stays away, until the user releases the grid", () => {
  const start = withPlates(2);
  const removed = run(start, { kind: "removeBase", ...gridIn(start, "a") });
  const again = setCount(setCount(removed.plan, 0), 2);
  expect(based(again)).toEqual(["b"]);
  expectSettled(again);

  const released = run(again, { kind: "releaseGrid", ...gridIn(again, "a") });
  expect(based(released.plan)).toEqual(["a", "b"]);
  expect(seen(released.plan)).toEqual(seen(start));
});

test("a height limit lends the base to a different drawer, and it comes back", () => {
  const start = withPlates(1);
  const chosen = run(start, setBase(start, "b")).plan;
  const low = run(chosen, {
    kind: "addRule",
    scope: { kind: "space", spaceId: spaceId("b") },
    strength: "hard",
    content: { kind: "maxHeight", maxHeight: mmToUm(4) },
  }).plan;
  expect(based(low)).toEqual(["a"]);
  expectSettled(low);

  const [limit] = low.project.rules.slice(-1);
  const high = run(low, { kind: "removeRule", ruleId: ruleId(limit.id) }).plan;
  expect(seen(high)).toEqual(seen(chosen));
});
