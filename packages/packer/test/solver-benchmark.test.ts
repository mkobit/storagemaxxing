import { describe, expect, test } from "bun:test";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { create, fromBinary, toBinary } from "@bufbuild/protobuf";
import type { PlacedBin } from "@storagemaxxing/assembly/PlacedBin";
import { createSpaceConstraint } from "@storagemaxxing/assembly/SpaceConstraint";
import {
  createSpaceTemplate,
  type SpaceTemplate,
} from "@storagemaxxing/assembly/SpaceTemplate";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { inches } from "@storagemaxxing/geometry/Inches";
import { buildCpModel } from "../src/cpModelBuilder";
import { decodeCpResponse } from "../src/cpResponseDecoder";
import {
  CpModelProtoSchema,
  CpSolverResponseSchema,
} from "../src/gen/ortools/sat/cp_model_pb";
import { SatParametersSchema } from "../src/gen/ortools/sat/sat_parameters_pb";
import { getEffectiveFootprint } from "../src/geometryUtils";
import { packSpace } from "../src/packer";
import { createPackInputBasic, type PackInput } from "../src/PackInput";
import {
  invokeSolveProto,
  type OrToolsSatWasmExports,
} from "../src/wasmLoader";

const PUBLIC_DIR = path.resolve(import.meta.dir, "../../../apps/web/public");

type EmscriptenModule = {
  readonly _SolveProto: OrToolsSatWasmExports["SolveProto"];
  readonly _FreeBuffer: OrToolsSatWasmExports["FreeBuffer"];
  readonly _malloc: OrToolsSatWasmExports["malloc"];
  readonly _free: OrToolsSatWasmExports["free"];
  readonly HEAPU8: Uint8Array;
};

type EmscriptenFactory = (options: {
  readonly wasmBinary: ArrayBuffer;
  readonly locateFile?: (file: string) => string;
}) => Promise<EmscriptenModule>;

const loadOrToolsExports = async (): Promise<OrToolsSatWasmExports> => {
  const bytes = await readFile(path.join(PUBLIC_DIR, "ortools-sat.wasm"));
  const wasmBinary = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  );
  if (!(wasmBinary instanceof ArrayBuffer)) {
    throw new Error("Expected ArrayBuffer for ortools-sat.wasm");
  }
  const mod: unknown = await import(path.join(PUBLIC_DIR, "ortools-sat.js"));
  if (
    typeof mod !== "object" ||
    mod === null ||
    !("default" in mod) ||
    typeof mod.default !== "function"
  ) {
    throw new Error("Invalid ortools-sat.js module");
  }
  const factory = mod.default as EmscriptenFactory;
  const em = await factory({
    wasmBinary,
    locateFile: (file) => path.join(PUBLIC_DIR, file),
  });
  return {
    SolveProto: em._SolveProto,
    FreeBuffer: em._FreeBuffer,
    malloc: em._malloc,
    free: em._free,
    memory: {
      get buffer(): ArrayBuffer {
        const buf = em.HEAPU8.buffer;
        if (buf instanceof ArrayBuffer) return buf;
        throw new Error("Expected non-shared ArrayBuffer from HEAPU8");
      },
    },
  };
};

const computePackingDensity = (
  placedBins: readonly PlacedBin[],
  itemsById: ReadonlyMap<string, PackInput>,
  space: SpaceTemplate,
): number => {
  const spaceArea = (space.w ?? 0) * (space.l ?? 0);
  if (spaceArea <= 0) return 0;
  const placedArea = placedBins.reduce((sum, placed) => {
    const item = itemsById.get(placed.binId);
    if (!item) return sum;
    const fp = getEffectiveFootprint(item);
    return sum + fp.w * fp.l;
  }, 0);
  return placedArea / spaceArea;
};

const countObstacleOverlaps = (
  placedBins: readonly PlacedBin[],
  itemsById: ReadonlyMap<string, PackInput>,
  space: SpaceTemplate,
): number =>
  placedBins.reduce((overlaps, placed) => {
    const item = itemsById.get(placed.binId);
    if (!item) return overlaps;
    const fp = getEffectiveFootprint(item);
    const x0 = placed.origin[0] ?? 0;
    const z0 = placed.origin[2] ?? 0;
    const x1 = x0 + fp.w;
    const z1 = z0 + fp.l;
    const hitsObstacle = (space.obstacles ?? []).some((obs) => {
      const ox0 = obs.x;
      const oz0 = obs.z;
      const ox1 = ox0 + obs.w;
      const oz1 = oz0 + obs.l;
      return x0 < ox1 && ox0 < x1 && z0 < oz1 && oz0 < z1;
    });
    return hitsObstacle ? overlaps + 1 : overlaps;
  }, 0);

const runLayer2CpSat = (
  exports: OrToolsSatWasmExports,
  space: SpaceTemplate,
  items: readonly PackInput[],
) => {
  const started = performance.now();
  const model = buildCpModel(space, items, { objectiveMode: "area" });
  const params = create(SatParametersSchema, {
    numSearchWorkers: 1,
    maxTimeInSeconds: 5,
    randomSeed: 42,
  });
  const solveResult = invokeSolveProto(
    exports,
    toBinary(CpModelProtoSchema, model),
    toBinary(SatParametersSchema, params),
  );
  if (!solveResult.ok) {
    throw new Error(solveResult.error.message);
  }
  const response = fromBinary(
    CpSolverResponseSchema,
    solveResult.responseBytes,
  );
  const result = decodeCpResponse(response, items, space, model);
  const latencyMs = performance.now() - started;
  return { result, latencyMs };
};

describe("Layer 1 (MaxRects) vs Layer 2 (OR-Tools CP-SAT) benchmark", () => {
  test("compares latency, packing density, and obstacle avoidance metrics", async () => {
    const exports = await loadOrToolsExports();

    const items: readonly PackInput[] = [
      createPackInputBasic("bin-2x3", 2, 3, 2),
      createPackInputBasic("bin-2x3", 2, 3, 2),
      createPackInputBasic("bin-2x3", 2, 3, 2),
      createPackInputBasic("bin-4x3", 4, 3, 2),
      createPackInputBasic("bin-4x3", 4, 3, 2),
      createPackInputBasic("bin-3x4", 3, 4, 2),
    ];
    const itemsById = new Map(items.map((item) => [item.id, item]));
    const constraints = [
      createSpaceConstraint("bin-2x3", 0, 3, 3),
      createSpaceConstraint("bin-4x3", 0, 2, 2),
      createSpaceConstraint("bin-3x4", 0, 1, 1),
    ];

    const clearSpace = createSpaceTemplate(
      "benchmark-clear",
      createDimensions3D(12, 10, 4),
      "top",
    );

    const l1Start = performance.now();
    const l1Clear = packSpace(
      clearSpace,
      [items[0]!, items[3]!, items[5]!],
      constraints,
    );
    const l1LatencyMs = performance.now() - l1Start;
    const l2Clear = runLayer2CpSat(exports, clearSpace, items);

    const l1Density = computePackingDensity(
      l1Clear.placedBins,
      itemsById,
      clearSpace,
    );
    const l2Density = computePackingDensity(
      l2Clear.result.placedBins,
      itemsById,
      clearSpace,
    );

    expect(l1LatencyMs).toBeGreaterThanOrEqual(0);
    expect(l2Clear.latencyMs).toBeGreaterThan(0);
    expect(l1Density).toBeGreaterThan(0);
    expect(l2Density).toBeGreaterThan(0);
    expect(l2Clear.result.validity).toBe("valid");

    const obstructedSpace: SpaceTemplate = {
      ...createSpaceTemplate(
        "benchmark-obstructed",
        createDimensions3D(12, 10, 4),
        "top",
      ),
      obstacles: [
        {
          x: inches(4),
          y: inches(0),
          z: inches(3),
          w: inches(4),
          l: inches(4),
          h: inches(4),
          label: "Center latch post",
          permanent: true,
        },
      ],
    };

    const l2Obstructed = runLayer2CpSat(exports, obstructedSpace, items);
    const l2Overlaps = countObstacleOverlaps(
      l2Obstructed.result.placedBins,
      itemsById,
      obstructedSpace,
    );

    expect(l2Obstructed.result.placedBins.length).toBeGreaterThan(0);
    expect(l2Overlaps).toBe(0);
  });
});
