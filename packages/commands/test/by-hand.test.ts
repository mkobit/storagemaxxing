import { describe, expect, test } from "bun:test";
import { inventoryItemId, partId, spaceId } from "@storagemaxxing/domain/Ids";
import { layoutEffects } from "@storagemaxxing/fill/Fill";
import { projectCatalog } from "@storagemaxxing/catalog/projectCatalog";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import type { Plan } from "../src/Plan";
import {
  A,
  at,
  B,
  chest,
  context,
  drawer,
  filled,
  part,
  partsOf,
  placed,
  placeOf,
  planOf,
  run,
  VIEW,
} from "./fixtures";

const auto = (id: string, x: number) => ({
  ...placed(id, "gridfinity-1x1x1", x, 0),
  origin: "auto" as const,
});
/** Two automatic parts, side by side. A refill would arrange them again. */
const first = auto("one", 0);
const second = auto("two", 42);
const start = planOf(chest([drawer("a", [first, second]), drawer("b")]));
const others = (plan: Plan, id: string) =>
  ["a", "b"].flatMap((space) =>
    partsOf(plan, space).filter((item) => item.id !== id),
  );
const problems = (plan: Plan) =>
  layoutEffects(
    plan.project,
    [spaceId("a")],
    projectCatalog(plan.project, VIEW.catalog),
  );

describe("a change by hand with keepOthers", () => {
  test("a move keeps all other parts and reports the overlap", () => {
    const { x, y } = placeOf(start, second.id);
    const { plan, effects } = run(start, {
      kind: "movePart",
      placedPartId: first.id,
      position: at(x, y),
      keepOthers: true,
    });
    expect(placeOf(plan, first.id)).toMatchObject({ x, y });
    expect(others(plan, first.id)).toEqual(others(start, first.id));
    const overlap = {
      status: "conflict",
      reason: "overlap",
      placedPartIds: expect.arrayContaining([first.id, second.id]),
    };
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining(overlap),
    );
    expect(problems(plan)).toContainEqual(expect.objectContaining(overlap));
  });

  test("the user corrects an overlap when the other part moves away", () => {
    const from = placeOf(start, first.id);
    const to = placeOf(start, second.id);
    const overlapping = run(start, {
      kind: "movePart",
      placedPartId: first.id,
      position: at(to.x, to.y),
      keepOthers: true,
    }).plan;
    expect(problems(overlapping)).not.toEqual([]);
    const swapped = run(overlapping, {
      kind: "movePart",
      placedPartId: second.id,
      position: at(from.x, from.y),
      keepOthers: true,
    }).plan;
    expect(problems(swapped)).toEqual([]);
  });

  test("a removed part leaves its place empty, and undo brings it back", () => {
    const removed = run(start, {
      kind: "removePart",
      placedPartId: first.id,
      keepOthers: true,
    }).plan;
    expect(others(removed, first.id)).toEqual(others(start, first.id));
    expect(partsOf(removed, "a")).toHaveLength(partsOf(start, "a").length - 1);
    const undone = undo(removed, VIEW);
    expect(undone.ok && undone.plan.project).toEqual(start.project);
  });

  test("a move can also turn the part", () => {
    const { plan } = run(start, {
      kind: "movePart",
      placedPartId: first.id,
      position: at(0, 0),
      rotation: 90,
      keepOthers: true,
    });
    expect(placeOf(plan, first.id)).toMatchObject({ rotation: 90 });
  });

  test("a pin that the user releases does not move the other parts", () => {
    const pin = (plan: Plan, pinned: boolean) =>
      run(plan, {
        kind: "setPartPinned",
        placedPartId: first.id,
        pinned,
        keepOthers: true,
      }).plan;
    expect(pin(pin(start, true), false).project).toEqual(start.project);
  });

  test("an automatic part counts for the inventory, because it stays", () => {
    const { partId: used } = part("gridfinity-1x1x1");
    const project = {
      ...chest(),
      inventory: [
        {
          id: inventoryItemId("one"),
          type: { kind: "part" as const, partId: used },
          count: 1,
          owned: true,
        },
      ],
      rules: [],
    };
    const placedAuto = run(filled(project), {
      kind: "addPart",
      spaceId: B,
      part: { kind: "catalog", partId: used },
      position: at(0, 0),
    }).plan;
    // Make it automatic again, as after a fill.
    const plan: Plan = {
      ...placedAuto,
      project: {
        ...placedAuto.project,
        spaces: placedAuto.project.spaces.map((space) => ({
          ...space,
          layout: {
            ...space.layout,
            placedParts: space.layout.placedParts.map((item) => ({
              ...item,
              origin: "auto" as const,
            })),
          },
        })),
      },
    };
    const add = {
      kind: "addPart" as const,
      spaceId: A,
      part: { kind: "catalog" as const, partId: used },
      position: at(0, 0),
    };
    expect(
      applyCommand(plan, { ...add, keepOthers: true }, context(9)),
    ).toEqual({
      ok: false,
      reason: "above-inventory-count",
      parts: [{ partId: partId("gridfinity-1x1x1"), count: 1, needed: 2 }],
    });
    expect(applyCommand(plan, add, context(9)).ok).toBe(true);
  });
});
