import { describe, expect, it } from "bun:test";
import { ALL_BINS, findBinById } from "@storagemaxxing/catalog/lookup";
import { binId } from "@storagemaxxing/catalog/bin";
import { formatBinSize } from "./layoutMarks";

const sizeOf = (id: string): string => {
  const spec = findBinById(ALL_BINS, binId(id));
  if (!spec) throw new Error(`no bin ${id}`);
  return formatBinSize(spec);
};

describe("formatBinSize", () => {
  it("gives grid units for a grid system", () => {
    expect(sizeOf("gridfinity-2x2x2")).toBe("2×2");
    expect(sizeOf("gridfinity-label-2x1")).toBe("2×1");
  });

  it("gives inches for a system without a grid", () => {
    expect(sizeOf("schaller-1x1x2")).toMatch(/^[0-9.]+×[0-9.]+ in$/);
  });
});
