import { describe, expect, test } from "bun:test";
import { micrometres, mmToUm } from "./Micrometres";
import {
  OutlineSchema,
  createRect,
  outlineArea,
  outlineBounds,
  rectArea,
  rectBottom,
  rectRight,
} from "./Outline";

describe("Outline and Rect", () => {
  test("creates a validated axis-aligned Rect and computes edges and area", () => {
    const rect = createRect(mmToUm(10), mmToUm(20), mmToUm(42), mmToUm(84));
    expect(rect.kind).toBe("rect");
    expect(rectRight(rect) as number).toBe(52_000);
    expect(rectBottom(rect) as number).toBe(104_000);
    expect(rectArea(rect)).toBe(42_000 * 84_000);
    expect(outlineBounds(rect)).toEqual(rect);
    expect(outlineArea(rect)).toBe(rectArea(rect));
  });

  test("validates Outline discriminated union and rejects negative extents", () => {
    const valid = OutlineSchema.safeParse({
      kind: "rect",
      x: 0,
      y: 0,
      width: 1_000,
      height: 2_000,
    });
    expect(valid.success).toBe(true);

    expect(() =>
      createRect(
        micrometres(0),
        micrometres(0),
        micrometres(-1),
        micrometres(1),
      ),
    ).toThrow();
    expect(() =>
      createRect(
        micrometres(0),
        micrometres(0),
        micrometres(1),
        micrometres(-1),
      ),
    ).toThrow();
  });
});
