import { describe, expect, test } from "bun:test";
import { micrometres } from "./Micrometres";
import { createRect, type Rect } from "./Outline";
import {
  fitOutline,
  moveOutlineEnd,
  outlineSpan,
  placeOutline,
  splitOutline,
  uniteOutlines,
} from "./OutlineEdit";

const r = (x: number, y: number, w: number, h: number): Rect =>
  createRect(micrometres(x), micrometres(y), micrometres(w), micrometres(h));

const um = micrometres;
const base = r(10, 20, 100, 50);

test("a span is the two ends on one axis", () => {
  expect(outlineSpan(base, "x")).toEqual({ from: um(10), to: um(110) });
  expect(outlineSpan(base, "y")).toEqual({ from: um(20), to: um(70) });
});

describe("split", () => {
  test("gives the two sides of the line", () => {
    expect(splitOutline(base, "x", um(30))).toEqual([
      r(10, 20, 20, 50),
      r(30, 20, 80, 50),
    ]);
    expect(splitOutline(base, "y", um(30))).toEqual([
      r(10, 20, 100, 10),
      r(10, 30, 100, 40),
    ]);
  });

  test.each([0, 10, 110, 200])("a line at %i does not split it", (at) => {
    expect(splitOutline(base, "x", um(at))).toBeNull();
  });
});

describe("move an end", () => {
  test("changes only this end", () => {
    expect(moveOutlineEnd(base, "x", { end: "from", to: um(60) })).toEqual(
      r(60, 20, 50, 50),
    );
    expect(moveOutlineEnd(base, "y", { end: "to", to: um(90) })).toEqual(
      r(10, 20, 100, 70),
    );
  });

  test("gives nothing when the ends meet or cross", () => {
    expect(moveOutlineEnd(base, "x", { end: "from", to: um(110) })).toBeNull();
    expect(moveOutlineEnd(base, "x", { end: "to", to: um(5) })).toBeNull();
  });
});

test("place keeps the shape", () => {
  expect(placeOutline(base, { x: um(-5), y: um(0) })).toEqual(
    r(-5, 0, 100, 50),
  );
});

describe("unite", () => {
  test.each([
    ["side by side", r(110, 20, 10, 50), r(10, 20, 110, 50)],
    ["one behind the other", r(10, 0, 100, 20), r(10, 0, 100, 70)],
    ["with an overlap", r(50, 20, 100, 50), r(10, 20, 140, 50)],
    ["one inside the other", r(20, 30, 10, 10), base],
  ])("two outlines %s", (_, other, both) => {
    expect(uniteOutlines(base, other)).toEqual(both);
    expect(uniteOutlines(other, base)).toEqual(both);
  });

  test.each([
    ["an L", r(110, 20, 10, 40)],
    ["a gap", r(111, 20, 10, 50)],
    ["a corner", r(110, 70, 10, 10)],
  ])("%s is not a rectangle", (_, other) => {
    expect(uniteOutlines(base, other)).toBeNull();
  });
});

describe("fit to a container that changes its size", () => {
  const fit = (outline: Rect, next: Rect) =>
    fitOutline(outline, { old: r(0, 0, 100, 100), next });

  test("only an edge at the far edge moves with it", () => {
    const larger = r(0, 0, 200, 150);
    expect(fit(r(0, 0, 100, 100), larger)).toEqual(larger);
    expect(fit(r(40, 40, 60, 10), larger)).toEqual(r(40, 40, 160, 10));
    expect(fit(r(40, 40, 10, 10), larger)).toEqual(r(40, 40, 10, 10));
  });

  test("cuts at a smaller container, or gives nothing", () => {
    expect(fit(r(40, 0, 40, 100), r(0, 0, 60, 60))).toEqual(r(40, 0, 20, 60));
    expect(fit(r(60, 0, 40, 100), r(0, 0, 60, 60))).toBeNull();
  });
});
