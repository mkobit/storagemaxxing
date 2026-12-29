import { describe, expect, test } from "bun:test";
import { micrometres } from "./Micrometres";
import { createRect, rectBottom, rectRight, type Rect } from "./Outline";
import { rectsOverlap } from "./Partition";
import {
  intersectRegions,
  outlineContains,
  outlineContainsPoint,
  outlineRegion,
  outlinesOverlap,
  regionArea,
  regionContains,
  regionPieces,
  subtractRegion,
  type Region,
} from "./Region";

const r = (x: number, y: number, w: number, h: number): Rect =>
  createRect(micrometres(x), micrometres(y), micrometres(w), micrometres(h));

const at = (x: number, y: number) => ({
  x: micrometres(x),
  y: micrometres(y),
});

const drawer = outlineRegion(r(0, 0, 100, 100));

/** An L: the drawer without its front left quarter. */
const ell = subtractRegion(drawer, [r(0, 0, 50, 50)]);

describe("outlines", () => {
  test.each([
    ["inside", r(10, 10, 20, 20), true, true],
    ["on the edge", r(0, 0, 100, 10), true, true],
    ["the same", r(0, 0, 100, 100), true, true],
    ["partly outside", r(90, 0, 20, 20), true, false],
    ["around it", r(-1, -1, 200, 200), true, false],
    ["touching", r(100, 0, 10, 100), false, false],
    ["apart", r(200, 0, 10, 10), false, false],
  ])("an outline that is %s", (_, outline, overlaps, contained) => {
    const outer = r(0, 0, 100, 100);
    expect(outlinesOverlap(outer, outline)).toBe(overlaps);
    expect(outlinesOverlap(outline, outer)).toBe(overlaps);
    expect(outlineContains(outer, outline)).toBe(contained);
  });

  test("a point on a shared edge is in only one of the two", () => {
    const [left, right] = [r(0, 0, 50, 100), r(50, 0, 50, 100)];
    const both = [left, right];
    expect(both.map((o) => outlineContainsPoint(o, at(50, 0)))).toEqual([
      false,
      true,
    ]);
    expect(both.map((o) => outlineContainsPoint(o, at(0, 99)))).toEqual([
      true,
      false,
    ]);
    expect(both.some((o) => outlineContainsPoint(o, at(0, 100)))).toBe(false);
  });

  test("an outline with no area has no points", () => {
    expect(outlineRegion(r(0, 0, 0, 10))).toEqual([]);
  });
});

describe("regions", () => {
  test("an L has the area that the cut leaves, and is one piece", () => {
    expect(regionArea(ell)).toBe(7_500);
    expect(regionPieces(ell)).toHaveLength(1);
  });

  test("an L contains a rectangle that goes across its rectangles", () => {
    expect(regionContains(ell, [r(50, 0, 50, 100)])).toBe(true);
    expect(regionContains(ell, [r(0, 50, 100, 50)])).toBe(true);
    expect(regionContains(ell, [r(49, 0, 50, 100)])).toBe(false);
  });

  test("a bar through the middle leaves two pieces", () => {
    const pieces = regionPieces(subtractRegion(drawer, [r(40, 0, 20, 100)]));
    expect(pieces).toEqual([[r(0, 0, 40, 100)], [r(60, 0, 40, 100)]]);
  });

  test("a frame is one piece, and corners do not connect", () => {
    const frame = subtractRegion(drawer, [r(10, 10, 80, 80)]);
    expect(regionPieces(frame)).toHaveLength(1);
    expect(
      regionPieces([r(0, 0, 50, 50), r(50, 50, 50, 50)]).map((p) => p.length),
    ).toEqual([1, 1]);
    expect(regionPieces([])).toEqual([]);
  });
});

test("a cut and its remainder are exactly the region again", () => {
  const random = (seed: number): number => {
    const value = Math.sin(seed * 9301) * 233280;
    return value - Math.floor(value);
  };
  const box = (seed: number): Rect =>
    r(
      Math.floor(random(seed) * 90) - 10,
      Math.floor(random(seed + 0.1) * 90) - 10,
      Math.floor(random(seed + 0.2) * 60),
      Math.floor(random(seed + 0.3) * 60),
    );
  Array.from({ length: 200 }, (_, seed) => {
    const base: Region = [1, 2, 3].reduce<Region>(
      (region, at) => subtractRegion(region, outlineRegion(box(seed + at * 7))),
      drawer,
    );
    const cut = outlineRegion(box(seed + 31));
    const inside = intersectRegions(base, cut);
    const rest = subtractRegion(base, cut);
    const all = [...inside, ...rest];
    expect(regionArea(inside) + regionArea(rest)).toBe(regionArea(base));
    expect(
      all.some((a, i) => all.slice(i + 1).some((b) => rectsOverlap(a, b))),
    ).toBe(false);
    const pieces = regionPieces(base);
    expect(pieces.flat().length).toBe(base.length);
    expect(base.every((a) => rectRight(a) <= 100 && rectBottom(a) <= 100)).toBe(
      true,
    );
  });
});
