import { beforeEach, describe, expect, it, mock } from "bun:test";
mock.module("idb-keyval", () => ({
  get: async () => null,
  set: async () => {},
  del: async () => {},
}));

import { useStore } from "./useStore";
import {
  SpaceInstanceIdSchema,
  SpaceInstanceSchema,
} from "@storagemaxxing/assembly/SpaceInstance";
import {
  createSpaceTemplate,
  SpaceTemplateIdSchema,
} from "@storagemaxxing/assembly/SpaceTemplate";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import {
  createPackingMetrics,
  createPackingResult,
} from "@storagemaxxing/assembly/PackingResult";
import { ObstacleSchema } from "@storagemaxxing/assembly/BaseTypes";

const templateOneId = SpaceTemplateIdSchema.parse("template-1");
const templateTwoId = SpaceTemplateIdSchema.parse("template-2");
const spaceOneId = SpaceInstanceIdSchema.parse("space-1");
const spaceTwoId = SpaceInstanceIdSchema.parse("space-2");

const templateOne = createSpaceTemplate(
  templateOneId,
  createDimensions3D(12, 12, 3),
  "top",
  { backClearance: 1 },
);
const templateTwo = createSpaceTemplate(
  templateTwoId,
  createDimensions3D(10, 10, 2),
  "top",
);

const spaceOne = SpaceInstanceSchema.parse({
  id: spaceOneId,
  templateId: templateOneId,
  name: "First drawer",
  count: 1,
  constraints: {},
});

const spaceTwo = SpaceInstanceSchema.parse({
  id: spaceTwoId,
  templateId: templateTwoId,
  name: "Second drawer",
  count: 2,
  constraints: {},
});

const dummyResult = createPackingResult(
  [],
  createPackingMetrics({}, 0, []),
  "valid",
);

describe("useStore space editing, count, and removal", () => {
  beforeEach(() => {
    useStore.setState({
      spaces: [spaceOne, spaceTwo],
      activeSpaceId: spaceOneId,
      templatesById: {
        [templateOneId]: templateOne,
        [templateTwoId]: templateTwo,
      },
      constraintsBySpace: {},
      solverRunsBySpace: {},
      solverResultsBySpace: {
        [spaceOneId]: dummyResult,
        [spaceTwoId]: dummyResult,
      },
      activeSolverRequests: {},
    });
  });

  it("removeSpace removes the space, clears its solver state, and falls back activeSpaceId to the next space or null", () => {
    useStore.getState().removeSpace(spaceOneId);

    const afterFirst = useStore.getState();
    expect(afterFirst.spaces.map((s) => s.id)).toEqual([spaceTwoId]);
    expect(afterFirst.activeSpaceId).toBe(spaceTwoId);
    expect(afterFirst.solverResultsBySpace[spaceOneId]).toBeUndefined();
    expect(afterFirst.solverResultsBySpace[spaceTwoId]).toBe(dummyResult);

    useStore.getState().removeSpace(spaceTwoId);
    const afterSecond = useStore.getState();
    expect(afterSecond.spaces).toEqual([]);
    expect(afterSecond.activeSpaceId).toBeNull();
  });

  it("removeSpace preserves activeSpaceId when removing a non-active space", () => {
    useStore.getState().removeSpace(spaceTwoId);
    expect(useStore.getState().activeSpaceId).toBe(spaceOneId);
    expect(useStore.getState().spaces.map((s) => s.id)).toEqual([spaceOneId]);
  });

  it("updateSpace updates name and count without invalidating solverResultsBySpace", () => {
    useStore
      .getState()
      .updateSpace(spaceOneId, { name: "  Renamed drawer  ", count: 4 });

    const updated = useStore.getState().spaces.find((s) => s.id === spaceOneId);
    expect(updated?.name).toBe("Renamed drawer");
    expect(updated?.count).toBe(4);
    expect(useStore.getState().solverResultsBySpace[spaceOneId]).toBe(
      dummyResult,
    );
  });

  it("updateSpace ignores blank names and invalid counts", () => {
    useStore.getState().updateSpace(spaceOneId, { name: "   ", count: 0 });

    const unchanged = useStore
      .getState()
      .spaces.find((s) => s.id === spaceOneId);
    expect(unchanged?.name).toBe("First drawer");
    expect(unchanged?.count).toBe(1);
  });

  it("setSpaceBackClearance updates or clears backClearance and invalidates solverResultsBySpace for that template", () => {
    useStore.getState().setSpaceBackClearance(templateOneId, 2.5);

    expect(
      useStore.getState().templatesById[templateOneId]?.backClearance,
    ).toBe(2.5);
    expect(
      useStore.getState().solverResultsBySpace[spaceOneId],
    ).toBeUndefined();
    expect(useStore.getState().solverResultsBySpace[spaceTwoId]).toBe(
      dummyResult,
    );

    useStore.getState().setSpaceBackClearance(templateOneId, undefined);
    expect(
      useStore.getState().templatesById[templateOneId]?.backClearance,
    ).toBeUndefined();
  });

  it("clearObstaclesForSpace removes all obstacles and invalidates solverResultsBySpace for that template", () => {
    const obstacle = ObstacleSchema.parse({
      x: 1,
      y: 0,
      z: 1,
      w: 2,
      l: 2,
      h: 1,
      label: "Pipe",
      permanent: false,
    });
    useStore.setState((state) => ({
      templatesById: {
        ...state.templatesById,
        [templateOneId]: {
          ...templateOne,
          obstacles: [obstacle],
        },
      },
    }));

    useStore.getState().clearObstaclesForSpace(templateOneId);

    expect(
      useStore.getState().templatesById[templateOneId]?.obstacles,
    ).toBeUndefined();
    expect(
      useStore.getState().solverResultsBySpace[spaceOneId],
    ).toBeUndefined();
    expect(useStore.getState().solverResultsBySpace[spaceTwoId]).toBe(
      dummyResult,
    );
    expect(useStore.getState().spaces.map((s) => s.id)).toEqual([
      spaceOneId,
      spaceTwoId,
    ]);
  });

  it("clearObstaclesForSpace is a no-op when template has no obstacles", () => {
    useStore.getState().clearObstaclesForSpace(templateOneId);

    expect(
      useStore.getState().templatesById[templateOneId]?.obstacles,
    ).toBeUndefined();
    expect(useStore.getState().solverResultsBySpace[spaceOneId]).toBe(
      dummyResult,
    );
  });
});
