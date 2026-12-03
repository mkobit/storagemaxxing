import { expect, test } from "bun:test";
import { binId } from "./bin";
import { OPENGRID_CATALOG } from "./opengrid";

test("OPENGRID_CATALOG generates correct number of bins", () => {
  const bins = OPENGRID_CATALOG.filter((entry) => entry.kind === "bin");
  expect(bins.length).toBe(36);
});

test("includes hook and accessory bin entries", () => {
  const accessories = OPENGRID_CATALOG.filter(
    (entry) => entry.kind === "accessory",
  );

  expect(
    accessories.filter((entry) => entry.accessoryType === "hook").length,
  ).toBeGreaterThan(0);
  expect(
    accessories.filter((entry) => entry.accessoryType === "custom").length,
  ).toBeGreaterThan(0);
});

test("openGrid 2x2x1 bin has the correct dimensions", () => {
  const bin2x2x1 = OPENGRID_CATALOG.find((b) => b.id === "opengrid-2x2x1");
  expect(bin2x2x1).toBeDefined();

  if (bin2x2x1) {
    // Nominal: W=56mm, D=56mm, H=28mm
    expect(bin2x2x1.nominal.w).toBeCloseTo(56 / 25.4, 4);
    expect(bin2x2x1.nominal.l).toBeCloseTo(56 / 25.4, 4);
    expect(bin2x2x1.nominal.h).toBeCloseTo(28 / 25.4, 4);

    // Actual: W=53mm, D=53mm, H=28mm (3mm divider thickness subtracted from W/D only)
    expect(bin2x2x1.actual.w).toBeCloseTo(53 / 25.4, 4);
    expect(bin2x2x1.actual.l).toBeCloseTo(53 / 25.4, 4);
    expect(bin2x2x1.actual.h).toBeCloseTo(28 / 25.4, 4);

    // Tolerance: W=3mm, D=3mm, H=0mm
    expect(bin2x2x1.tolerance.w).toBeCloseTo(3 / 25.4, 4);
    expect(bin2x2x1.tolerance.l).toBeCloseTo(3 / 25.4, 4);
    expect(bin2x2x1.tolerance.h).toBeCloseTo(0, 4);
  }
});

test("openGrid 3 units and Gridfinity 2 units both span 84mm", () => {
  const bin3x1x1 = OPENGRID_CATALOG.find((b) => b.id === "opengrid-3x1x1");
  expect(bin3x1x1).toBeDefined();

  if (bin3x1x1) {
    // 3 openGrid units (3 x 28mm) == 2 Gridfinity units (2 x 42mm) == 84mm
    expect(bin3x1x1.nominal.w).toBeCloseTo(84 / 25.4, 4);
  }
});

test("preserves all legacy opengrid-* bin and accessory IDs", () => {
  const footprints = [
    [1, 1],
    [1, 2],
    [2, 1],
    [2, 2],
    [1, 3],
    [3, 1],
    [2, 3],
    [3, 2],
    [3, 3],
  ] as const;
  const heights = [1, 2, 3, 4] as const;

  const expectedIds = [
    ...footprints.flatMap(([w, d]) =>
      heights.map((h) => binId(`opengrid-${w}x${d}x${h}`)),
    ),
    binId("opengrid-hook-1x1"),
    binId("opengrid-accessory-bin-2x2x1"),
  ];

  const actualIds = new Set(OPENGRID_CATALOG.map((entry) => entry.id));
  expect(OPENGRID_CATALOG.length).toBe(38);
  expect(actualIds).toEqual(new Set(expectedIds));
});
