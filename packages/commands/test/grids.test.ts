import { describe, expect, test } from "bun:test";
import {
  layoutGridId,
  partId,
  placedPartId,
  zoneId,
} from "@storagemaxxing/domain/Ids";
import type { LayoutGrid } from "@storagemaxxing/domain/LayoutGrid";
import type { PlacedPart } from "@storagemaxxing/domain/PlacedPart";
import type { RotationQuarterTurns } from "@storagemaxxing/domain/Rotation";
import { zoneScope } from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import type { Plan } from "../src/Plan";
import type { PlanCommand } from "../src/PlanCommand";
import {
  A,
  at,
  B,
  cellsIn,
  chest,
  context,
  customPart,
  drawer,
  filled,
  HOME,
  part,
  partOf,
  partsOf,
  placed,
  placeOf,
  rectMm,
  rule,
  run,
  size,
  spaceOf,
  systems,
  VIEW,
} from "./fixtures";

const THIN = partId("gridfinity-baseplate-thin");
const gridOf = (plan: Plan, id = "a"): LayoutGrid =>
  spaceOf(plan, id).layout.grids[0];
const targetOf = (plan: Plan) => ({
  spaceId: A,
  layoutGridId: gridOf(plan).id,
});

/** The bases of each space. */
const basesOf = ({ project }: Plan) =>
  project.spaces.map(({ layout }) =>
    layout.grids.flatMap(({ base }) => base?.partId ?? []),
  );

const refusalOf = (plan: Plan, command: PlanCommand): unknown =>
  applyCommand(plan, command, context(80));

const start = filled();

describe("the base of a grid", () => {
  test("the largest plate changes only the base and its choice, and survives a refill", () => {
    const largestPlate = { x: 2, y: 1 };
    const { plan, event } = run(start, {
      kind: "setBase",
      ...targetOf(start),
      partId: THIN,
      largestPlate,
    });
    const { base, ...grid } = gridOf(start);
    expect(gridOf(plan)).toEqual({
      ...grid,
      base: { ...base, largestPlate },
      baseChoice: { partId: THIN, largestPlate },
    } as LayoutGrid);
    expect(partsOf(plan, "a")).toEqual(partsOf(start, "a"));
    expect(event.command).toBe("setBase");
    expect(refusalOf(plan, { kind: "refill", scope: HOME })).toEqual({
      ok: false,
      reason: "no-change",
    });
    const unlimited = run(plan, {
      kind: "setBase",
      ...targetOf(start),
      partId: THIN,
      largestPlate: null,
    }).plan;
    expect(gridOf(unlimited)).toEqual({
      ...gridOf(start),
      baseChoice: { partId: THIN },
    });
  });

  test("goes away and comes back, and the parts and the zones stay", () => {
    const zones = [
      { id: zoneId("left"), name: "Left", outline: rectMm(0, 0, 42, 84) },
    ];
    const before = filled(chest([drawer("a", [], { zones })]));
    const { plan, effects } = run(before, {
      kind: "removeBase",
      ...targetOf(before),
    });
    expect(gridOf(plan).base).toBeUndefined();
    expect(spaceOf(plan, "a").zones).toEqual(zones);
    expect(partsOf(plan, "a").map((item) => placeOf(plan, item.id))).toEqual(
      partsOf(before, "a").map((item) => placeOf(before, item.id)),
    );
    expect(partsOf(plan, "a").every((p) => p.mount.kind === "grid")).toBe(true);
    // Gridfinity can also sit on a grid without a base, so nothing is wrong.
    expect(effects.constraintEffects.map((e) => e.status)).toEqual([
      "satisfied",
    ]);
    const back = run(plan, {
      kind: "setBase",
      ...targetOf(plan),
      partId: THIN,
    }).plan;
    expect(gridOf(back).base?.partId).toBe(THIN);
    expect(partsOf(back, "a")).toEqual(partsOf(before, "a"));
  });

  test("is a conflict for each part that needs it", () => {
    const view = context(1);
    const catalog = {
      ...view.catalog,
      parts: view.catalog.parts.map((item) =>
        item.kind === "container"
          ? { ...item, mounts: item.mounts.filter((m) => m.kind === "base") }
          : item,
      ),
    };
    const result = applyCommand(
      start,
      { kind: "removeBase", ...targetOf(start) },
      { ...view, catalog },
    );
    if (!result.ok) throw new Error(result.reason);
    expect(
      result.effects.constraintEffects.flatMap((effect) =>
        effect.status === "conflict" && effect.reason === "mount-not-permitted"
          ? effect.placedPartIds
          : [],
      ),
    ).toEqual(partsOf(start, "a").map((item) => item.id));
  });

  test("the user selects one of two boards", () => {
    const illustrative = { ...context(1), includeIllustrative: true };
    const opengrid = applyCommand(
      {
        ...start,
        project: chest([drawer("a")], [rule("systems", systems("opengrid"))]),
      },
      { kind: "refill", scope: HOME },
      illustrative,
    );
    if (!opengrid.ok) throw new Error(opengrid.reason);
    expect(gridOf(opengrid.plan).base).toBeUndefined();
    const done = applyCommand(
      opengrid.plan,
      {
        kind: "setBase",
        ...targetOf(opengrid.plan),
        partId: partId("opengrid-board-lite"),
      },
      { ...illustrative, ...context(2) },
    );
    if (!done.ok) throw new Error(done.reason);
    expect(gridOf(done.plan).base?.partId).toBe(partId("opengrid-board-lite"));
    expect(
      new Set(partsOf(done.plan, "a").map((item) => item.mount.kind)),
    ).toEqual(new Set(["base"]));
  });

  const setBase = (id: string): PlanCommand => ({
    kind: "setBase",
    ...targetOf(start),
    partId: partId(id),
  });

  test.each([
    [setBase("nope"), { reason: "unknown-part", partId: "nope" }],
    [
      setBase("gridfinity-1x1x1"),
      { reason: "not-a-base", partId: "gridfinity-1x1x1" },
    ],
    [
      setBase("opengrid-board-lite"),
      { reason: "base-of-other-grid", partId: "opengrid-board-lite" },
    ],
    [
      {
        kind: "removeBase",
        spaceId: A,
        layoutGridId: layoutGridId("gone"),
      } as PlanCommand,
      { reason: "unknown-target", entity: "layoutGrid", id: "gone" },
    ],
  ])("refuses %j", (command, expected) => {
    expect(refusalOf(start, command)).toEqual({ ok: false, ...expected });
  });

  test("is a part of the inventory, and an automatic base gives way", () => {
    const limited = run(start, {
      kind: "addInventoryItem",
      type: { kind: "part", partId: THIN },
      count: 1,
      owned: true,
    }).plan;
    // The first drawer has the only one, from fill.
    expect(basesOf(limited)).toEqual([[THIN], []]);
    const useInB = {
      kind: "setBase",
      spaceId: B,
      layoutGridId: gridOf(limited, "b").id,
      partId: THIN,
    } as const;
    expect(basesOf(run(limited, useInB).plan)).toEqual([[], [THIN]]);

    // A refill keeps the base below a part of the user.
    const kept = run(limited, {
      kind: "addPart",
      spaceId: A,
      part: { kind: "catalog", partId: partId("gridfinity-1x1x1") },
      position: at(0, 0),
    }).plan;
    expect(refusalOf(kept, useInB)).toEqual({
      ok: false,
      reason: "above-inventory-count",
      parts: [{ partId: THIN, count: 1, needed: 2 }],
    });
  });
});

/** 9 x 6 cells in a drawer of 420 x 420 mm, with a pinned part. */
const wide = (() => {
  const plan = filled(
    chest([
      drawer("a", [
        placed("pinned", "gridfinity-2x1x1", 42, 84),
        placed("mine", "gridfinity-1x1x1", 294, 0),
      ]),
    ]),
  );
  const sized = run(plan, {
    kind: "resizeSpace",
    spaceId: A,
    size: size(378 + 10, 252 + 8),
  }).plan;
  const pinned = run(sized, {
    kind: "setPartPinned",
    placedPartId: placedPartId("pinned"),
    pinned: true,
  }).plan;
  return run(pinned, {
    kind: "resizeSpace",
    spaceId: A,
    size: size(400, 400),
  }).plan;
})();

const byId = (parts: readonly PlacedPart[]) =>
  parts.toSorted((a, b) => a.id.localeCompare(b.id));

/** The rows at the back do not get a base, so that the base is 9 x 6 cells. */
const nineBySix: Plan = {
  ...wide,
  project: {
    ...wide.project,
    spaces: wide.project.spaces.map((space) => ({
      ...space,
      layout: {
        ...space.layout,
        grids: space.layout.grids.map((grid) => ({
          ...grid,
          origin: "user" as const,
          cells: [{ x: 0, y: 0, columns: 9, rows: 6 }],
        })),
      },
    })),
  },
};

describe("a rotation of a base", () => {
  const turn = (rotation: RotationQuarterTurns): PlanCommand => ({
    kind: "rotateGrid",
    ...targetOf(nineBySix),
    rotation,
  });
  const first = run(nineBySix, turn(90)).plan;

  test("turns all parts as one group, and each part keeps its cell", () => {
    expect(cellsIn(first, "a")).toEqual([[rectMm(0, 0, 252, 378)]]);
    expect(placeOf(nineBySix, "pinned")).toEqual({
      x: 42,
      y: 84,
      width: 84,
      depth: 42,
      rotation: 0,
    });
    expect(placeOf(first, "pinned")).toEqual({
      x: 126,
      y: 42,
      width: 42,
      depth: 84,
      rotation: 90,
    });
    expect(placeOf(first, "mine")).toMatchObject({ x: 210, y: 294 });
    expect(byId(partsOf(first, "a"))).toEqual(byId(partsOf(nineBySix, "a")));
  });

  test("four turns give the first state again", () => {
    const last = ([180, 270, 0] as const).reduce(
      (plan, rotation) => run(plan, turn(rotation)).plan,
      first,
    );
    expect(last.project).toEqual(nineBySix.project);
  });

  test("a pinned part does not turn alone until the user releases it", () => {
    const alone = {
      kind: "rotatePart",
      placedPartId: placedPartId("pinned"),
      rotation: 90,
    } as const;
    expect(refusalOf(nineBySix, alone)).toMatchObject({
      reason: "fixed-position",
    });
    const released = run(nineBySix, {
      kind: "setPartPinned",
      placedPartId: placedPartId("pinned"),
      pinned: false,
    }).plan;
    expect(placeOf(run(released, alone).plan, "pinned")).toMatchObject({
      x: 42,
      y: 84,
      rotation: 90,
    });
  });

  test("is refused when the base goes outside the space", () => {
    const small = run(nineBySix, {
      kind: "resizeSpace",
      spaceId: A,
      size: size(400, 300),
    }).plan;
    expect(refusalOf(small, turn(90))).toEqual({
      ok: false,
      reason: "grid-outside-space",
      layoutGridId: gridOf(small).id,
    });
  });
});

describe("a slide of a base", () => {
  const loose = run(nineBySix, {
    kind: "addPart",
    spaceId: A,
    part: customPart(20, 20),
    position: at(200, 350),
  }).plan;
  const slide = (x: number, y: number): PlanCommand => ({
    kind: "slideGrid",
    ...targetOf(loose),
    by: at(x, y),
  });
  const { plan, effects } = run(loose, slide(20, 15));

  test("moves all parts on it, and no loose part", () => {
    expect(cellsIn(plan, "a")).toEqual([[rectMm(20, 15, 378, 252)]]);
    expect(placeOf(plan, "pinned")).toMatchObject({ x: 62, y: 99 });
    expect(byId(partsOf(plan, "a"))).toEqual(byId(partsOf(loose, "a")));
    expect(effects.spaceEffects).toMatchObject([
      { placedPartsMoved: partsOf(loose, "a").length - 1 },
    ]);
  });

  test("undo gives the first state again", () => {
    const back = undo(plan, VIEW);
    expect(back.ok && back.plan.project).toEqual(loose.project);
  });

  test("a copy of the layout has its own grid, and it slides alone", () => {
    const two = run(plan, {
      kind: "addSpace",
      name: "Second",
      spaceKind: "drawer",
      spaceType: {
        kind: "existing",
        spaceTypeId: spaceOf(plan, "a").spaceTypeId,
      },
    }).plan;
    const second = two.project.spaces[1].id;
    const copied = run(two, {
      kind: "copyLayout",
      fromSpaceId: A,
      toSpaceIds: [second],
    }).plan;
    expect(cellsIn(copied, second)).toEqual(cellsIn(copied, "a"));
    const moved = run(copied, {
      kind: "slideGrid",
      spaceId: second,
      layoutGridId: gridOf(copied, second).id,
      by: at(-20, -15),
    }).plan;
    expect(cellsIn(moved, second)).toEqual([[rectMm(0, 0, 378, 252)]]);
    expect(spaceOf(moved, "a")).toEqual(spaceOf(copied, "a"));
  });

  test("stops at the edge of the space and at a blocked zone", () => {
    expect(refusalOf(loose, slide(23, 0))).toMatchObject({
      reason: "grid-outside-space",
    });
    const id = zoneId("rail");
    const blocked: Plan = {
      ...loose,
      project: {
        ...loose.project,
        spaces: loose.project.spaces.map((space) => ({
          ...space,
          zones: [{ id, name: "Rail", outline: rectMm(0, 260, 400, 10) }],
        })),
        rules: [
          ...loose.project.rules,
          rule(
            "rail",
            { kind: "maxHeight", maxHeight: mmToUm(0) },
            zoneScope(A, id),
          ),
        ],
      },
    };
    expect(refusalOf(blocked, slide(0, 9))).toEqual({
      ok: false,
      reason: "grid-in-blocked-zone",
      zoneIds: [id],
    });
    expect(run(blocked, slide(0, 8)).ok).toBe(true);
  });

  test("a released grid of fill goes back to its corner", () => {
    const slack = run(start, {
      kind: "resizeSpace",
      spaceId: A,
      size: size(140, 90),
    }).plan;
    const target = targetOf(slack);
    const moved = run(slack, { kind: "slideGrid", ...target, by: at(10, 5) });
    const { plan: free } = run(moved.plan, { kind: "releaseGrid", ...target });
    expect(cellsIn(free, "a")).toEqual(cellsIn(slack, "a"));
    expect(gridOf(free)).toEqual(gridOf(slack));
  });
});

describe("where a part of the user sits", () => {
  const schaller = filled(
    chest([drawer("a"), drawer("b")], [rule("systems", systems("schaller"))]),
  );

  test("a part without a grid gets one with a base at its place", () => {
    const { plan } = run(schaller, {
      kind: "addPart",
      spaceId: B,
      part: part("gridfinity-1x1x1"),
      position: at(30, 20),
    });
    expect(cellsIn(plan, "b")).toEqual([[rectMm(30, 20, 42, 42)]]);
    expect(gridOf(plan, "b").base?.partId).toBe(THIN);
    const [mine] = partsOf(plan, "b").filter((item) => item.origin === "user");
    // The grid is there because of the part, so it moves with the part.
    const moved = run(plan, {
      kind: "movePart",
      placedPartId: mine.id,
      position: at(33, 20),
    }).plan;
    expect(cellsIn(moved, "b")).toEqual([[rectMm(33, 20, 42, 42)]]);
    // A second part goes to the cells of the first.
    const second = run(moved, {
      kind: "addPart",
      spaceId: B,
      part: part("gridfinity-1x1x1"),
      position: at(80, 25),
    }).plan;
    expect(cellsIn(second, "b").flat()).toEqual([
      rectMm(33, 20, 42, 42),
      rectMm(75, 20, 42, 42),
    ]);
  });

  test("a container of the user can have a size in cells and a clearance", () => {
    const box = {
      ...customPart(60, 30),
      clearancePerSide: mmToUm(1),
      cells: { x: 2, y: 1 },
    };
    const { plan } = run(start, {
      kind: "addPart",
      spaceId: A,
      part: box,
      position: at(40, 40),
    });
    const mine = partsOf(plan, "a").find((item) => item.kind === "custom");
    expect(mine).toMatchObject({ ...box, mount: { kind: "base" } });
    expect(placeOf(plan, mine?.id ?? "")).toMatchObject({
      x: 42,
      y: 42,
      width: 84,
      depth: 42,
    });
  });

  test("a loose bin in place of a bin on a base stays at its place", () => {
    const [{ id }] = partsOf(start, "a");
    const { plan } = run(start, {
      kind: "swapPart",
      placedPartId: id,
      part: part("schaller-1x1x2"),
    });
    expect(partOf(plan, id).mount).toEqual({
      kind: "loose",
      position: at(placeOf(start, id).x, placeOf(start, id).y),
    });
  });
});
