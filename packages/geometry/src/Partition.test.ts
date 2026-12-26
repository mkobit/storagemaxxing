import { describe, expect, test } from "bun:test";
import { micrometres, mmToUm } from "./Micrometres";
import { createRect, rectArea, type Rect } from "./Outline";
import {
  intersectRects,
  partitionSpace,
  rectContains,
  rectsOverlap,
  subtractRect,
  subtractRects,
} from "./Partition";

const r = (x: number, y: number, w: number, h: number): Rect =>
  createRect(micrometres(x), micrometres(y), micrometres(w), micrometres(h));

const assertExactDisjointPartition = (
  container: Rect,
  rects: readonly Rect[],
): void => {
  rects.forEach((a, i) => {
    expect(rectArea(a)).toBeGreaterThan(0);
    expect(rectContains(container, a)).toBe(true);
    rects.slice(i + 1).forEach((b) => {
      expect(intersectRects(a, b)).toBeNull();
    });
  });
  const total = rects.reduce((sum, rect) => sum + rectArea(rect), 0);
  expect(total).toBe(rectArea(container));
};

describe("Partition", () => {
  test("detects overlap, containment, and intersection", () => {
    const container = r(0, 0, 100, 100);
    const touching = r(100, 0, 50, 100);
    const inside = r(10, 20, 30, 40);
    const overlapping = r(50, 50, 100, 100);

    expect(rectsOverlap(container, touching)).toBe(false);
    expect(intersectRects(container, touching)).toBeNull();
    expect(rectContains(container, inside)).toBe(true);
    expect(rectContains(container, overlapping)).toBe(false);
    expect(rectsOverlap(container, overlapping)).toBe(true);
    expect(intersectRects(container, overlapping)).toEqual(r(50, 50, 50, 50));
  });

  test("subtractRect uses deterministic horizontal-owns-corner ownership", () => {
    const base = r(0, 0, 100, 80);
    const cut = r(20, 15, 30, 25);

    const strips = subtractRect(base, cut);
    expect(strips).toEqual([
      // Top strip: full width, owns top-left and top-right corners
      r(0, 0, 100, 15),
      // Bottom strip: full width, owns bottom-left and bottom-right corners
      r(0, 40, 100, 40),
      // Left strip: trimmed vertically to the cut
      r(0, 15, 20, 25),
      // Right strip: trimmed vertically to the cut
      r(50, 15, 50, 25),
    ]);
    assertExactDisjointPartition(base, [cut, ...strips]);
  });

  test("subtractRect handles edge, disjoint, full-cover, and empty cases", () => {
    const base = r(0, 0, 100, 80);
    expect(subtractRect(base, r(120, 0, 10, 10))).toEqual([base]);
    expect(subtractRect(base, r(0, 0, 100, 80))).toEqual([]);
    expect(subtractRect(base, r(-10, -10, 200, 200))).toEqual([]);
    expect(subtractRect(r(0, 0, 0, 80), r(0, 0, 10, 10))).toEqual([]);
  });

  test("subtractRects and partitionSpace achieve 100% coverage with 0 µm² overlap", () => {
    const drawer = createRect(mmToUm(0), mmToUm(0), mmToUm(400), mmToUm(300));
    const cuts: readonly Rect[] = [
      // Non-overlapping bin
      createRect(mmToUm(0), mmToUm(0), mmToUm(42), mmToUm(84)),
      // Overlapping bin (clipped cleanly against already-covered space)
      createRect(mmToUm(21), mmToUm(42), mmToUm(84), mmToUm(42)),
      // Partially outside the drawer
      createRect(mmToUm(350), mmToUm(250), mmToUm(100), mmToUm(100)),
      // Completely outside the drawer
      createRect(mmToUm(500), mmToUm(500), mmToUm(20), mmToUm(20)),
    ];

    const partition = partitionSpace(drawer, cuts);
    expect(partition.totalArea).toBe(rectArea(drawer));
    expect(partition.coveredArea + partition.remainderArea).toBe(
      partition.totalArea,
    );
    expect(partition.remainder).toEqual(subtractRects(drawer, cuts));
    assertExactDisjointPartition(drawer, [
      ...partition.cuts,
      ...partition.remainder,
    ]);
  });

  test("partitionSpace handles empty container and 2m × 1m desk safely", () => {
    const empty = partitionSpace(r(0, 0, 0, 0), [r(0, 0, 10, 10)]);
    expect(empty.totalArea).toBe(0);
    expect(empty.coveredArea).toBe(0);
    expect(empty.remainderArea).toBe(0);
    expect(empty.cuts).toEqual([]);
    expect(empty.remainder).toEqual([]);

    const desk = createRect(mmToUm(0), mmToUm(0), mmToUm(2_000), mmToUm(1_000));
    const monitor = createRect(
      mmToUm(600),
      mmToUm(100),
      mmToUm(800),
      mmToUm(250),
    );
    const deskPartition = partitionSpace(desk, [monitor]);
    expect(deskPartition.totalArea).toBe(2_000_000_000_000);
    expect(deskPartition.coveredArea + deskPartition.remainderArea).toBe(
      2_000_000_000_000,
    );
    assertExactDisjointPartition(desk, [
      ...deskPartition.cuts,
      ...deskPartition.remainder,
    ]);
  });
});
