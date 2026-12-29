import { describe, expect, test } from "bun:test";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import type { Rule, RuleContent } from "@storagemaxxing/domain/Rules";
import {
  gridId,
  inventoryItemId,
  keepTogetherGroupId,
  layoutGridId,
  partId,
  placedPartId,
  type PlacedPartId,
  type SpaceId,
  zoneId,
  type ZoneId,
} from "@storagemaxxing/domain/Ids";
import { importedPartId } from "@storagemaxxing/domain/ImportedSystem";
import { listPartCounts } from "@storagemaxxing/domain/PartCounts";
import {
  DEFAULT_PLACED_PART_SETTINGS,
  isKeptOnRefill,
  type PlacedPart,
} from "@storagemaxxing/domain/PlacedPart";
import {
  createEmptyLayout,
  type Group,
  type Space,
} from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import {
  groupScope,
  spaceScope,
  zoneScope,
  type Scope,
} from "@storagemaxxing/domain/Scope";
import { drawerBins, importedSystemOf } from "@storagemaxxing/domain/testing";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { jumpToEvent, redo, undo } from "../src/navigateHistory";
import type { CommandResult, NavigationResult, Plan } from "../src/Plan";
import { PlanCommandSchema, type PlanCommand } from "../src/PlanCommand";
import {
  at,
  atLeast,
  placed,
  chest,
  context,
  customPart,
  drawer,
  filled,
  HOME,
  part,
  rectMm,
  rule,
  size,
  systems,
  VIEW,
} from "./fixtures";

/** A fixed pseudo-random value from 0 up to 1 for a seed and a position. */
const random = (seed: number, position: number): number => {
  const value = Math.sin(seed * 9301 + position * 49297) * 233280;
  return value - Math.floor(value);
};

type Pick = {
  readonly number: (position: number, min: number, max: number) => number;
  readonly one: <T>(position: number, items: readonly T[]) => T;
};

const pickFor = (seed: number): Pick => {
  const number = (position: number, min: number, max: number) =>
    Math.floor(min + random(seed, position) * (max - min + 1));
  return {
    number,
    one: (position, items) => items[number(position, 0, items.length - 1)],
  };
};

const boxes = importedSystemOf({
  key: "boxes",
  parts: { small: [1, 1, 1] },
  packs: { ten: { small: 10 } },
});
const BOX = importedPartId(boxes.id, "small");

const PARTS = [
  part("gridfinity-1x1x1"),
  part("gridfinity-2x1x2"),
  part("schaller-1x1x2"),
  customPart(30, 25),
  part("unknown"),
  part(BOX),
];

const KINDS = PlanCommandSchema.options.map(
  (option) => option.unwrap().shape.kind.value,
);

/** What the generated commands can name. `null`: nothing of that kind. */
type World = Pick & {
  readonly project: Project;
  readonly space: Space;
  readonly other: Space;
  readonly target: PlacedPartId;
  readonly group: Group | undefined;
  readonly rule: Rule | undefined;
  readonly position: ReturnType<typeof at>;
  readonly newSize: ReturnType<typeof size>;
};

const worldOf = ({ project }: Plan, pick: Pick): World => ({
  ...pick,
  project,
  space: pick.one(1, project.spaces),
  other: pick.one(2, project.spaces),
  target:
    pick.one(
      3,
      project.spaces.flatMap((item) => item.layout.placedParts),
    )?.id ?? placedPartId("gone"),
  group: pick.one(4, project.groups),
  rule: pick.one(5, project.rules),
  position: at(pick.number(6, -10, 120), pick.number(7, -10, 90)),
  newSize: size(pick.number(8, 40, 170), pick.number(9, 40, 130), 60),
});

type Generator = (world: World) => PlanCommand | null;

const area = ({ number }: World) => ({
  width: mmToUm(number(11, 5, 50)),
  depth: mmToUm(20),
});

const gridTarget = ({ space }: { readonly space: Space }) => ({
  spaceId: space.id,
  layoutGridId: space.layout.grids[0]?.id ?? layoutGridId("gone"),
});

const limit = (height: number): RuleContent => ({
  kind: "maxHeight",
  maxHeight: mmToUm(height),
});

const ruleValue = ({ one }: World) =>
  one<RuleContent>(12, [
    limit(15),
    { kind: "leaveOpen" },
    systems("gridfinity"),
    systems("schaller", "gridfinity"),
    atLeast(2, "gridfinity-1x1x1"),
  ]);

const ruleScope = ({ one, space, group }: World) =>
  one<Scope>(13, [
    HOME,
    spaceScope(space.id),
    ...space.zones.map((zone) => zoneScope(space.id, zone.id)),
    group === undefined ? HOME : groupScope(group.id),
  ]);

const onZone =
  (
    change: (
      world: World,
      target: { readonly spaceId: SpaceId; readonly zoneId: ZoneId },
    ) => PlanCommand,
  ): Generator =>
  (world) => {
    const { id: spaceId, zones } = world.space;
    return zones.length === 0
      ? null
      : change(world, { spaceId, zoneId: world.one(28, zones).id });
  };

/** Some commands have to fail, for example for a pinned part. */
const GENERATORS: Readonly<Record<PlanCommand["kind"], Generator>> = {
  addSpace: ({ number, one, group, space, newSize }) => ({
    kind: "addSpace",
    name: "New",
    spaceKind: "drawer",
    groupId: number(10, 0, 1) === 0 ? undefined : group?.id,
    spaceType: one(14, [
      { kind: "existing", spaceTypeId: space.spaceTypeId } as const,
      { kind: "new", size: newSize } as const,
    ]),
  }),
  resizeSpace: ({ space, newSize }) => ({
    kind: "resizeSpace",
    spaceId: space.id,
    size: newSize,
  }),
  renameSpace: ({ space, one }) => ({
    kind: "renameSpace",
    spaceId: space.id,
    name: one(15, ["Pens", "Tape"]),
  }),
  setSpaceGroup: ({ number, space, group }) => ({
    kind: "setSpaceGroup",
    spaceId: space.id,
    groupId: number(10, 0, 1) === 0 ? null : (group?.id ?? null),
  }),
  removeSpace: ({ project, space }) =>
    project.spaces.length < 2
      ? null
      : { kind: "removeSpace", spaceId: space.id },
  resizeSpaceType: ({ space, newSize }) => ({
    kind: "resizeSpaceType",
    spaceTypeId: space.spaceTypeId,
    size: newSize,
  }),
  copyLayout: ({ space, other }) => ({
    kind: "copyLayout",
    fromSpaceId: space.id,
    toSpaceIds: [other.id],
  }),
  addGroup: () => ({ kind: "addGroup", name: "Group" }),
  renameGroup: ({ group }) =>
    group ? { kind: "renameGroup", groupId: group.id, name: "Renamed" } : null,
  removeGroup: ({ group }) =>
    group ? { kind: "removeGroup", groupId: group.id } : null,
  addZone: (world) => ({
    kind: "addZone",
    spaceId: world.space.id,
    name: "Slide",
    position: world.position,
    ...area(world),
    rules: world
      .one<readonly RuleContent[]>(16, [
        [],
        [limit(0)],
        [limit(10)],
        [systems("schaller")],
      ])
      .map((content) => ({ strength: "hard" as const, content })),
  }),
  moveZone: onZone(({ position }, target) => ({
    kind: "moveZone",
    ...target,
    position,
  })),
  resizeZone: onZone((world, target) => ({
    kind: "resizeZone",
    ...target,
    ...area(world),
  })),
  removeZone: onZone((_, target) => ({ kind: "removeZone", ...target })),
  addPart: ({ space, one, position }) => ({
    kind: "addPart",
    spaceId: space.id,
    part: one(18, PARTS),
    position,
  }),
  movePart: ({ target, position, number, other }) => ({
    kind: "movePart",
    placedPartId: target,
    position,
    spaceId: number(19, 0, 2) === 0 ? other.id : undefined,
  }),
  rotatePart: ({ target, one }) => ({
    kind: "rotatePart",
    placedPartId: target,
    rotation: one(20, [0, 90, 180, 270] as const),
  }),
  swapPart: ({ target, one }) => ({
    kind: "swapPart",
    placedPartId: target,
    part: one(21, PARTS),
  }),
  setPartLabel: ({ target, one }) => ({
    kind: "setPartLabel",
    placedPartId: target,
    label: one(22, [null, "M3", "M4"]),
  }),
  setPartColor: ({ target, one }) => ({
    kind: "setPartColor",
    placedPartId: target,
    partColor: one(23, [null, createPartColor("#ff0000")]),
  }),
  removePart: ({ target }) => ({ kind: "removePart", placedPartId: target }),
  setPartPinned: ({ target, number }) => ({
    kind: "setPartPinned",
    placedPartId: target,
    pinned: number(25, 0, 2) > 0,
  }),
  setPartSetting: ({ target, one, number }) => ({
    kind: "setPartSetting",
    placedPartId: target,
    setting: one(24, ["fixedSize", "fixedSpace"] as const),
    value: number(25, 0, 2) > 0,
  }),
  keepPartsTogether: ({ space }) =>
    space.layout.placedParts.length < 2
      ? null
      : {
          kind: "keepPartsTogether",
          placedPartIds: space.layout.placedParts
            .slice(0, 2)
            .map((item) => item.id),
        },
  stopKeepingTogether: ({ project, target }) => ({
    kind: "stopKeepingTogether",
    // Few parts are in a group, so a random part is almost never correct.
    placedPartIds: [
      project.spaces
        .flatMap((space) => space.layout.placedParts)
        .find((item) => item.settings.keepTogether !== undefined)?.id ?? target,
    ],
  }),
  addRule: (world) => ({
    kind: "addRule",
    scope: ruleScope(world),
    strength: "hard",
    content: ruleValue(world),
  }),
  changeRule: (world) =>
    world.rule
      ? {
          kind: "changeRule",
          ruleId: world.rule.id,
          scope: ruleScope(world),
          content: ruleValue(world),
        }
      : null,
  removeRule: ({ rule }) =>
    rule ? { kind: "removeRule", ruleId: rule.id } : null,
  addInventoryItem: ({ one, number }) => ({
    kind: "addInventoryItem",
    type: one(31, [
      { kind: "part", partId: partId("gridfinity-1x1x1") } as const,
      { kind: "part", partId: BOX } as const,
      { kind: "pack", packId: boxes.packs[0].id } as const,
    ]),
    count: number(32, 0, 3),
    owned: number(33, 0, 1) === 0,
  }),
  changeInventoryItem: ({ project, one, number }) =>
    project.inventory.length === 0
      ? null
      : {
          kind: "changeInventoryItem",
          inventoryItemId: one(31, project.inventory).id,
          count: number(32, 0, 30),
        },
  removeInventoryItem: ({ project, one }) =>
    project.inventory.length === 0
      ? null
      : {
          kind: "removeInventoryItem",
          inventoryItemId: one(31, project.inventory).id,
        },
  addImportedSystem: ({ one }) => ({
    kind: "addImportedSystem",
    system: one(31, [drawerBins, boxes]),
  }),
  removeImportedSystem: ({ one }) => ({
    kind: "removeImportedSystem",
    systemId: one(31, [drawerBins, boxes]).id,
  }),
  importDocument: ({ one, number }) => ({
    kind: "importDocument",
    contents: {
      systems: one(31, [[], [boxes]]),
      partLooks: {},
      inventory: [],
      spaces: [
        {
          groupName: "Chest",
          name: "Drawer",
          kind: "drawer",
          count: number(32, 1, 2),
          outline: rectMm(0, 0, 60, 50),
          usableHeight: mmToUm(60),
        },
      ],
    },
  }),
  correctPartSize: ({ number }) => ({
    kind: "correctPartSize",
    partId: BOX,
    height: mmToUm(number(31, 20, 30)),
  }),
  setTypeLook: ({ one }) => ({
    kind: "setTypeLook",
    partId: partId("gridfinity-1x1x1"),
    label: one(31, [null, "Screws", "Nails"]),
  }),
  replacePartLink: ({ one }) => ({
    kind: "replacePartLink",
    partId: partId("gridfinity-1x1x1"),
    link: one(26, [null, "https://example.com/a", "https://example.com/b"]),
  }),
  renameProject: ({ one }) => ({
    kind: "renameProject",
    name: one(27, ["Home", "Workshop"] as const),
  }),
  changeUnits: ({ one }) => ({
    kind: "changeUnits",
    displayUnit: one(27, ["mm", "in"] as const),
  }),
  refill: () => ({ kind: "refill", scope: HOME }),
  splitSpace: ({ space, one, number }) => ({
    kind: "splitSpace",
    spaceId: space.id,
    across: one(29, ["width", "depth"] as const),
    at: mmToUm(number(30, 1, 100)),
    names: ["First", "Second"],
  }),
  splitZone: onZone(({ one, number }, target) => ({
    kind: "splitZone",
    ...target,
    across: one(29, ["width", "depth"] as const),
    at: mmToUm(number(30, 1, 100)),
    name: "Part",
  })),
  moveZoneEdge: onZone(({ one, number }, target) => ({
    kind: "moveZoneEdge",
    ...target,
    side: one(29, ["left", "right", "front", "back"] as const),
    to: mmToUm(number(30, 1, 100)),
  })),
  mergeZones: onZone(({ space, one }, { spaceId, zoneId }) => ({
    kind: "mergeZones",
    spaceId,
    keepZoneId: zoneId,
    removeZoneId:
      one(
        29,
        space.zones.filter((zone) => zone.id !== zoneId),
      )?.id ?? zoneId,
  })),
  renameZone: onZone(({ one }, target) => ({
    kind: "renameZone",
    ...target,
    name: one(29, ["Front", "Small parts"]),
  })),
  setBase: ({ number, ...world }) => ({
    kind: "setBase",
    ...gridTarget(world),
    partId: partId("gridfinity-baseplate-thin"),
    largestPlate:
      number(28, 0, 2) === 0
        ? null
        : { x: number(28, 1, 4), y: number(29, 1, 4) },
  }),
  removeBase: (world) => ({ kind: "removeBase", ...gridTarget(world) }),
  slideGrid: ({ one, ...world }) => ({
    kind: "slideGrid",
    ...gridTarget(world),
    // Only the grid without a base has space beside it.
    by: at(one(28, [2, 10, 42]), one(29, [0, 0, -1])),
  }),
  rotateGrid: ({ one, ...world }) => ({
    kind: "rotateGrid",
    ...gridTarget(world),
    rotation: one(28, [0, 90, 180, 270] as const),
  }),
  releaseGrid: (world) => ({ kind: "releaseGrid", ...gridTarget(world) }),
};

const partMap = (project: Project): ReadonlyMap<string, PlacedPart> =>
  new Map(
    project.spaces.flatMap((space) =>
      space.layout.placedParts.map((item) => [item.id, item] as const),
    ),
  );

const withoutGroup = ({ settings, ...rest }: PlacedPart) => ({
  ...rest,
  settings: { ...settings, keepTogether: undefined },
});

/** The parts that a command can change: named ones, and whole spaces. */
const namedParts = (
  project: Project,
  command: PlanCommand,
): readonly string[] => {
  const all = (ids: readonly string[]) =>
    project.spaces
      .filter((space) => ids.includes(space.id))
      .flatMap((space) => space.layout.placedParts.map((item) => item.id));
  if ("placedPartId" in command) return [command.placedPartId];
  if ("placedPartIds" in command) return command.placedPartIds;
  if (command.kind === "copyLayout") return all(command.toSpaceIds);
  return command.kind === "removeSpace" ? all([command.spaceId]) : [];
};

/** The mount follows the base of the grid. The cell must stay. */
const withoutMountKind = ({
  mount: { kind, ...mount },
  ...rest
}: PlacedPart) => ({
  ...rest,
  mount,
  isLoose: kind === "loose",
});

/** What must stay of a part of the user that a command does not name. */
const lastingData = (
  item: PlacedPart | undefined,
  command: PlanCommand,
  lostGroup: boolean,
) => {
  if (item === undefined) return undefined;
  if (command.kind === "setBase" || command.kind === "removeBase") {
    return withoutMountKind(item);
  }
  return lostGroup ? withoutGroup(item) : item;
};

/** A part can lose its group only when the group has no other member. */
const expectUserParts = (
  before: Project,
  after: Project,
  command: PlanCommand,
) => {
  const next = partMap(after);
  const named = namedParts(before, command);
  [...partMap(before).values()]
    .filter((item) => item.origin === "user" && !named.includes(item.id))
    .forEach((item) => {
      const now = next.get(item.id);
      const lostGroup =
        item.settings.keepTogether !== undefined &&
        now?.settings.keepTogether === undefined;
      const partners = [...next.values()].filter(
        (other) =>
          lostGroup &&
          other.settings.keepTogether?.groupId ===
            item.settings.keepTogether?.groupId,
      );
      expect(partners).toEqual([]);
      expect<unknown>(lastingData(now, command, lostGroup)).toEqual(
        lastingData(item, command, lostGroup),
      );
    });
};

const moved = (result: NavigationResult): Plan => {
  if (!result.ok) throw new Error(result.reason);
  return result.plan;
};

const inPair = (id: string, x: number): PlacedPart => ({
  ...placed(id, "gridfinity-1x1x1", x, 0),
  settings: {
    ...DEFAULT_PLACED_PART_SETTINGS,
    keepTogether: { groupId: keepTogetherGroupId("pair"), mode: "adjacent" },
  },
});

const filledDrawers = filled(
  chest([
    drawer("a", [
      placed("mine", "gridfinity-1x1x1", 84, 42),
      inPair("left", 0),
      inPair("right", 42),
    ]),
    drawer("b", [], {
      zones: [
        { id: zoneId("l"), name: "Left", outline: rectMm(0, 0, 42, 84) },
        { id: zoneId("r"), name: "Right", outline: rectMm(42, 0, 84, 84) },
      ],
    }),
  ]),
);

/** Not filled yet, so that a refill has work. Its grid has no base. */
const emptyDrawer = drawer("c", [], {
  zones: [{ id: zoneId("rail"), name: "Rail", outline: rectMm(0, 0, 126, 5) }],
  layout: {
    ...createEmptyLayout(),
    grids: [
      {
        id: layoutGridId("no-base"),
        origin: "user",
        gridId: gridId("gridfinity"),
        position: at(0, 0),
        rotation: 0,
        cells: [{ x: 0, y: 0, columns: 2, rows: 2 }],
      },
    ],
  },
});

const base: Plan = {
  ...filledDrawers,
  project: {
    ...filledDrawers.project,
    spaces: [...filledDrawers.project.spaces, emptyDrawer],
    importedSystems: [boxes],
    inventory: [
      {
        id: inventoryItemId("boxes"),
        type: { kind: "part", partId: BOX },
        count: 2,
        owned: true,
      },
    ],
    rules: [
      ...filledDrawers.project.rules,
      rule("rail", limit(0), zoneScope(emptyDrawer.id, zoneId("rail"))),
    ],
  },
};

type Attempt = {
  readonly step: number;
  readonly before: Plan;
  readonly command: PlanCommand;
  readonly result: CommandResult;
};

type Trace = {
  readonly attempts: readonly Attempt[];
  /** The first plan, and the plan after each command that did not fail. */
  readonly plans: readonly Plan[];
};

const STEPS = 30;

/**
 * All sequences together take the commands in rounds. Each round has each
 * command one time, in a different order, for any number of commands.
 */
const kindAt = (seed: number, step: number): PlanCommand["kind"] => {
  const turn = (seed - 1) * STEPS + step;
  const round = Math.floor(turn / KINDS.length);
  const order = KINDS.map((kind, index) => ({
    kind,
    rank: random(round, index),
  })).toSorted((a, b) => a.rank - b.rank);
  return order[turn % KINDS.length].kind;
};

const traceOf = (seed: number): Trace =>
  Array.from({ length: STEPS }).reduce<Trace>(
    (trace, _, step) => {
      const pick = pickFor(seed * 1000 + step);
      const before = trace.plans[trace.plans.length - 1];
      const command = GENERATORS[kindAt(seed, step)](worldOf(before, pick));
      if (command === null) return trace;
      const result = applyCommand(before, command, context(step));
      return {
        attempts: [...trace.attempts, { step, before, command, result }],
        plans: result.ok ? [...trace.plans, result.plan] : trace.plans,
      };
    },
    { attempts: [], plans: [base] },
  );

/** Only the parts that a refill keeps can be above the count. */
const expectWithinInventory = (project: Project) => {
  const above = listPartCounts(project, VIEW.catalog.systems)
    .filter(({ missing }) => missing > 0)
    .map(({ partId }) => partId);
  const automatic = project.spaces.flatMap(({ layout }) =>
    layout.placedParts.filter(
      (item) =>
        item.kind === "catalog" &&
        above.includes(item.partId) &&
        !isKeptOnRefill(item),
    ),
  );
  expect(automatic).toEqual([]);
};

const expectAttempt = ({ step, before, command, result }: Attempt) => {
  const copy = structuredClone(before);
  expect(applyCommand(copy, command, context(step))).toEqual(result);
  expect(copy).toEqual(before);
  if (!result.ok) return;
  const { project, history } = result.plan;
  expect(validateProject(project)).toEqual([]);
  expectUserParts(before.project, project, command);
  expectWithinInventory(project);
  expect(history.cursor).toBe(history.events.length);
  const undone = moved(undo(result.plan, VIEW));
  // Strict: an absent field, for example a group, stays absent.
  expect(undone.project).toStrictEqual(before.project);
  const redone = redo(undone, VIEW);
  expect(moved(redone)).toStrictEqual(result.plan);
  expect(redone.ok && redone.effects).toEqual(result.effects);
};

describe("generated command sequences", () => {
  const traces = Array.from(
    { length: 40 },
    (_, index) => [index + 1, traceOf(index + 1)] as const,
  );

  test.each(traces)("sequence %i keeps each property", (_, { attempts }) => {
    attempts.forEach(expectAttempt);
  });

  test.each(traces)("sequence %i has an exact history", (seed, { plans }) => {
    const last = plans[plans.length - 1];
    const { events } = last.history;
    const cursor = pickFor(seed).number(50, 1, plans.length - 2);
    const steps = Array.from({ length: plans.length - 1 - cursor });
    const back = steps.reduce<Plan>((plan) => moved(undo(plan, VIEW)), last);
    expect(back.project).toEqual(plans[cursor].project);
    expect(moved(jumpToEvent(last, events[cursor - 1].id, VIEW))).toEqual(back);
    const forward = steps.reduce<Plan>((plan) => moved(redo(plan, VIEW)), back);
    expect(forward).toEqual(last);
    expect(
      moved(jumpToEvent(back, events[events.length - 1].id, VIEW)),
    ).toEqual(forward);
    const next = applyCommand(
      back,
      { kind: "addGroup", name: "Tail" },
      context(99),
    );
    expect(next.ok && next.plan.history.events).toEqual([
      ...events.slice(0, cursor),
      expect.objectContaining({ command: "addGroup" }),
    ]);
  });

  test("the sequences use each command with success", () => {
    const used = traces.flatMap(([, { attempts }]) =>
      attempts.flatMap(({ command, result }) =>
        result.ok ? [command.kind] : [],
      ),
    );
    expect([...new Set(used)].toSorted()).toEqual([...KINDS].toSorted());
  });
});
