import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fromBinary } from "@bufbuild/protobuf";
import type { PlacedBin } from "@storagemaxxing/assembly/PlacedBin";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { createPackInputBasic } from "@storagemaxxing/packer/PackInput";
import {
  CpSolverResponseSchema,
  CpSolverStatus,
} from "@storagemaxxing/packer/gen/ortools/sat/cp_model_pb";
import type {
  OrToolsSatModule,
  WasmLoadResult,
} from "@storagemaxxing/packer/wasmLoader";
import {
  createSolverWorkerHandler,
  instantiateSolverBinary,
  type EmscriptenModuleFactory,
  type SolverWorkerRequest,
  type SolverWorkerResponse,
} from "./solverWorker";

const PUBLIC_DIR = path.resolve(import.meta.dir, "../../public");

const isFactory = (value: unknown): value is EmscriptenModuleFactory =>
  typeof value === "function";

const loadDeployedSolver = async (): Promise<WasmLoadResult> => {
  const bytes = await readFile(path.join(PUBLIC_DIR, "ortools-sat.wasm"));
  const wasmBinary = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
  if (!(wasmBinary instanceof ArrayBuffer)) {
    throw new Error("Expected ArrayBuffer for ortools-sat.wasm");
  }
  return instantiateSolverBinary(wasmBinary, async () => {
    const jsPath = path.join(PUBLIC_DIR, "ortools-sat.js");
    const mod: unknown = await import(jsPath);
    if (
      typeof mod === "object" &&
      mod !== null &&
      "default" in mod &&
      isFactory(mod.default)
    ) {
      return mod.default;
    }
    throw new Error("Missing default factory in ortools-sat.js");
  });
};

const createReceiver = () => {
  const messages = new Map<number, SolverWorkerResponse>();
  const post = (
    response: SolverWorkerResponse,
    transfer: readonly ArrayBuffer[],
  ): void => {
    // eslint-disable-next-line functional/immutable-data -- Collect posted worker responses in test order.
    messages.set(
      messages.size,
      structuredClone(response, { transfer: [...transfer] }),
    );
  };
  return { messages, post };
};

const assertValidNonOverlappingLayout = (
  placedBins: readonly PlacedBin[],
  dimsById: ReadonlyMap<string, readonly [number, number]>,
  spaceW: number,
  spaceL: number,
): void => {
  const rects = placedBins.map((placed) => {
    const [w, l] = dimsById.get(placed.binId) ?? [0, 0];
    const x = placed.origin[0] ?? -1;
    const z = placed.origin[2] ?? -1;
    expect(x).toBeGreaterThanOrEqual(0);
    expect(z).toBeGreaterThanOrEqual(0);
    expect(x + w).toBeLessThanOrEqual(spaceW);
    expect(z + l).toBeLessThanOrEqual(spaceL);
    return { x, z, w, l };
  });

  rects.forEach((a, i) => {
    rects.slice(i + 1).forEach((b) => {
      const separated =
        a.x + a.w <= b.x ||
        b.x + b.w <= a.x ||
        a.z + a.l <= b.z ||
        b.z + b.l <= a.z;
      expect(separated).toBe(true);
    });
  });
};

const createTrackedModule = (baseModule: OrToolsSatModule) => {
  const liveInputs = new Set<number>();
  const liveOutputs = new Set<number>();
  // [0]=malloc, [1]=free, [2]=SolveProto, [3]=FreeBuffer
  const counters = new Int32Array(4);
  const trackedModule: OrToolsSatModule = {
    ...baseModule,
    exports: {
      ...baseModule.exports,
      malloc: (size: number): number => {
        const ptr = baseModule.exports.malloc(size);
        if (ptr !== 0) {
          // eslint-disable-next-line functional/immutable-data -- Track native allocation lifecycle in test.
          liveInputs.add(ptr);
          Atomics.add(counters, 0, 1);
        }
        return ptr;
      },
      free: (ptr: number): void => {
        baseModule.exports.free(ptr);
        // eslint-disable-next-line functional/immutable-data -- Track native allocation release in test.
        liveInputs.delete(ptr);
        Atomics.add(counters, 1, 1);
      },
      SolveProto: (
        ...args: readonly [number, number, number, number, number]
      ): number => {
        const ptr = baseModule.exports.SolveProto(...args);
        if (ptr !== 0) {
          // eslint-disable-next-line functional/immutable-data -- Track native response buffer lifecycle in test.
          liveOutputs.add(ptr);
          Atomics.add(counters, 2, 1);
        }
        return ptr;
      },
      FreeBuffer: (ptr: number): void => {
        baseModule.exports.FreeBuffer(ptr);
        // eslint-disable-next-line functional/immutable-data -- Track native response buffer release in test.
        liveOutputs.delete(ptr);
        Atomics.add(counters, 3, 1);
      },
    },
  };
  return { trackedModule, liveInputs, liveOutputs, counters };
};

describe("solver worker integration (real OR-Tools CP-SAT WASM)", () => {
  test("solves a real CP-SAT packing model to a valid canonical layout", async () => {
    const output = createReceiver();
    const handle = createSolverWorkerHandler(output.post, loadDeployedSolver);

    const request: SolverWorkerRequest = {
      type: "SOLVE_SPACE",
      requestId: "b7c82d63-1e24-4f25-a961-99e7c5a1a101",
      spaceTemplate: createSpaceTemplate(
        "drawer",
        createDimensions3D(12, 10, 4),
        "top",
      ),
      items: [
        createPackInputBasic("bin-a", 2, 3, 1),
        createPackInputBasic("bin-a", 2, 3, 1),
        createPackInputBasic("bin-b", 4, 3, 1),
      ],
      parameters: {
        maxTimeInSeconds: 5,
        numWorkers: 1,
        randomSeed: 42,
        logSearchProgress: false,
      },
    };

    await handle(request);

    expect(output.messages.size).toBe(1);
    const result = output.messages.get(0);
    expect(result).toMatchObject({
      type: "SOLVE_SPACE_RESULT",
      requestId: request.requestId,
      status: "OPTIMAL",
      packingResult: {
        validity: "valid",
        metrics: {
          placedCounts: { "bin-a": 2, "bin-b": 1 },
          failures: [],
        },
      },
    });
    expect(result?.errorCode).toBeUndefined();
    expect(result?.responseBuffer).toBeInstanceOf(ArrayBuffer);
    if (!result?.responseBuffer || !result.packingResult) {
      throw new Error("Expected responseBuffer and packingResult");
    }

    expect(result.packingResult.placedBins).toHaveLength(3);
    const decoded = fromBinary(
      CpSolverResponseSchema,
      new Uint8Array(result.responseBuffer),
    );
    expect(decoded.status).toBe(CpSolverStatus.OPTIMAL);

    assertValidNonOverlappingLayout(
      result.packingResult.placedBins,
      new Map([
        ["bin-a", [2, 3]],
        ["bin-b", [4, 3]],
      ]),
      12,
      10,
    );
  });

  test("releases all native input and response buffers across repeated solves", async () => {
    const loaded = await loadDeployedSolver();
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    const { trackedModule, liveInputs, liveOutputs, counters } =
      createTrackedModule(loaded.module);
    const output = createReceiver();
    const handle = createSolverWorkerHandler(output.post, () =>
      Promise.resolve({ ok: true, module: trackedModule }),
    );

    const requests: readonly SolverWorkerRequest[] = [
      {
        type: "SOLVE_SPACE",
        requestId: "11111111-1111-4111-8111-111111111111",
        spaceTemplate: createSpaceTemplate(
          "drawer",
          createDimensions3D(10, 10, 4),
          "top",
        ),
        items: [createPackInputBasic("bin-a", 3, 4, 1)],
      },
      {
        type: "SOLVE_SPACE",
        requestId: "22222222-2222-4222-8222-222222222222",
        spaceTemplate: createSpaceTemplate(
          "drawer",
          createDimensions3D(5, 5, 4),
          "top",
        ),
        items: [createPackInputBasic("bin-too-big", 10, 10, 1)],
      },
      {
        type: "SOLVE_SPACE",
        requestId: "33333333-3333-4333-8333-333333333333",
        spaceTemplate: createSpaceTemplate(
          "drawer",
          createDimensions3D(12, 10, 4),
          "top",
        ),
        items: [
          createPackInputBasic("bin-a", 2, 3, 1),
          createPackInputBasic("bin-b", 4, 5, 1),
        ],
      },
    ];

    await requests.reduce(async (previous, req) => {
      await previous;
      await handle(req);
      expect(liveInputs.size).toBe(0);
      expect(liveOutputs.size).toBe(0);
    }, Promise.resolve());

    expect(output.messages.size).toBe(3);
    expect(output.messages.get(0)).toMatchObject({
      status: "OPTIMAL",
      packingResult: { validity: "valid" },
    });
    expect(output.messages.get(1)).toMatchObject({
      status: "OPTIMAL",
      packingResult: { placedBins: [], validity: "partial" },
    });
    expect(output.messages.get(2)).toMatchObject({
      status: "OPTIMAL",
      packingResult: { validity: "valid" },
    });

    expect(counters[0]).toBe(counters[1]);
    expect(counters[2]).toBe(3);
    expect(counters[3]).toBe(3);
  });
});
