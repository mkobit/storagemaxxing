import { describe, expect, test } from "bun:test";
import { createPartColor } from "@storagemaxxing/domain/Colors";
import type { Constraint } from "@storagemaxxing/domain/Constraints";
import {
  areaId,
  gridId,
  gridInstallationId,
  obstructionId,
  partId,
  placementId,
  type ObstructionId,
  type PlacementId,
  type SurfaceId,
} from "@storagemaxxing/domain/Ids";
import type { Placement } from "@storagemaxxing/domain/Placement";
import {
  createEmptyLayout,
  type Group,
  type Surface,
} from "@storagemaxxing/domain/Planning";
import type { Project } from "@storagemaxxing/domain/Project";
import { validateProject } from "@storagemaxxing/domain/ProjectValidation";
import {
  areaScope,
  groupScope,
  surfaceScope,
  type Scope,
} from "@storagemaxxing/domain/Scope";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { applyCommand } from "../src/applyCommand";
import { jumpToEvent, redo, undo } from "../src/navigateHistory";
import type { CommandResult, NavigationResult, Plan } from "../src/Plan";
import { PlanCommandSchema, type PlanCommand } from "../src/PlanCommand";
import {
  at,
  atLeast,
  box,
  chest,
  context,
  customPart,
  drawer,
  filled,
  HOME,
  part,
  rectMm,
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

const PARTS = [
  part("gridfinity-1x1x1"),
  part("gridfinity-2x1x2"),
  part("schaller-1x1x2"),
  customPart(30, 25),
  part("unknown"),
];

const KINDS = PlanCommandSchema.options.map(
  (option) => option.unwrap().shape.kind.value,
);

/** What the generated commands can name. `null`: nothing of that kind. */
type World = Pick & {
  readonly project: Project;
  readonly surface: Surface;
  readonly other: Surface;
  readonly target: PlacementId;
  readonly group: Group | undefined;
  readonly constraint: Constraint | undefined;
  readonly position: ReturnType<typeof at>;
  readonly newSize: ReturnType<typeof size>;
};

const worldOf = ({ project }: Plan, pick: Pick): World => ({
  ...pick,
  project,
  surface: pick.one(1, project.surfaces),
  other: pick.one(2, project.surfaces),
  target:
    pick.one(
      3,
      project.surfaces.flatMap((item) => item.layout.placements),
    )?.id ?? placementId("gone"),
  group: pick.one(4, project.groups),
  constraint: pick.one(5, project.constraints),
  position: at(pick.number(6, -10, 120), pick.number(7, -10, 90)),
  newSize: size(pick.number(8, 40, 170), pick.number(9, 40, 130), 60),
});

type Generator = (world: World) => PlanCommand | null;

const area = ({ number }: World) => ({
  width: mmToUm(number(11, 5, 50)),
  depth: mmToUm(20),
});

const gridTarget = ({ surface }: { readonly surface: Surface }) => ({
  surfaceId: surface.id,
  installationId:
    surface.layout.gridInstallations[0]?.id ?? gridInstallationId("gone"),
});

const ruleValue = ({ one }: World) =>
  one(12, [
    systems("gridfinity"),
    systems("schaller", "gridfinity"),
    atLeast(2, "gridfinity-1x1x1"),
  ]);

const ruleScope = ({ one, surface, group }: World) =>
  one<Scope>(13, [
    HOME,
    surfaceScope(surface.id),
    areaScope(surface.id, surface.areas[0].id),
    group === undefined ? HOME : groupScope(group.id),
  ]);

const onObstruction =
  (
    change: (
      world: World,
      target: {
        readonly surfaceId: SurfaceId;
        readonly obstructionId: ObstructionId;
      },
    ) => PlanCommand,
  ): Generator =>
  (world) => {
    const obstruction = world.surface.obstructions[0];
    return obstruction === undefined
      ? null
      : change(world, {
          surfaceId: world.surface.id,
          obstructionId: obstruction.id,
        });
  };

/** Some commands have to fail, for example for a box with a fixed position. */
const GENERATORS: Readonly<Record<PlanCommand["kind"], Generator>> = {
  addSurface: ({ number, one, group, surface, newSize }) => ({
    kind: "addSurface",
    name: "New",
    surfaceKind: "drawer",
    groupId: number(10, 0, 1) === 0 ? undefined : group?.id,
    shape: one(14, [
      { kind: "existing", shapeId: surface.shapeId } as const,
      { kind: "new", size: newSize } as const,
    ]),
  }),
  resizeSurface: ({ surface, newSize }) => ({
    kind: "resizeSurface",
    surfaceId: surface.id,
    size: newSize,
  }),
  renameSurface: ({ surface, one }) => ({
    kind: "renameSurface",
    surfaceId: surface.id,
    name: one(15, ["Pens", "Tape"]),
  }),
  setSurfaceGroup: ({ number, surface, group }) => ({
    kind: "setSurfaceGroup",
    surfaceId: surface.id,
    groupId: number(10, 0, 1) === 0 ? null : (group?.id ?? null),
  }),
  removeSurface: ({ project, surface }) =>
    project.surfaces.length < 2
      ? null
      : { kind: "removeSurface", surfaceId: surface.id },
  resizeShape: ({ surface, newSize }) => ({
    kind: "resizeShape",
    shapeId: surface.shapeId,
    size: newSize,
  }),
  copyLayout: ({ surface, other }) => ({
    kind: "copyLayout",
    fromSurfaceId: surface.id,
    toSurfaceIds: [other.id],
  }),
  addGroup: () => ({ kind: "addGroup", name: "Group" }),
  renameGroup: ({ group }) =>
    group ? { kind: "renameGroup", groupId: group.id, name: "Renamed" } : null,
  removeGroup: ({ group }) =>
    group ? { kind: "removeGroup", groupId: group.id } : null,
  addObstruction: (world) => ({
    kind: "addObstruction",
    surfaceId: world.surface.id,
    name: "Slide",
    position: world.position,
    ...area(world),
    maxAllowedHeight: world.one(16, [undefined, mmToUm(10)]),
  }),
  moveObstruction: onObstruction(({ position }, target) => ({
    kind: "moveObstruction",
    ...target,
    position,
  })),
  resizeObstruction: onObstruction((world, target) => ({
    kind: "resizeObstruction",
    ...target,
    ...area(world),
    maxAllowedHeight: world.one(17, [null, mmToUm(15)]),
  })),
  removeObstruction: onObstruction((_, target) => ({
    kind: "removeObstruction",
    ...target,
  })),
  addBox: ({ surface, one, position }) => ({
    kind: "addBox",
    surfaceId: surface.id,
    part: one(18, PARTS),
    position,
  }),
  moveBox: ({ target, position, number, other }) => ({
    kind: "moveBox",
    placementId: target,
    position,
    surfaceId: number(19, 0, 2) === 0 ? other.id : undefined,
  }),
  rotateBox: ({ target, one }) => ({
    kind: "rotateBox",
    placementId: target,
    rotation: one(20, [0, 90, 180, 270] as const),
  }),
  swapBox: ({ target, one }) => ({
    kind: "swapBox",
    placementId: target,
    part: one(21, PARTS),
  }),
  setBoxLabel: ({ target, one }) => ({
    kind: "setBoxLabel",
    placementId: target,
    label: one(22, [null, "M3", "M4"]),
  }),
  setBoxColor: ({ target, one }) => ({
    kind: "setBoxColor",
    placementId: target,
    partColor: one(23, [null, createPartColor("#ff0000")]),
  }),
  removeBox: ({ target }) => ({ kind: "removeBox", placementId: target }),
  setBoxConstraint: ({ target, one, number }) => ({
    kind: "setBoxConstraint",
    placementId: target,
    constraint: one(24, [
      "fixedPosition",
      "fixedSize",
      "fixedSurface",
    ] as const),
    value: number(25, 0, 2) > 0,
  }),
  keepBoxesTogether: ({ surface }) =>
    surface.layout.placements.length < 2
      ? null
      : {
          kind: "keepBoxesTogether",
          placementIds: surface.layout.placements
            .slice(0, 2)
            .map((item) => item.id),
        },
  stopKeepingTogether: ({ target }) => ({
    kind: "stopKeepingTogether",
    placementIds: [target],
  }),
  addRule: (world) => ({
    kind: "addRule",
    scope: ruleScope(world),
    strength: "hard",
    rule: ruleValue(world),
  }),
  changeRule: (world) =>
    world.constraint
      ? {
          kind: "changeRule",
          constraintId: world.constraint.id,
          scope: ruleScope(world),
          rule: ruleValue(world),
        }
      : null,
  removeRule: ({ constraint }) =>
    constraint ? { kind: "removeRule", constraintId: constraint.id } : null,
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
  divideArea: ({ surface, one, number }) => ({
    kind: "divideArea",
    surfaceId: surface.id,
    areaId: one(28, surface.areas).id,
    across: one(29, ["width", "depth"] as const),
    at: mmToUm(number(30, 1, 100)),
    name: "Part",
  }),
  moveAreaEdge: ({ surface, one, number }) => ({
    kind: "moveAreaEdge",
    surfaceId: surface.id,
    areaId: one(28, surface.areas).id,
    side: one(29, ["left", "right", "front", "back"] as const),
    to: mmToUm(number(30, 1, 100)),
  }),
  joinAreas: ({ surface, one }) => ({
    kind: "joinAreas",
    surfaceId: surface.id,
    keepAreaId: one(28, surface.areas).id,
    removeAreaId: one(29, surface.areas).id,
  }),
  renameArea: ({ surface, one }) => ({
    kind: "renameArea",
    surfaceId: surface.id,
    areaId: one(28, surface.areas).id,
    name: one(29, ["Front", "Small parts"]),
  }),
  setGridTile: (world) => ({
    kind: "setGridTile",
    ...gridTarget(world),
    tilePartId: partId("gridfinity-baseplate-thin"),
  }),
  setGridSplit: ({ number, ...world }) => ({
    kind: "setGridSplit",
    ...gridTarget(world),
    split: {
      kind: "uniformGrid",
      maxTileCellsX: number(28, 1, 4),
      maxTileCellsY: number(29, 1, 4),
    },
  }),
};

const boxMap = (project: Project): ReadonlyMap<string, Placement> =>
  new Map(
    project.surfaces.flatMap((surface) =>
      surface.layout.placements.map((item) => [item.id, item] as const),
    ),
  );

const withoutGroup = ({ constraints, ...rest }: Placement) => ({
  ...rest,
  constraints: { ...constraints, keepTogether: undefined },
});

/** The boxes that a command can change: named ones, and whole surfaces. */
const namedBoxes = (
  project: Project,
  command: PlanCommand,
): readonly string[] => {
  const all = (ids: readonly string[]) =>
    project.surfaces
      .filter((surface) => ids.includes(surface.id))
      .flatMap((surface) => surface.layout.placements.map((item) => item.id));
  if ("placementId" in command) return [command.placementId];
  if ("placementIds" in command) return command.placementIds;
  if (command.kind === "copyLayout") return all(command.toSurfaceIds);
  return command.kind === "removeSurface" ? all([command.surfaceId]) : [];
};

/** A box can lose its group only when the group has no other member. */
const expectUserBoxes = (
  before: Project,
  after: Project,
  command: PlanCommand,
) => {
  const next = boxMap(after);
  const named = namedBoxes(before, command);
  [...boxMap(before).values()]
    .filter((item) => item.origin === "user" && !named.includes(item.id))
    .forEach((item) => {
      const now = next.get(item.id);
      const lostGroup =
        item.constraints.keepTogether !== undefined &&
        now?.constraints.keepTogether === undefined;
      const partners = [...next.values()].filter(
        (other) =>
          lostGroup &&
          other.constraints.keepTogether?.groupId ===
            item.constraints.keepTogether?.groupId,
      );
      expect(partners).toEqual([]);
      expect<unknown>(now && lostGroup ? withoutGroup(now) : now).toEqual(
        lostGroup ? withoutGroup(item) : item,
      );
    });
};

const moved = (result: NavigationResult): Plan => {
  if (!result.ok) throw new Error(result.reason);
  return result.plan;
};

const filledDrawers = filled(
  chest([
    drawer("a", [box("mine", "gridfinity-1x1x1", 84, 42)]),
    drawer("b", [], {
      areas: [
        { id: areaId("l"), name: "Left", outline: rectMm(0, 0, 42, 84) },
        { id: areaId("r"), name: "Right", outline: rectMm(42, 0, 84, 84) },
      ],
    }),
  ]),
);

/** Not filled yet, so that a refill has work. Its grid has no tile. */
const emptyDrawer = drawer("c", [], {
  obstructions: [
    { id: obstructionId("rail"), name: "Rail", outline: rectMm(0, 0, 126, 5) },
  ],
  layout: {
    ...createEmptyLayout(),
    gridInstallations: [
      {
        id: gridInstallationId("no-tile"),
        origin: "user",
        gridId: gridId("gridfinity"),
        extent: rectMm(0, 0, 126, 84),
        splitStrategy: { kind: "none" },
      },
    ],
  },
});

const base: Plan = {
  ...filledDrawers,
  project: {
    ...filledDrawers.project,
    surfaces: [...filledDrawers.project.surfaces, emptyDrawer],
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

const STEPS = 25;

const traceOf = (seed: number): Trace =>
  Array.from({ length: STEPS }).reduce<Trace>(
    (trace, _, step) => {
      const pick = pickFor(seed * 1000 + step);
      const before = trace.plans[trace.plans.length - 1];
      const command = GENERATORS[KINDS[(seed * 5 + step * 7) % KINDS.length]](
        worldOf(before, pick),
      );
      if (command === null) return trace;
      const result = applyCommand(before, command, context(step));
      return {
        attempts: [...trace.attempts, { step, before, command, result }],
        plans: result.ok ? [...trace.plans, result.plan] : trace.plans,
      };
    },
    { attempts: [], plans: [base] },
  );

const expectAttempt = ({ step, before, command, result }: Attempt) => {
  const copy = structuredClone(before);
  expect(applyCommand(copy, command, context(step))).toEqual(result);
  expect(copy).toEqual(before);
  if (!result.ok) return;
  const { project, history } = result.plan;
  expect(validateProject(project)).toEqual([]);
  expectUserBoxes(before.project, project, command);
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
