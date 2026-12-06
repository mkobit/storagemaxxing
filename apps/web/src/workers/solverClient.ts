import type {
  SpaceInstance,
  SpaceInstanceId,
} from "@storagemaxxing/assembly/SpaceInstance";
import type { SpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import type { SpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import type { BinSpec as CatalogBinSpec } from "@storagemaxxing/catalog/bin";
import { ALL_BINS } from "@storagemaxxing/catalog/lookup";
import { toPackInput, type PackInput } from "@storagemaxxing/packer/PackInput";
import { isBinInstallationAllowed } from "@storagemaxxing/store/layoutSelectors";
import type { SolverWorkerEvent } from "@storagemaxxing/store/solverActions";
import type { SolverWorkerRequest, SolverWorkerResponse } from "./solverWorker";

const MAX_CANDIDATE_INSTANCES_PER_BIN = 64;

export interface SolverWorkerLike {
  postMessage(message: SolverWorkerRequest): void;
  addEventListener(
    type: "message",
    listener: (event: MessageEvent<SolverWorkerResponse>) => void,
  ): void;
  addEventListener(type: "error", listener: (event: ErrorEvent) => void): void;
  addEventListener(
    type: "messageerror",
    listener: (event: MessageEvent<unknown>) => void,
  ): void;
  terminate(): void;
}

export type SolverStoreActions = {
  readonly startSolverRun: (
    spaceId: SpaceInstanceId,
    requestId: string,
  ) => void;
  readonly handleSolverEvent: (
    event: SolverWorkerEvent,
    spaceId?: SpaceInstanceId,
  ) => void;
};

export type SolverClientOptions = {
  readonly createWorker?: () => SolverWorkerLike;
  readonly catalog?: readonly CatalogBinSpec[];
  readonly randomUUID?: () => string;
  readonly now?: () => number;
};

const computeAreaLimit = (
  template: SpaceTemplate,
  bin: CatalogBinSpec,
): number => {
  const spaceArea = (template.w ?? 0) * (template.l ?? 0);
  if (spaceArea <= 0) return 1;
  const effectiveW = bin.actual.w + (bin.tolerance?.w ?? 0);
  const effectiveL = bin.actual.l + (bin.tolerance?.l ?? 0);
  const binArea = Math.max(0.01, effectiveW * effectiveL);
  return Math.min(
    MAX_CANDIDATE_INSTANCES_PER_BIN,
    Math.max(1, Math.floor(spaceArea / binArea)),
  );
};

const resolveCandidateCount = (
  constraint: SpaceConstraint,
  template: SpaceTemplate,
  bin: CatalogBinSpec,
): number => {
  if (constraint.mode === "off") return 0;
  if (constraint.mode === "auto") return computeAreaLimit(template, bin);
  const upperBound =
    constraint.hi !== null ? constraint.hi : computeAreaLimit(template, bin);
  return Math.min(
    MAX_CANDIDATE_INSTANCES_PER_BIN,
    Math.max(constraint.lo, upperBound),
  );
};

/**
 * Expands a space's placement constraints into candidate PackInput instances
 * for the OR-Tools CP-SAT Web Worker, filtering disallowed or too-tall bins.
 */
export const buildSolverItems = (
  space: SpaceInstance,
  template: SpaceTemplate,
  catalog?: readonly CatalogBinSpec[],
): readonly PackInput[] => {
  const resolveCatalog = catalog ?? ALL_BINS;
  const resolveBin = (binId: string): CatalogBinSpec | undefined =>
    resolveCatalog.find((bin) => bin.id === binId);

  return Object.values(space.constraints).flatMap((constraint) => {
    const bin = resolveBin(constraint.binId);
    if (!bin) return [];
    if (!isBinInstallationAllowed(bin, template.installationConstraints)) {
      return [];
    }
    if (template.h !== undefined && bin.actual.h > template.h) {
      return [];
    }
    const count = resolveCandidateCount(constraint, template, bin);
    if (count <= 0) return [];
    const packInput = toPackInput(bin);
    return Array.from({ length: count }, () => packInput);
  });
};

const defaultCreateWorker = (): SolverWorkerLike =>
  new Worker(new URL("./solverWorker.ts", import.meta.url), {
    type: "module",
  });

type ActiveSolve = {
  readonly worker: SolverWorkerLike;
  readonly spaceId: SpaceInstanceId;
  readonly requestId: string;
  readonly startedAt: number;
};

export type SolverClient = {
  readonly solveSpace: (
    space: SpaceInstance,
    template: SpaceTemplate,
    actions: SolverStoreActions,
  ) => boolean;
  readonly cancelSpace: (spaceId?: SpaceInstanceId) => void;
};

/**
 * Creates a Web Worker client that manages OR-Tools CP-SAT solve lifecycles,
 * terminating superseded or cancelled workers cleanly.
 */
export const createSolverClient = (
  options: SolverClientOptions = {},
): SolverClient => {
  const createWorker = options.createWorker ?? defaultCreateWorker;
  const catalog = options.catalog ?? ALL_BINS;
  const randomUUID = options.randomUUID ?? (() => crypto.randomUUID());
  const now = options.now ?? (() => performance.now());

  const activeByKey = new Map<string, ActiveSolve>();
  const idleWorkers = new Map<string, SolverWorkerLike>();

  const terminateWorker = (key: string): void => {
    const active = activeByKey.get(key);
    if (active) {
      active.worker.terminate();
      // eslint-disable-next-line functional/immutable-data -- Clear terminated active worker entry.
      activeByKey.delete(key);
    }
    const idle = idleWorkers.get(key);
    if (idle) {
      idle.terminate();
      // eslint-disable-next-line functional/immutable-data -- Clear terminated idle worker entry.
      idleWorkers.delete(key);
    }
  };

  const cancelSpace = (spaceId?: SpaceInstanceId): void => {
    const active = activeByKey.get("solver");
    if (!active) return;
    if (spaceId !== undefined && active.spaceId !== spaceId) return;
    terminateWorker("solver");
  };

  const solveSpace = (
    space: SpaceInstance,
    template: SpaceTemplate,
    actions: SolverStoreActions,
  ): boolean => {
    const items = buildSolverItems(space, template, catalog);
    if (items.length === 0) return false;

    // Terminate any in-flight solve so a synchronous native search does not block the new request.
    if (activeByKey.has("solver")) {
      terminateWorker("solver");
    }

    const requestId = randomUUID();
    const startedAt = now();
    actions.startSolverRun(space.id, requestId);

    const existingIdle = idleWorkers.get("solver");
    // eslint-disable-next-line functional/immutable-data -- Reuse or allocate a single worker instance.
    idleWorkers.delete("solver");

    const worker = existingIdle ?? createWorker();
    const active: ActiveSolve = {
      worker,
      spaceId: space.id,
      requestId,
      startedAt,
    };
    // eslint-disable-next-line functional/immutable-data -- Track active solve for cancellation and stale-event filtering.
    activeByKey.set("solver", active);

    if (!existingIdle) {
      worker.addEventListener("message", (event) => {
        const current = activeByKey.get("solver");
        if (!current || current.requestId !== event.data.requestId) return;
        // eslint-disable-next-line functional/immutable-data -- Transition worker from active to idle upon completion.
        activeByKey.delete("solver");
        // eslint-disable-next-line functional/immutable-data -- Keep worker warm for subsequent solves with cached WASM module.
        idleWorkers.set("solver", worker);
        actions.handleSolverEvent(event.data, current.spaceId);
      });

      worker.addEventListener("error", (event) => {
        const current = activeByKey.get("solver");
        if (!current) return;
        terminateWorker("solver");
        actions.handleSolverEvent(
          {
            type: "SOLVE_SPACE_RESULT",
            requestId: current.requestId,
            status: "MODEL_INVALID",
            wallTimeMs: Math.max(0, now() - current.startedAt),
            errorCode: "SOLVE_FAILED",
            errorMessage: event.message || "Solver worker error",
          },
          current.spaceId,
        );
      });

      worker.addEventListener("messageerror", () => {
        const current = activeByKey.get("solver");
        if (!current) return;
        terminateWorker("solver");
        actions.handleSolverEvent(
          {
            type: "SOLVE_SPACE_RESULT",
            requestId: current.requestId,
            status: "MODEL_INVALID",
            wallTimeMs: Math.max(0, now() - current.startedAt),
            errorCode: "INVALID_RESPONSE",
            errorMessage: "Failed to deserialize solver worker response",
          },
          current.spaceId,
        );
      });
    }

    const request: SolverWorkerRequest = {
      type: "SOLVE_SPACE",
      requestId,
      spaceTemplate: template,
      items,
    };
    worker.postMessage(request);
    return true;
  };

  return { solveSpace, cancelSpace };
};

export const defaultSolverClient = createSolverClient();
