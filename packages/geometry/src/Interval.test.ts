import { describe, expect, test } from "bun:test";
import {
  createInterval,
  intersectIntervals,
  intervalContains,
  intervalLength,
  intervalsOverlap,
  subtractInterval,
} from "./Interval";
import { micrometres } from "./Micrometres";

const iv = (start: number, end: number) =>
  createInterval(micrometres(start), micrometres(end));

describe("Interval", () => {
  test("computes length, overlap, intersection, and containment", () => {
    expect(intervalLength(iv(10, 50)) as number).toBe(40);
    expect(intervalLength(iv(50, 50)) as number).toBe(0);
    expect(intervalLength(iv(50, 10)) as number).toBe(0);

    // Touching half-open intervals do not overlap
    expect(intervalsOverlap(iv(0, 10), iv(10, 20))).toBe(false);
    expect(intersectIntervals(iv(0, 10), iv(10, 20))).toBeNull();

    // Overlapping intervals
    expect(intervalsOverlap(iv(0, 15), iv(10, 20))).toBe(true);
    expect(intersectIntervals(iv(0, 15), iv(10, 20))).toEqual(iv(10, 15));

    // Containment
    expect(intervalContains(iv(0, 100), iv(0, 100))).toBe(true);
    expect(intervalContains(iv(0, 100), iv(10, 90))).toBe(true);
    expect(intervalContains(iv(0, 100), iv(-1, 50))).toBe(false);
  });

  test("subtracts intervals into 0, 1, or 2 disjoint intervals", () => {
    expect(subtractInterval(iv(0, 100), iv(20, 80))).toEqual([
      iv(0, 20),
      iv(80, 100),
    ]);
    expect(subtractInterval(iv(0, 100), iv(-10, 40))).toEqual([iv(40, 100)]);
    expect(subtractInterval(iv(0, 100), iv(60, 120))).toEqual([iv(0, 60)]);
    expect(subtractInterval(iv(0, 100), iv(0, 100))).toEqual([]);
    expect(subtractInterval(iv(0, 100), iv(100, 150))).toEqual([iv(0, 100)]);
    expect(subtractInterval(iv(10, 10), iv(0, 20))).toEqual([]);
  });
});
