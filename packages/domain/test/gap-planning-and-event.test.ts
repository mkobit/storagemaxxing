import { describe, expect, test } from "bun:test";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import {
  ConstraintEffectSchema,
  SpaceEffectSchema,
  type ConstraintEffect,
  type SpaceEffect,
} from "../src/Effects";
import { EventDeltaSchema, EventSchema, type Event } from "../src/Event";
import {
  applyProjectSlice,
  ProjectSliceSchema,
  type ProjectSlice,
  type SnapshotDelta,
} from "../src/ProjectSlice";
import {
  GAP_REASON_PRECEDENCE,
  gapReasonRank,
  GapReasonSchema,
  GapSchema,
  isWastedGap,
  resolveGapPrecedence,
  type Gap,
} from "../src/Gap";
import {
  areaId,
  ruleId,
  eventId,
  groupId,
  obstructionId,
  projectId,
  spaceId,
  spaceTypeId,
} from "../src/Ids";
import {
  createEmptyLayout,
  GroupSchema,
  ObstructionSchema,
  SpaceKindSchema,
  SpaceSchema,
  SpaceTypeSchema,
  type Group,
  type Obstruction,
} from "../src/Planning";
import { createEmptyProject } from "../src/Project";

describe("Gap precedence", () => {
  test("strict precedence is reserved > clearance > free > off-grid > too-small", () => {
    expect(GAP_REASON_PRECEDENCE).toEqual([
      "reserved",
      "clearance",
      "free",
      "off-grid",
      "too-small",
    ]);
    expect(gapReasonRank("reserved")).toBeLessThan(gapReasonRank("clearance"));
    expect(gapReasonRank("clearance")).toBeLessThan(gapReasonRank("free"));
    expect(gapReasonRank("off-grid")).toBeLessThan(gapReasonRank("too-small"));
    expect(gapReasonRank("free")).toBeLessThan(gapReasonRank("off-grid"));

    expect(
      resolveGapPrecedence(["free", "too-small", "off-grid", "clearance"]),
    ).toBe("clearance");
    expect(resolveGapPrecedence(["free", "reserved", "clearance"])).toBe(
      "reserved",
    );
    expect(resolveGapPrecedence(["off-grid", "free"])).toBe("free");
    expect(resolveGapPrecedence([])).toBe("too-small");
  });

  test("identifies wasted gaps as off-grid or too-small only", () => {
    expect(isWastedGap("off-grid")).toBe(true);
    expect(isWastedGap("too-small")).toBe(true);
    expect(isWastedGap("reserved")).toBe(false);
    expect(isWastedGap("clearance")).toBe(false);
    expect(isWastedGap("free")).toBe(false);
  });

  test("Gap schema validates reason and Outline", () => {
    const gap: Gap = GapSchema.parse({
      reason: GapReasonSchema.parse("off-grid"),
      outline: createRect(mmToUm(0), mmToUm(0), mmToUm(14), mmToUm(200)),
    });
    expect(gap.reason).toBe("off-grid");
  });
});

describe("Planning hierarchy", () => {
  test("Space requires at least one area and omits system property", () => {
    const spaceType = SpaceTypeSchema.parse({
      id: spaceTypeId("spaceType-1"),
      name: "STORKLINTA",
      outline: createRect(mmToUm(0), mmToUm(0), mmToUm(600), mmToUm(400)),
      usableHeight: mmToUm(150),
    });
    const group: Group = GroupSchema.parse({
      id: groupId("grp-1"),
      name: "Chest",
    });
    const obstruction: Obstruction = ObstructionSchema.parse({
      id: obstructionId("obs-1"),
      name: "Drawer slide",
      outline: createRect(mmToUm(0), mmToUm(0), mmToUm(15), mmToUm(400)),
      maxAllowedHeight: mmToUm(30),
    });
    const space = SpaceSchema.parse({
      id: spaceId("s-1"),
      groupId: group.id,
      name: "Top drawer",
      kind: SpaceKindSchema.parse("drawer"),
      spaceTypeId: spaceType.id,
      areas: [
        {
          id: areaId("a-1"),
          name: "Main",
          outline: spaceType.outline,
        },
      ],
      obstructions: [obstruction],
      layout: createEmptyLayout(),
    });
    expect("system" in space).toBe(false);
    expect(() =>
      SpaceSchema.parse({
        ...space,
        areas: [],
      }),
    ).toThrow();
  });
});

describe("Event snapshot-delta and effects", () => {
  test("carries id, parentId, { before, after } delta, and space/constraint effects", () => {
    const initial = createEmptyProject(projectId("p-1"), "Home", "mm");
    const delta: SnapshotDelta<ProjectSlice> = EventDeltaSchema.parse({
      before: ProjectSliceSchema.parse({ displayUnit: "mm", name: "Home" }),
      after: ProjectSliceSchema.parse({ displayUnit: "in", name: "Workshop" }),
    });
    const spaceEffect: SpaceEffect = SpaceEffectSchema.parse({
      spaceId: spaceId("s-1"),
      change: "changed",
      placedPartsAdded: 1,
      placedPartsRemoved: 0,
      placedPartsMoved: 2,
      gapAreaChanged: true,
    });
    const constraintEffect: ConstraintEffect = ConstraintEffectSchema.parse({
      target: { kind: "rule", ruleId: ruleId("c-1") },
      status: "conflict",
      reason: "not-adjacent",
      placedPartIds: [],
    });
    const ev: Event = EventSchema.parse({
      id: eventId("ev-2"),
      parentId: eventId("ev-1"),
      command: "rename-and-switch-unit",
      timestamp: "2026-12-26T18:00:00Z",
      delta,
      spaceEffects: [spaceEffect],
      constraintEffects: [constraintEffect],
    });

    const applied = applyProjectSlice(initial, ev.delta.after);
    expect(applied.displayUnit).toBe("in");
    expect(applied.name).toBe("Workshop");

    const undone = applyProjectSlice(applied, ev.delta.before);
    expect(undone).toEqual(initial);
  });
});
