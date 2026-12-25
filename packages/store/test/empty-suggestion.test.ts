import { describe, expect, test } from "bun:test";
import { createSpaceTemplate } from "@storagemaxxing/assembly/SpaceTemplate";
import { binId, type BinSpec } from "@storagemaxxing/catalog/bin";
import { createDimensions3D } from "@storagemaxxing/geometry/Dimensions3D";
import { explainEmptyStrategy } from "../src/layoutSelectors";

const bin = (w: number, l: number, h: number): BinSpec => ({
  id: binId(`akromils-${w}-${l}-${h}`),
  name: "Synthetic bin",
  sku: "SYN",
  vendor: "Test",
  system: "akromils",
  catalogSource: "builtin",
  kind: "bin",
  nominal: createDimensions3D(w, l, h),
  actual: createDimensions3D(w, l, h),
  tolerance: createDimensions3D(0, 0, 0),
});

const space = createSpaceTemplate("s", createDimensions3D(10, 10, 3), "top");

describe("explainEmptyStrategy", () => {
  test("reports the shortest bin when every bin is too tall", () => {
    expect(
      explainEmptyStrategy(space, "akromils", [bin(2, 2, 5), bin(2, 2, 4)]),
    ).toEqual({ kind: "too-tall", shortestBinHeight: 4, spaceHeight: 3 });
  });

  test("reports footprint when the bins that are low enough do not fit", () => {
    expect(
      explainEmptyStrategy(space, "akromils", [bin(12, 2, 2), bin(2, 2, 5)]),
    ).toEqual({ kind: "too-large" });
  });

  test("reports a system that has no bins to install", () => {
    expect(explainEmptyStrategy(space, "schaller", [bin(2, 2, 2)])).toEqual({
      kind: "no-compatible-bins",
    });
  });
});
