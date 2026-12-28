import { describe, expect, test } from "bun:test";
import { micrometres, mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { clearanceFromTotal, occupiedLength } from "./Clearance";

describe("clearance convention", () => {
  test("a total per-axis tolerance splits into two equal sides", () => {
    expect(clearanceFromTotal(mmToUm(0.5))).toBe(micrometres(250));
    expect(clearanceFromTotal(mmToUm(3))).toBe(micrometres(1_500));
  });

  test("an odd total rounds up so that a part never gets less space", () => {
    expect(clearanceFromTotal(micrometres(501))).toBe(micrometres(251));
  });

  test("occupied length adds the clearance on both sides", () => {
    expect(occupiedLength(micrometres(83_500), micrometres(250))).toBe(
      micrometres(84_000),
    );
  });
});
