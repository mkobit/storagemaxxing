import { describe, expect, test } from "bun:test";
import { partId, placedPartId } from "@storagemaxxing/domain/Ids";
import { moveAside, turnBin } from "./binCommands";
import {
  formatLength,
  nearestFreePlace,
  percentFull,
  snapBox,
  type Scene,
  type SceneBin,
} from "./plannerScene";

const bin = (
  id: string,
  [x, y, width, depth]: readonly [number, number, number, number],
  change: Partial<SceneBin> = {},
): SceneBin => ({
  id: placedPartId(id),
  partId: partId("import:test/bin"),
  name: id,
  partName: id,
  label: "",
  isPinned: false,
  isTurned: false,
  x,
  y,
  width,
  depth,
  ...change,
});

const scene = (...bins: readonly SceneBin[]): Scene => ({
  width: 100,
  depth: 60,
  bins,
  problems: [],
});

describe("snap", () => {
  const drawer = scene(bin("a", [0, 0, 30, 30]));
  test("a bin goes to the side of a near bin", () => {
    const box = { x: 33, y: 2, width: 20, depth: 20 };
    expect(snapBox(drawer, box, { reach: 5 })).toMatchObject({ x: 30, y: 0 });
  });
  test("a bin that is far from all sides stays there", () => {
    const box = { x: 45, y: 38, width: 10, depth: 10 };
    expect(snapBox(drawer, box, { reach: 5 })).toEqual(box);
  });
  test("a bin stays in the drawer", () => {
    const box = { x: 95, y: -20, width: 20, depth: 20 };
    expect(snapBox(drawer, box, { reach: 1 })).toMatchObject({ x: 80, y: 0 });
  });
});

describe("free place", () => {
  test("is the nearest one, and turns the bin only when it must", () => {
    const drawer = scene(bin("a", [0, 0, 80, 60]));
    const near = { x: 0, y: 0 };
    expect(
      nearestFreePlace(drawer, { width: 20, depth: 10 }, { near }),
    ).toMatchObject({ x: 80, y: 0, rotation: 0 });
    expect(
      nearestFreePlace(drawer, { width: 50, depth: 20 }, { near }),
    ).toMatchObject({ x: 80, y: 0, width: 20, depth: 50, rotation: 90 });
    expect(
      nearestFreePlace(drawer, { width: 30, depth: 30 }, { near }),
    ).toBeNull();
  });
});

describe("move the other bin aside", () => {
  const other = bin("other", [0, 0, 40, 60]);
  test("to the free place", () => {
    const drawer = scene(bin("mine", [10, 0, 40, 60]), other);
    expect(moveAside(drawer, other)).toMatchObject({
      kind: "movePart",
      placedPartId: other.id,
      position: { x: 50, y: 0 },
      keepOthers: true,
    });
  });
  test("out of the drawer when it has no free place", () => {
    const drawer = scene(bin("mine", [10, 0, 90, 60]), other);
    expect(moveAside(drawer, other)).toMatchObject({ kind: "removePart" });
  });
});

test("a turn keeps the middle, and the bin stays in the drawer", () => {
  const middle = bin("a", [40, 25, 20, 10]);
  expect(turnBin(scene(middle), middle)).toMatchObject({
    position: { x: 45, y: 20 },
    rotation: 90,
  });
  const front = bin("b", [0, 0, 40, 10], { isTurned: true });
  expect(turnBin(scene(front), front)).toMatchObject({
    position: { x: 15, y: 0 },
    rotation: 0,
  });
});

test("text", () => {
  expect(percentFull(scene(bin("a", [0, 0, 50, 60])))).toBe(50);
  expect(formatLength(400_050, "in")).toBe("15 ¾");
  expect(formatLength(400_050, "mm")).toBe("400.1");
});
