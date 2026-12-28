import { describe, expect, test } from "bun:test";
import {
  areaId,
  groupId,
  obstructionId,
  surfaceId,
  surfaceShapeId,
} from "@storagemaxxing/domain/Ids";
import { groupScope, surfaceScope } from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import {
  A,
  at,
  atLeast,
  autoBoxes,
  B,
  box,
  boxesOf,
  boxOf,
  C,
  chest,
  CHEST,
  context,
  drawer,
  filled,
  planOf,
  rectMm,
  rule,
  run,
  SHAPE,
  size,
  surfaceOf,
  systems,
  VIEW,
} from "./fixtures";

describe("add a surface", () => {
  test("adds a filled drawer with a shape that it shares", () => {
    const { plan, effects } = run(filled(), {
      kind: "addSurface",
      name: "Drawer 3",
      surfaceKind: "drawer",
      groupId: CHEST,
      shape: { kind: "existing", shapeId: SHAPE },
    });
    const added = plan.project.surfaces[2];
    expect(added).toMatchObject({
      name: "Drawer 3",
      kind: "drawer",
      groupId: CHEST,
      shapeId: SHAPE,
      obstructions: [],
    });
    expect(added.areas.map((area) => area.outline)).toEqual([
      rectMm(0, 0, 126, 84),
    ]);
    expect(added.layout.placements.length).toBeGreaterThan(0);
    expect(plan.project.surfaceShapes).toHaveLength(1);
    expect(effects.surfaceEffects).toEqual([
      {
        surfaceId: added.id,
        change: "added",
        placementsAdded: added.layout.placements.length,
        placementsRemoved: 0,
        placementsMoved: 0,
        gapAreaChanged: true,
      },
    ]);
  });

  test("adds a counter with a new shape and no group", () => {
    const { plan } = run(filled(), {
      kind: "addSurface",
      name: "Counter",
      surfaceKind: "counter",
      shape: { kind: "new", size: size(84, 42, 100) },
    });
    const added = plan.project.surfaces[2];
    const shape = plan.project.surfaceShapes[1];
    expect(added).not.toHaveProperty("groupId");
    expect(added.shapeId).toBe(shape.id);
    expect(shape).toMatchObject({
      outline: rectMm(0, 0, 84, 42),
      usableHeight: mmToUm(100),
    });
  });

  test.each([
    [
      { groupId: groupId("gone") },
      { reason: "unknown-target", entity: "group", id: "gone" },
    ],
    [
      {
        shape: { kind: "existing" as const, shapeId: surfaceShapeId("gone") },
      },
      { reason: "unknown-target", entity: "surfaceShape", id: "gone" },
    ],
  ])("refuses an unknown reference", (change, expected) => {
    const result = applyCommand(
      filled(),
      {
        kind: "addSurface",
        name: "X",
        surfaceKind: "drawer",
        shape: { kind: "existing", shapeId: SHAPE },
        ...change,
      },
      context(0),
    );
    expect(result).toEqual<unknown>({ ok: false, ...expected });
  });
});

describe("resize", () => {
  test("a surface that shares its shape gets its own shape", () => {
    const start = filled();
    const { plan, effects } = run(start, {
      kind: "resizeSurface",
      surfaceId: A,
      size: size(210, 84),
    });
    expect(plan.project.surfaceShapes).toHaveLength(2);
    expect(surfaceOf(plan, "a").shapeId).not.toBe(SHAPE);
    expect(surfaceOf(plan, "a").areas[0].outline).toEqual(
      rectMm(0, 0, 210, 84),
    );
    expect(surfaceOf(plan, "a").layout.gridInstallations[0].extent).toEqual(
      rectMm(0, 0, 210, 84),
    );
    expect(surfaceOf(plan, "b")).toEqual(surfaceOf(start, "b"));
    expect(effects.surfaceEffects).toMatchObject([
      { surfaceId: A, change: "resized", gapAreaChanged: true },
    ]);
  });

  test("a surface with its own shape keeps the shape ID", () => {
    const { plan } = run(filled(chest([drawer("a")])), {
      kind: "resizeSurface",
      surfaceId: A,
      size: size(84, 84),
    });
    expect(plan.project.surfaceShapes.map((shape) => shape.id)).toEqual([
      SHAPE,
    ]);
  });

  test("a shared shape changes all its surfaces", () => {
    const { plan, effects } = run(filled(), {
      kind: "resizeShape",
      shapeId: SHAPE,
      size: size(84, 126, 20),
    });
    expect(plan.project.surfaceShapes[0].usableHeight).toBe(mmToUm(20));
    expect(plan.project.surfaces.map((s) => s.areas[0].outline)).toEqual([
      rectMm(0, 0, 84, 126),
      rectMm(0, 0, 84, 126),
    ]);
    expect(effects.surfaceEffects.map((effect) => effect.change)).toEqual([
      "resized",
      "resized",
    ]);
  });

  test("a box of the user stays outside the smaller surface", () => {
    const start = filled(
      chest([drawer("a", [box("mine", "gridfinity-1x1x1", 84, 0)])]),
    );
    const { plan, effects } = run(start, {
      kind: "resizeSurface",
      surfaceId: A,
      size: size(84, 84),
    });
    expect(boxOf(plan, "mine")).toEqual(boxOf(start, "mine"));
    expect(effects.constraintEffects).toContainEqual({
      status: "conflict",
      reason: "outside-surface",
      target: { kind: "placement", placementId: boxOf(plan, "mine").id },
      surfaceId: A,
      placementIds: [boxOf(plan, "mine").id],
    });
  });

  const areas = [
    { id: areaId("left"), name: "Left", outline: rectMm(0, 0, 42, 84) },
    { id: areaId("top"), name: "Top", outline: rectMm(42, 0, 84, 42) },
    { id: areaId("low"), name: "Low", outline: rectMm(42, 42, 84, 42) },
  ];
  const divided = filled(chest([drawer("a", [], { areas })]));

  test.each([
    [
      "extends",
      size(200, 100),
      [rectMm(0, 0, 42, 100), rectMm(42, 0, 158, 42), rectMm(42, 42, 158, 58)],
    ],
    [
      "cuts",
      size(60, 50),
      [rectMm(0, 0, 42, 50), rectMm(42, 0, 18, 42), rectMm(42, 42, 18, 8)],
    ],
  ])("%s the areas at the edge", (_, next, outlines) => {
    const { plan } = run(divided, {
      kind: "resizeSurface",
      surfaceId: A,
      size: next,
    });
    expect(surfaceOf(plan, "a").areas.map((area) => area.outline)).toEqual(
      outlines,
    );
  });

  test("refuses a size that has no space for an area", () => {
    expect(
      applyCommand(
        divided,
        { kind: "resizeSurface", surfaceId: A, size: size(42, 84) },
        context(0),
      ),
    ).toEqual({
      ok: false,
      reason: "area-would-disappear",
      surfaceId: A,
      areaIds: [areaId("top"), areaId("low")],
    });
  });

  test.each([
    { kind: "resizeSurface", surfaceId: A, size: size(126, 84) } as const,
    { kind: "resizeShape", shapeId: SHAPE, size: size(126, 84) } as const,
  ])("the same size is not a change ($kind)", (command) => {
    expect(applyCommand(filled(), command, context(0))).toEqual({
      ok: false,
      reason: "no-change",
    });
  });
});

describe("rename and remove a surface", () => {
  test("a new name does not refill", () => {
    const project = chest();
    const { plan, effects } = run(planOf(project), {
      kind: "renameSurface",
      surfaceId: A,
      name: "Screws",
    });
    expect(surfaceOf(plan, "a")).toEqual({
      ...project.surfaces[0],
      name: "Screws",
    });
    expect(effects).toEqual({
      surfaceEffects: [
        {
          surfaceId: A,
          change: "changed",
          placementsAdded: 0,
          placementsRemoved: 0,
          placementsMoved: 0,
          gapAreaChanged: false,
        },
      ],
      constraintEffects: [],
    });
  });

  test("removes its rules and a shape that no surface uses", () => {
    const start = filled(
      chest(
        [drawer("a"), drawer("b")],
        [
          rule("systems", systems("gridfinity")),
          rule("surface", systems("gridfinity"), surfaceScope(A)),
          rule("area", systems("gridfinity"), {
            kind: "area",
            surfaceId: A,
            areaId: areaId("all"),
          }),
        ],
      ),
    );
    const first = run(start, { kind: "removeSurface", surfaceId: A });
    expect(first.plan.project.surfaces.map((s) => s.id)).toEqual([B]);
    expect(first.plan.project.constraints).toHaveLength(1);
    expect(first.plan.project.surfaceShapes).toHaveLength(1);
    expect(first.effects.surfaceEffects).toMatchObject([
      {
        surfaceId: A,
        change: "removed",
        placementsRemoved: boxesOf(start, "a").length,
      },
    ]);
    const second = run(first.plan, { kind: "removeSurface", surfaceId: B });
    expect(second.plan.project.surfaceShapes).toEqual([]);
  });

  test("gives its count to the other surfaces of the rule", () => {
    const start = filled(
      chest(
        [drawer("a"), drawer("b")],
        [
          rule("systems", systems("gridfinity")),
          rule("keep", atLeast(2, "gridfinity-3x1x2")),
        ],
      ),
    );
    const counted = (id: string, plan = start) =>
      boxesOf(plan, id).filter(
        (item) => item.kind === "catalog" && item.partId === "gridfinity-3x1x2",
      ).length;
    expect([counted("a"), counted("b")]).toEqual([2, 0]);
    const { plan } = run(start, { kind: "removeSurface", surfaceId: A });
    expect(counted("b", plan)).toBe(2);
  });

  test("refuses an unknown surface", () => {
    expect(
      applyCommand(
        filled(),
        { kind: "removeSurface", surfaceId: surfaceId("gone") },
        context(0),
      ),
    ).toEqual({
      ok: false,
      reason: "unknown-target",
      entity: "surface",
      id: "gone",
    });
  });
});

describe("groups", () => {
  test("adds and renames a group", () => {
    const added = run(filled(), { kind: "addGroup", name: "Kitchen" });
    const group = added.plan.project.groups[1];
    expect(group.name).toBe("Kitchen");
    expect(added.effects).toEqual({
      surfaceEffects: [],
      constraintEffects: [],
    });
    const renamed = run(added.plan, {
      kind: "renameGroup",
      groupId: group.id,
      name: "Pantry",
    });
    expect(renamed.plan.project.groups[1]).toEqual({
      ...group,
      name: "Pantry",
    });
  });

  const start = filled(
    chest(
      [drawer("a"), drawer("b")],
      [rule("systems", systems("gridfinity"), groupScope(CHEST))],
    ),
  );

  test("a removed group leaves its surfaces and takes its rules", () => {
    const { plan } = run(start, { kind: "removeGroup", groupId: CHEST });
    expect(plan.project.groups).toEqual([]);
    expect(plan.project.constraints).toEqual([]);
    expect(plan.project.surfaces.map((surface) => surface.id)).toEqual([A, B]);
    expect(plan.project.surfaces[0]).not.toHaveProperty("groupId");
    // Without the Gridfinity rule, the other systems fill the drawers.
    expect(boxesOf(plan, "a")).not.toEqual(boxesOf(start, "a"));
  });

  test("a surface leaves its group and comes back", () => {
    const left = run(start, {
      kind: "setSurfaceGroup",
      surfaceId: A,
      groupId: null,
    });
    expect(surfaceOf(left.plan, "a")).not.toHaveProperty("groupId");
    expect(boxesOf(left.plan, "a")).not.toEqual(boxesOf(start, "a"));
    expect(surfaceOf(left.plan, "b")).toEqual(surfaceOf(start, "b"));

    const back = run(left.plan, {
      kind: "setSurfaceGroup",
      surfaceId: A,
      groupId: CHEST,
    });
    expect(surfaceOf(back.plan, "a").groupId).toBe(CHEST);
    expect(
      boxesOf(back.plan, "a").every(
        (item) =>
          item.kind === "catalog" && item.partId.startsWith("gridfinity"),
      ),
    ).toBe(true);

    const undone = undo(back.plan, VIEW);
    expect(undone.ok && surfaceOf(undone.plan, "a")).not.toHaveProperty(
      "groupId",
    );
  });

  test("refuses an unknown group", () => {
    expect(
      applyCommand(
        start,
        { kind: "setSurfaceGroup", surfaceId: A, groupId: groupId("gone") },
        context(0),
      ),
    ).toEqual({
      ok: false,
      reason: "unknown-target",
      entity: "group",
      id: "gone",
    });
  });
});

describe("obstructions", () => {
  const added = run(filled(), {
    kind: "addObstruction",
    surfaceId: A,
    name: "Slide",
    position: at(0, 0),
    width: mmToUm(42),
    depth: mmToUm(84),
  });
  const [slide] = surfaceOf(added.plan, "a").obstructions;
  const covered = (x: number, plan = added.plan) =>
    boxesOf(plan, "a").some((item) => item.position.x < mmToUm(x));

  test("keeps new boxes out of the region", () => {
    expect(slide).toEqual({
      id: slide.id,
      name: "Slide",
      outline: rectMm(0, 0, 42, 84),
    });
    expect(covered(42)).toBe(false);
    expect(surfaceOf(added.plan, "b")).toEqual(surfaceOf(filled(), "b"));
  });

  test("moves", () => {
    const { plan } = run(added.plan, {
      kind: "moveObstruction",
      surfaceId: A,
      obstructionId: slide.id,
      position: at(84, 0),
    });
    expect(surfaceOf(plan, "a").obstructions[0].outline).toEqual(
      rectMm(84, 0, 42, 84),
    );
    expect(covered(42, plan)).toBe(true);
  });

  test("changes its size and its height limit", () => {
    const limited = run(added.plan, {
      kind: "resizeObstruction",
      surfaceId: A,
      obstructionId: slide.id,
      width: mmToUm(84),
      depth: mmToUm(84),
      maxAllowedHeight: mmToUm(10),
    });
    expect(surfaceOf(limited.plan, "a").obstructions[0]).toEqual({
      ...slide,
      outline: rectMm(0, 0, 84, 84),
      maxAllowedHeight: mmToUm(10),
    });
    expect(covered(42, limited.plan)).toBe(true);
    const blocked = run(limited.plan, {
      kind: "resizeObstruction",
      surfaceId: A,
      obstructionId: slide.id,
      width: mmToUm(42),
      depth: mmToUm(84),
      maxAllowedHeight: null,
    });
    expect(surfaceOf(blocked.plan, "a").obstructions).toEqual([slide]);
  });

  test("is removed", () => {
    const { plan } = run(added.plan, {
      kind: "removeObstruction",
      surfaceId: A,
      obstructionId: slide.id,
    });
    expect(surfaceOf(plan, "a").obstructions).toEqual([]);
    expect(covered(42, plan)).toBe(true);
  });

  test("a box of the user stays and is reported", () => {
    const start = filled(
      chest([drawer("a", [box("mine", "gridfinity-1x1x1", 0, 0)])]),
    );
    const { plan, effects } = run(start, {
      kind: "addObstruction",
      surfaceId: A,
      name: "Slide",
      position: at(0, 0),
      width: mmToUm(10),
      depth: mmToUm(10),
    });
    expect(boxOf(plan, "mine")).toEqual(boxOf(start, "mine"));
    expect(effects.constraintEffects).toContainEqual(
      expect.objectContaining({ status: "conflict", reason: "obstructed" }),
    );
  });

  test("refuses an unknown obstruction", () => {
    expect(
      applyCommand(
        filled(),
        {
          kind: "removeObstruction",
          surfaceId: A,
          obstructionId: obstructionId("gone"),
        },
        context(0),
      ),
    ).toEqual({
      ok: false,
      reason: "unknown-target",
      entity: "obstruction",
      id: "gone",
    });
  });
});

describe("copy a layout", () => {
  const source = filled(
    chest([
      drawer("a", [
        { ...box("one", "gridfinity-1x1x1", 0, 0), label: "M3" },
        box("two", "gridfinity-1x1x1", 42, 0),
      ]),
      drawer("b", [box("old", "gridfinity-3x2x1", 0, 0)]),
      drawer("c"),
    ]),
  );
  const start = run(source, {
    kind: "keepBoxesTogether",
    placementIds: [boxOf(source, "one").id, boxOf(source, "two").id],
  }).plan;
  const { plan, effects } = run(start, {
    kind: "copyLayout",
    fromSurfaceId: A,
    toSurfaceIds: [B, C],
  });
  const looks = (id: string, from = plan) =>
    boxesOf(from, id).map((item) => ({
      ...item,
      id: "",
      origin: "",
      constraints: { ...item.constraints, keepTogether: undefined },
    }));

  test("puts each box and grid of the source on each target", () => {
    expect(looks("b")).toEqual(looks("a"));
    expect(looks("c")).toEqual(looks("a"));
    expect(
      surfaceOf(plan, "b").layout.gridInstallations.map((g) => g.extent),
    ).toEqual(
      surfaceOf(plan, "a").layout.gridInstallations.map((g) => g.extent),
    );
    expect(surfaceOf(plan, "a")).toEqual(surfaceOf(start, "a"));
    expect(effects.constraintEffects.map((e) => e.status)).not.toContain(
      "conflict",
    );
  });

  test("gives new IDs to boxes and keep-together groups", () => {
    const all = ["a", "b", "c"].flatMap((id) => boxesOf(plan, id));
    expect(new Set(all.map((item) => item.id)).size).toBe(all.length);
    const groups = ["a", "b", "c"].map((id) => [
      ...new Set(
        boxesOf(plan, id).flatMap(
          (item) => item.constraints.keepTogether?.groupId ?? [],
        ),
      ),
    ]);
    expect(groups.map((ids) => ids.length)).toEqual([1, 1, 1]);
    expect(new Set(groups.flat()).size).toBe(3);
  });

  test("survives a refill", () => {
    const again = applyCommand(
      plan,
      { kind: "refill", scope: { kind: "surface", surfaceId: B } },
      context(50),
    );
    expect(again).toEqual({ ok: false, reason: "no-change" });
  });

  test("keeps the positions on a smaller surface and reports conflicts", () => {
    const small = run(start, {
      kind: "resizeSurface",
      surfaceId: B,
      size: size(42, 84),
    }).plan;
    const copied = run(small, {
      kind: "copyLayout",
      fromSurfaceId: A,
      toSurfaceIds: [B],
    });
    expect(looks("b", copied.plan)).toEqual(looks("a", copied.plan));
    expect(copied.effects.constraintEffects).toContainEqual(
      expect.objectContaining({ reason: "outside-surface", surfaceId: B }),
    );
  });

  test("keeps a grid that does not start at the corner of an area", () => {
    const areas = [
      { id: areaId("left"), name: "Left", outline: rectMm(0, 0, 50, 84) },
      { id: areaId("right"), name: "Right", outline: rectMm(50, 0, 76, 84) },
    ];
    const from = filled(chest([drawer("a", [], { areas }), drawer("b")]));
    const copied = run(from, {
      kind: "copyLayout",
      fromSurfaceId: A,
      toSurfaceIds: [B],
    }).plan;
    const corners = (id: string) =>
      surfaceOf(copied, id).layout.gridInstallations.map(
        (grid) => grid.extent.x,
      );
    expect(corners("a").toSorted()).toEqual([mmToUm(0), mmToUm(50)]);
    expect(corners("b").toSorted()).toEqual(corners("a").toSorted());
  });

  test("refuses to copy a surface to itself", () => {
    expect(
      applyCommand(
        start,
        { kind: "copyLayout", fromSurfaceId: A, toSurfaceIds: [B, A] },
        context(9),
      ),
    ).toEqual({ ok: false, reason: "copy-to-itself", surfaceId: A });
  });
});

test("fill adds boxes to the fixtures", () => {
  expect(autoBoxes(filled(), "a").length).toBeGreaterThan(0);
});
