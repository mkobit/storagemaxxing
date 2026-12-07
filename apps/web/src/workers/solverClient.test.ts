import { describe, expect, test } from "bun:test";
import {
  SpaceInstanceIdSchema,
  SpaceInstanceSchema,
} from "@storagemaxxing/assembly/SpaceInstance";
import { createSpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { ALL_BINS } from "@storagemaxxing/catalog/lookup";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import type { SolverWorkerEvent } from "@storagemaxxing/store/solverActions";
import {
  buildSolverItems,
  createSolverClient,
  type SolverWorkerLike,
} from "./solverClient";
import type { SolverWorkerRequest, SolverWorkerResponse } from "./solverWorker";

const firstBin = ALL_BINS[0]!;
const secondBin = ALL_BINS[1]!;

const createTestSpace = (
  constraints: readonly ReturnType<typeof createSpaceConstraint>[],
) => {
  const template = createSpaceTemplate(
    "Test drawer",
    createDimensions3D(16, 12, 4),
    "top",
  );
  const space = SpaceInstanceSchema.parse({
    id: SpaceInstanceIdSchema.parse("space-1"),
    name: "Drawer 1",
    templateId: template.id,
    count: 1,
    constraints: Object.fromEntries(constraints.map((c) => [c.binId, c])),
  });
  return { template, space };
};

const createFakeWorker = () => {
  const posted = new Map<number, SolverWorkerRequest>();
  const messageListeners = new Set<
    (event: MessageEvent<SolverWorkerResponse>) => void
  >();
  const errorListeners = new Set<(event: ErrorEvent) => void>();
  const messageErrorListeners = new Set<
    (event: MessageEvent<unknown>) => void
  >();
  const state = { terminated: false };

  const worker: SolverWorkerLike = {
    postMessage: (message) => {
      // eslint-disable-next-line functional/immutable-data -- Record posted worker messages in test double.
      posted.set(posted.size, message);
    },
    addEventListener: ((
      type: string,
      listener:
        | ((event: MessageEvent<SolverWorkerResponse>) => void)
        | ((event: ErrorEvent) => void)
        | ((event: MessageEvent<unknown>) => void),
    ) => {
      if (type === "message") {
        // eslint-disable-next-line functional/immutable-data -- Register test listener.
        messageListeners.add(
          listener as (event: MessageEvent<SolverWorkerResponse>) => void,
        );
      } else if (type === "error") {
        // eslint-disable-next-line functional/immutable-data -- Register test listener.
        errorListeners.add(listener as (event: ErrorEvent) => void);
      } else if (type === "messageerror") {
        // eslint-disable-next-line functional/immutable-data -- Register test listener.
        messageErrorListeners.add(
          listener as (event: MessageEvent<unknown>) => void,
        );
      }
    }) as SolverWorkerLike["addEventListener"],
    terminate: () => {
      // eslint-disable-next-line functional/immutable-data -- Track worker termination in test double.
      state.terminated = true;
    },
  };

  return {
    worker,
    posted,
    state,
    emitMessage: (data: SolverWorkerResponse) => {
      messageListeners.forEach((fn) =>
        fn(new MessageEvent("message", { data })),
      );
    },
    emitError: (message: string) => {
      errorListeners.forEach((fn) => fn(new ErrorEvent("error", { message })));
    },
    emitMessageError: () => {
      messageErrorListeners.forEach((fn) =>
        fn(new MessageEvent("messageerror")),
      );
    },
  };
};

describe("buildSolverItems", () => {
  test("expands hard, max, and auto constraints into PackInput items", () => {
    const { template, space } = createTestSpace([
      createSpaceConstraint(firstBin.id, 2, 0, 3),
      createSpaceConstraint(secondBin.id, 0, 0),
    ]);

    const items = buildSolverItems(space, template, [firstBin, secondBin]);

    expect(items.filter((item) => item.id === firstBin.id)).toHaveLength(3);
    expect(
      items.filter((item) => item.id === secondBin.id).length,
    ).toBeGreaterThan(0);
  });

  test("filters out bins taller than the space template", () => {
    const { template, space } = createTestSpace([
      createSpaceConstraint(firstBin.id, 1, 0),
    ]);
    const shallowTemplate = { ...template, h: 0.1 };

    const items = buildSolverItems(space, shallowTemplate, [firstBin]);
    expect(items).toEqual([]);
  });
});

describe("createSolverClient", () => {
  test("dispatches SOLVE_SPACE and forwards SOLVE_SPACE_RESULT to store actions", () => {
    const workers = new Map<number, ReturnType<typeof createFakeWorker>>();
    const started = new Map<number, readonly [string, string]>();
    const events = new Map<
      number,
      readonly [SolverWorkerEvent, string | undefined]
    >();
    const ids = ["req-1", "req-2"] as const;

    const client = createSolverClient({
      createWorker: () => {
        const fake = createFakeWorker();
        // eslint-disable-next-line functional/immutable-data -- Collect created test workers.
        workers.set(workers.size, fake);
        return fake.worker;
      },
      catalog: [firstBin],
      randomUUID: () => ids[started.size] ?? "req-extra",
    });

    const { template, space } = createTestSpace([
      createSpaceConstraint(firstBin.id, 1, 0, 2),
    ]);
    const actions = {
      startSolverRun: (spaceId: string, requestId: string) => {
        // eslint-disable-next-line functional/immutable-data -- Record action calls in test.
        started.set(started.size, [spaceId, requestId]);
      },
      handleSolverEvent: (event: SolverWorkerEvent, spaceId?: string) => {
        // eslint-disable-next-line functional/immutable-data -- Record action calls in test.
        events.set(events.size, [event, spaceId]);
      },
    };

    expect(client.solveSpace(space, template, actions)).toBe(true);
    expect([...started.values()]).toEqual([[space.id, "req-1"]]);
    expect(workers.size).toBe(1);
    expect(workers.get(0)!.posted.size).toBe(1);
    expect(workers.get(0)!.posted.get(0)!.type).toBe("SOLVE_SPACE");

    workers.get(0)!.emitMessage({
      type: "SOLVE_SPACE_RESULT",
      requestId: "req-1",
      status: "OPTIMAL",
      wallTimeMs: 42,
    });

    expect(events.size).toBe(1);
    expect(events.get(0)![0].status).toBe("OPTIMAL");
    expect(events.get(0)![1]).toBe(space.id);

    // Second solve reuses the warm idle worker instead of spawning a new one.
    expect(client.solveSpace(space, template, actions)).toBe(true);
    expect(workers.size).toBe(1);
    expect(workers.get(0)!.posted.size).toBe(2);
  });

  test("terminates in-flight worker when superseded or cancelled", () => {
    const workers = new Map<number, ReturnType<typeof createFakeWorker>>();
    const ids = ["req-1", "req-2"] as const;

    const client = createSolverClient({
      createWorker: () => {
        const fake = createFakeWorker();
        // eslint-disable-next-line functional/immutable-data -- Collect created test workers.
        workers.set(workers.size, fake);
        return fake.worker;
      },
      catalog: [firstBin],
      randomUUID: () => ids[workers.size - 1] ?? "req-extra",
    });

    const { template, space } = createTestSpace([
      createSpaceConstraint(firstBin.id, 1, 0),
    ]);
    const actions = {
      startSolverRun: () => {},
      handleSolverEvent: () => {},
    };

    client.solveSpace(space, template, actions);
    expect(workers.get(0)!.state.terminated).toBe(false);

    client.solveSpace(space, template, actions);
    expect(workers.get(0)!.state.terminated).toBe(true);
    expect(workers.size).toBe(2);
    expect(workers.get(1)!.state.terminated).toBe(false);

    client.cancelSpace(space.id);
    expect(workers.get(1)!.state.terminated).toBe(true);
  });

  test("emits error event and terminates worker on worker error", () => {
    const fake = createFakeWorker();
    const events = new Map<number, SolverWorkerEvent>();

    const client = createSolverClient({
      createWorker: () => fake.worker,
      catalog: [firstBin],
      randomUUID: () => "req-err",
      now: () => 100,
    });

    const { template, space } = createTestSpace([
      createSpaceConstraint(firstBin.id, 1, 0),
    ]);

    client.solveSpace(space, template, {
      startSolverRun: () => {},
      handleSolverEvent: (event) => {
        // eslint-disable-next-line functional/immutable-data -- Record action calls in test.
        events.set(events.size, event);
      },
    });

    fake.emitError("WASM fetch failed");

    expect(fake.state.terminated).toBe(true);
    expect([...events.values()]).toEqual([
      {
        type: "SOLVE_SPACE_RESULT",
        requestId: "req-err",
        status: "MODEL_INVALID",
        wallTimeMs: 0,
        errorCode: "SOLVE_FAILED",
        errorMessage: "WASM fetch failed",
      },
    ]);
  });
});
