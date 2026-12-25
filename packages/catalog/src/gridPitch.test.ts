import { describe, expect, it } from "bun:test";
import { findGridPitch, GRID_PITCH_MM } from "./gridPitch";
import { ALL_BINS } from "./lookup";

describe("findGridPitch", () => {
  it("has no pitch for a system without a grid", () => {
    expect(findGridPitch("schaller")).toBeUndefined();
    expect(findGridPitch("akromils")).toBeUndefined();
  });

  it("divides every footprint of a grid system into whole units", () => {
    const offGrid = ALL_BINS.filter((bin) => {
      const pitch = findGridPitch(bin.system);
      if (pitch === undefined) return false;
      return [bin.nominal.w, bin.nominal.l].some(
        (side) => Math.abs(side / pitch - Math.round(side / pitch)) > 1e-9,
      );
    });
    expect(Object.keys(GRID_PITCH_MM)).toEqual(["gridfinity", "opengrid"]);
    expect(offGrid).toEqual([]);
  });
});
