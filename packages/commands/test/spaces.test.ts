import { describe, expect, test } from "bun:test";
import {
  groupId,
  spaceId,
  spaceTypeId,
  zoneId,
} from "@storagemaxxing/domain/Ids";
import {
  groupScope,
  spaceScope,
  zoneScope,
} from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { undo } from "../src/navigateHistory";
import {
  A,
  atLeast,
  autoParts,
  B,
  placed,
  partsOf,
  partOf,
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
  SPACE_TYPE,
  size,
  spaceOf,
  systems,
  VIEW,
  cellsIn,
  placeOf,
} from "./fixtures";

describe("add a space", () => {
  test("adds a filled drawer with a space type that it shares", () => {
    const { plan, effects } = run(filled(), {
      kind: "addSpace",
      name: "Drawer 3",
      spaceKind: "drawer",
      groupId: CHEST,
      spaceType: { kind: "existing", spaceTypeId: SPACE_TYPE },
    });
    const added = plan.project.spaces[2];
    expect(added).toMatchObject({
      name: "Drawer 3",
      kind: "drawer",
      groupId: CHEST,
      spaceTypeId: SPACE_TYPE,
      zones: [],
    });
    expect(added.layout.placedParts.length).toBeGreaterThan(0);
    expect(plan.project.spaceTypes).toHaveLength(1);
    expect(effects.spaceEffects).toEqual([
      {
        spaceId: added.id,
        change: "added",
        placedPartsAdded: added.layout.placedParts.length,
        placedPartsRemoved: 0,
        placedPartsMoved: 0,
        gapAreaChanged: true,
      },
    ]);
  });

  test("adds a counter with a new space type and no group", () => {
    const { plan } = run(filled(), {
      kind: "addSpace",
      name: "Counter",
      spaceKind: "counter",
      spaceType: { kind: "new", size: size(84, 42, 100) },
    });
    const added = plan.project.spaces[2];
    const spaceType = plan.project.spaceTypes[1];
    expect(added).not.toHaveProperty("groupId");
    expect(added.spaceTypeId).toBe(spaceType.id);
    expect(spaceType).toMatchObject({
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
        spaceType: {
          kind: "existing" as const,
          spaceTypeId: spaceTypeId("gone"),
        },
      },
      { reason: "unknown-target", entity: "spaceType", id: "gone" },
    ],
  ])("refuses an unknown reference", (change, expected) => {
    const result = applyCommand(
      filled(),
      {
        kind: "addSpace",
        name: "X",
        spaceKind: "drawer",
        spaceType: { kind: "existing", spaceTypeId: SPACE_TYPE },
        ...change,
      },
      context(0),
    );
    expect(result).toEqual<unknown>({ ok: false, ...expected });
  });
});

describe("resize", () => {
  test("a space that shares its space type gets its own space type", () => {
    const start = filled();
    const { plan, effects } = run(start, {
      kind: "resizeSpace",
      spaceId: A,
      size: size(210, 84),
    });
    expect(plan.project.spaceTypes).toHaveLength(2);
    expect(spaceOf(plan, "a").spaceTypeId).not.toBe(SPACE_TYPE);
    const { outline } = plan.project.spaceTypes[1];
    expect(outline).toEqual(rectMm(0, 0, 210, 84));
    expect(cellsIn(plan, "a")).toEqual([[rectMm(0, 0, 210, 84)]]);
    expect(spaceOf(plan, "b")).toEqual(spaceOf(start, "b"));
    expect(effects.spaceEffects).toMatchObject([
      { spaceId: A, change: "resized", gapAreaChanged: true },
    ]);
  });

  test("a space with its own space type keeps the space type ID", () => {
    const { plan } = run(filled(chest([drawer("a")])), {
      kind: "resizeSpace",
      spaceId: A,
      size: size(84, 84),
    });
    expect(plan.project.spaceTypes.map((spaceType) => spaceType.id)).toEqual([
      SPACE_TYPE,
    ]);
  });

  test("a shared space type changes all its spaces", () => {
    const { plan, effects } = run(filled(), {
      kind: "resizeSpaceType",
      spaceTypeId: SPACE_TYPE,
      size: size(84, 126, 20),
    });
    expect(plan.project.spaceTypes[0].usableHeight).toBe(mmToUm(20));
    expect(plan.project.spaceTypes[0].outline).toEqual(rectMm(0, 0, 84, 126));
    expect(effects.spaceEffects.map((effect) => effect.change)).toEqual([
      "resized",
      "resized",
    ]);
  });

  test("a part of the user stays outside the smaller space", () => {
    const start = filled(
      chest([drawer("a", [placed("mine", "gridfinity-1x1x1", 84, 0)])]),
    );
    const { plan, effects } = run(start, {
      kind: "resizeSpace",
      spaceId: A,
      size: size(84, 84),
    });
    expect(partOf(plan, "mine")).toEqual(partOf(start, "mine"));
    expect(effects.constraintEffects).toContainEqual({
      status: "conflict",
      reason: "outside-space",
      target: { kind: "placedPart", placedPartId: partOf(plan, "mine").id },
      spaceId: A,
      placedPartIds: [partOf(plan, "mine").id],
    });
  });

  const zones = [
    { id: zoneId("left"), name: "Left", outline: rectMm(0, 0, 42, 84) },
    { id: zoneId("top"), name: "Top", outline: rectMm(42, 0, 84, 42) },
    { id: zoneId("low"), name: "Low", outline: rectMm(42, 42, 84, 42) },
  ];
  const divided = filled(chest([drawer("a", [], { zones })]));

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
  ])("%s the zones at the edge", (_, next, outlines) => {
    const { plan } = run(divided, {
      kind: "resizeSpace",
      spaceId: A,
      size: next,
    });
    expect(spaceOf(plan, "a").zones.map((zone) => zone.outline)).toEqual(
      outlines,
    );
  });

  test("refuses a size that has no space for a zone", () => {
    expect(
      applyCommand(
        divided,
        { kind: "resizeSpace", spaceId: A, size: size(42, 84) },
        context(0),
      ),
    ).toEqual({
      ok: false,
      reason: "zone-would-disappear",
      spaceId: A,
      zoneIds: [zoneId("top"), zoneId("low")],
    });
  });

  test("a zone with a height limit keeps its place, and is reported", () => {
    const rail = {
      id: zoneId("rail"),
      name: "Rail",
      outline: rectMm(84, 0, 42, 84),
    };
    const start = filled(
      chest(
        [drawer("a", [], { zones: [...zones, rail] })],
        [
          rule("systems", systems("gridfinity")),
          rule(
            "rail",
            { kind: "maxHeight", maxHeight: mmToUm(10) },
            zoneScope(A, rail.id),
          ),
        ],
      ),
    );
    const resize = (width: number) =>
      run(start, { kind: "resizeSpace", spaceId: A, size: size(width, 84) });
    const larger = resize(210);
    expect(spaceOf(larger.plan, "a").zones[1].outline).toEqual(
      rectMm(42, 0, 168, 42),
    );
    expect(spaceOf(larger.plan, "a").zones[3]).toEqual(rail);
    const smaller = resize(100);
    expect(spaceOf(smaller.plan, "a").zones[3]).toEqual(rail);
    expect(smaller.effects.constraintEffects).toContainEqual({
      status: "conflict",
      reason: "outside-space",
      target: { kind: "zone", spaceId: A, zoneId: rail.id },
      spaceId: A,
      placedPartIds: [],
      outline: rail.outline,
    });
    expect(larger.effects.constraintEffects).not.toContainEqual(
      expect.objectContaining({ reason: "outside-space" }),
    );
  });

  test.each([
    { kind: "resizeSpace", spaceId: A, size: size(126, 84) } as const,
    {
      kind: "resizeSpaceType",
      spaceTypeId: SPACE_TYPE,
      size: size(126, 84),
    } as const,
  ])("the same size is not a change ($kind)", (command) => {
    expect(applyCommand(filled(), command, context(0))).toEqual({
      ok: false,
      reason: "no-change",
    });
  });
});

describe("rename and remove a space", () => {
  test("a new name does not refill", () => {
    const project = chest();
    const { plan, effects } = run(planOf(project), {
      kind: "renameSpace",
      spaceId: A,
      name: "Screws",
    });
    expect(spaceOf(plan, "a")).toEqual({
      ...project.spaces[0],
      name: "Screws",
    });
    expect(effects).toEqual({
      spaceEffects: [
        {
          spaceId: A,
          change: "changed",
          placedPartsAdded: 0,
          placedPartsRemoved: 0,
          placedPartsMoved: 0,
          gapAreaChanged: false,
        },
      ],
      constraintEffects: [],
    });
  });

  test("removes its rules and a space type that no space uses", () => {
    const start = filled(
      chest(
        [
          drawer("a", [], {
            zones: [
              {
                id: zoneId("all"),
                name: "All",
                outline: rectMm(0, 0, 126, 84),
              },
            ],
          }),
          drawer("b"),
        ],
        [
          rule("systems", systems("gridfinity")),
          rule("space", systems("gridfinity"), spaceScope(A)),
          rule("zone", systems("gridfinity"), {
            kind: "zone",
            spaceId: A,
            zoneId: zoneId("all"),
          }),
        ],
      ),
    );
    const first = run(start, { kind: "removeSpace", spaceId: A });
    expect(first.plan.project.spaces.map((s) => s.id)).toEqual([B]);
    expect(first.plan.project.rules).toHaveLength(1);
    expect(first.plan.project.spaceTypes).toHaveLength(1);
    expect(first.effects.spaceEffects).toMatchObject([
      {
        spaceId: A,
        change: "removed",
        placedPartsRemoved: partsOf(start, "a").length,
      },
    ]);
    const second = run(first.plan, { kind: "removeSpace", spaceId: B });
    expect(second.plan.project.spaceTypes).toEqual([]);
  });

  test("gives its count to the other spaces of the rule", () => {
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
      partsOf(plan, id).filter(
        (item) => item.kind === "catalog" && item.partId === "gridfinity-3x1x2",
      ).length;
    expect([counted("a"), counted("b")]).toEqual([2, 0]);
    const { plan } = run(start, { kind: "removeSpace", spaceId: A });
    expect(counted("b", plan)).toBe(2);
  });

  test("refuses an unknown space", () => {
    expect(
      applyCommand(
        filled(),
        { kind: "removeSpace", spaceId: spaceId("gone") },
        context(0),
      ),
    ).toEqual({
      ok: false,
      reason: "unknown-target",
      entity: "space",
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
      spaceEffects: [],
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

  test("a removed group leaves its spaces and takes its rules", () => {
    const { plan } = run(start, { kind: "removeGroup", groupId: CHEST });
    expect(plan.project.groups).toEqual([]);
    expect(plan.project.rules).toEqual([]);
    expect(plan.project.spaces.map((space) => space.id)).toEqual([A, B]);
    expect(plan.project.spaces[0]).not.toHaveProperty("groupId");
    // Without the Gridfinity rule, the other systems fill the drawers.
    expect(partsOf(plan, "a")).not.toEqual(partsOf(start, "a"));
  });

  test("a space leaves its group and comes back", () => {
    const left = run(start, {
      kind: "setSpaceGroup",
      spaceId: A,
      groupId: null,
    });
    expect(spaceOf(left.plan, "a")).not.toHaveProperty("groupId");
    expect(partsOf(left.plan, "a")).not.toEqual(partsOf(start, "a"));
    expect(spaceOf(left.plan, "b")).toEqual(spaceOf(start, "b"));

    const back = run(left.plan, {
      kind: "setSpaceGroup",
      spaceId: A,
      groupId: CHEST,
    });
    expect(spaceOf(back.plan, "a").groupId).toBe(CHEST);
    expect(
      partsOf(back.plan, "a").every(
        (item) =>
          item.kind === "catalog" && item.partId.startsWith("gridfinity"),
      ),
    ).toBe(true);

    const undone = undo(back.plan, VIEW);
    expect(undone.ok && spaceOf(undone.plan, "a")).not.toHaveProperty(
      "groupId",
    );
  });

  test("refuses an unknown group", () => {
    expect(
      applyCommand(
        start,
        { kind: "setSpaceGroup", spaceId: A, groupId: groupId("gone") },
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

describe("copy a layout", () => {
  const source = filled(
    chest([
      drawer("a", [
        { ...placed("one", "gridfinity-1x1x1", 0, 0), label: "M3" },
        placed("two", "gridfinity-1x1x1", 42, 0),
      ]),
      drawer("b", [placed("old", "gridfinity-3x2x1", 0, 0)]),
      drawer("c"),
    ]),
  );
  const start = run(source, {
    kind: "keepPartsTogether",
    placedPartIds: [partOf(source, "one").id, partOf(source, "two").id],
  }).plan;
  const { plan, effects } = run(start, {
    kind: "copyLayout",
    fromSpaceId: A,
    toSpaceIds: [B, C],
  });
  const looks = (id: string, from = plan) =>
    partsOf(from, id).map((item) => ({
      ...item,
      id: "",
      origin: "",
      mount: placeOf(from, item.id),
      settings: { ...item.settings, keepTogether: undefined },
    }));

  test("puts each part and grid of the source on each target", () => {
    expect(looks("b")).toEqual(looks("a"));
    expect(looks("c")).toEqual(looks("a"));
    expect(cellsIn(plan, "b")).toEqual(cellsIn(plan, "a"));
    expect(spaceOf(plan, "a")).toEqual(spaceOf(start, "a"));
    expect(effects.constraintEffects.map((e) => e.status)).not.toContain(
      "conflict",
    );
  });

  test("gives new IDs to the grids and the bases", () => {
    const grids = ["a", "b", "c"].flatMap(
      (id) => spaceOf(plan, id).layout.grids,
    );
    expect(new Set(grids.map((grid) => grid.id)).size).toBe(3);
    expect(new Set(grids.map((grid) => grid.base?.id)).size).toBe(3);
  });

  test("gives new IDs to parts and keep-together groups", () => {
    const all = ["a", "b", "c"].flatMap((id) => partsOf(plan, id));
    expect(new Set(all.map((item) => item.id)).size).toBe(all.length);
    const groups = ["a", "b", "c"].map((id) => [
      ...new Set(
        partsOf(plan, id).flatMap(
          (item) => item.settings.keepTogether?.groupId ?? [],
        ),
      ),
    ]);
    expect(groups.map((ids) => ids.length)).toEqual([1, 1, 1]);
    expect(new Set(groups.flat()).size).toBe(3);
  });

  test("survives a refill", () => {
    const again = applyCommand(
      plan,
      { kind: "refill", scope: { kind: "space", spaceId: B } },
      context(50),
    );
    expect(again).toEqual({ ok: false, reason: "no-change" });
  });

  test("keeps the positions on a smaller space and reports conflicts", () => {
    const small = run(start, {
      kind: "resizeSpace",
      spaceId: B,
      size: size(42, 84),
    }).plan;
    const copied = run(small, {
      kind: "copyLayout",
      fromSpaceId: A,
      toSpaceIds: [B],
    });
    expect(looks("b", copied.plan)).toEqual(looks("a", copied.plan));
    expect(copied.effects.constraintEffects).toContainEqual(
      expect.objectContaining({ reason: "outside-space", spaceId: B }),
    );
  });

  test("keeps a grid that does not start at the corner of a zone", () => {
    const zones = [
      { id: zoneId("bar"), name: "Bar", outline: rectMm(50, 0, 21, 84) },
    ];
    const open = rule(
      "open",
      { kind: "leaveOpen" },
      zoneScope(A, zoneId("bar")),
    );
    const from = filled(
      chest(
        [drawer("a", [], { zones }), drawer("b")],
        [rule("systems", systems("gridfinity")), open],
      ),
    );
    const copied = run(from, {
      kind: "copyLayout",
      fromSpaceId: A,
      toSpaceIds: [B],
    }).plan;
    const corners = (id: string) =>
      cellsIn(copied, id).map(([rect]) => rect.x / 1_000);
    expect(corners("a")).toEqual([0, 71]);
    expect(corners("b")).toEqual(corners("a"));
  });

  test("the grid of an L-shaped region also stays automatic", () => {
    const zones = [
      { id: zoneId("in"), name: "In", outline: rectMm(0, 0, 42, 42) },
    ];
    const blocked = (id: typeof A) =>
      rule(
        `blocked-${id}`,
        { kind: "maxHeight", maxHeight: mmToUm(0) },
        zoneScope(id, zoneId("in")),
      );
    const from = filled(
      chest(
        [drawer("a", [], { zones }), drawer("b", [], { zones })],
        [rule("systems", systems("gridfinity")), blocked(A), blocked(B)],
      ),
    );
    const copied = run(from, {
      kind: "copyLayout",
      fromSpaceId: A,
      toSpaceIds: [B],
    }).plan;
    expect(spaceOf(copied, "b").layout.grids).toMatchObject([
      { origin: "auto" },
    ]);
    expect(cellsIn(copied, "b")).toEqual(cellsIn(copied, "a"));
    expect(cellsIn(copied, "b")[0].length).toBeGreaterThan(1);
  });

  test("refuses to copy a space to itself", () => {
    expect(
      applyCommand(
        start,
        { kind: "copyLayout", fromSpaceId: A, toSpaceIds: [B, A] },
        context(9),
      ),
    ).toEqual({ ok: false, reason: "copy-to-itself", spaceId: A });
  });
});

test("fill adds parts to the fixtures", () => {
  expect(autoParts(filled(), "a").length).toBeGreaterThan(0);
});
