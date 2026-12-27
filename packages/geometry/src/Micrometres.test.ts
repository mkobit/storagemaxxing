import { describe, expect, test } from "bun:test";
import {
  UM_PER_INCH,
  UM_PER_MM,
  addUm,
  formatUmAsInches,
  formatUmAsMm,
  inchesToUm,
  maxUm,
  micrometres,
  minUm,
  mmToUm,
  mulUm,
  parseInchesToUm,
  parseMmToUm,
  subUm,
  umToInches,
  umToMm,
} from "./Micrometres";

describe("Micrometres", () => {
  test("accepts safe integer values and rejects floats, NaN, Infinity, and unsafe integers", () => {
    expect(micrometres(0) as number).toBe(0);
    expect(micrometres(-500) as number).toBe(-500);
    expect(micrometres(Number.MAX_SAFE_INTEGER) as number).toBe(
      Number.MAX_SAFE_INTEGER,
    );
    expect(() => micrometres(1.5)).toThrow();
    expect(() => micrometres(Number.NaN)).toThrow();
    expect(() => micrometres(Number.POSITIVE_INFINITY)).toThrow();
    expect(() => micrometres(Number.MAX_SAFE_INTEGER + 1)).toThrow();
  });

  test("converts mm, >= 1/8 in, 0.02 in, and the 3:2 grid ratio exactly", () => {
    expect(UM_PER_MM).toBe(1_000);
    expect(UM_PER_INCH).toBe(25_400);

    expect(mmToUm(1) as number).toBe(1_000);
    expect(mmToUm(42) as number).toBe(42_000);
    expect(mmToUm(28) as number).toBe(28_000);
    expect(mmToUm(84) as number).toBe(84_000);
    expect(mmToUm(0.5) as number).toBe(500);
    expect(mmToUm(0.001) as number).toBe(1);

    // 3:2 openGrid (28 mm) to Gridfinity (42 mm) exact ratio
    expect(mulUm(mmToUm(28), 3) as number).toBe(84_000);
    expect(mulUm(mmToUm(42), 2) as number).toBe(84_000);
    expect(mulUm(mmToUm(28), 3)).toBe(mulUm(mmToUm(42), 2));

    // Exact 0.02 in
    expect(inchesToUm(0.02) as number).toBe(508);

    // Every 1/8 in multiple is exact in integer micrometres
    Array.from({ length: 17 }, (_, k) => k).forEach((k) => {
      const exactUm = k * 3_175;
      expect(inchesToUm(k / 8) as number).toBe(exactUm);
      expect(umToInches(micrometres(exactUm))).toBe(k / 8);
    });
  });

  test("rounds 1/16 in within ±0.5 µm and 1/32 in within ±0.25 µm", () => {
    Array.from({ length: 16 }, (_, i) => i * 2 + 1).forEach((k) => {
      const exact = (k / 16) * UM_PER_INCH;
      const rounded = inchesToUm(k / 16) as number;
      expect(Math.abs(rounded - exact)).toBeLessThanOrEqual(0.5);
    });

    Array.from({ length: 32 }, (_, i) => i * 2 + 1).forEach((k) => {
      const exact = (k / 32) * UM_PER_INCH;
      const rounded = inchesToUm(k / 32) as number;
      expect(Math.abs(rounded - exact)).toBeLessThanOrEqual(0.25);
    });
  });

  test("supports integer arithmetic and keeps a 2m × 1m desk safe", () => {
    const a = micrometres(42_000);
    const b = micrometres(28_000);
    expect(addUm(a, b) as number).toBe(70_000);
    expect(subUm(a, b) as number).toBe(14_000);
    expect(minUm(a, b) as number).toBe(28_000);
    expect(maxUm(a, b) as number).toBe(42_000);
    expect(umToMm(a)).toBe(42);

    const deskArea = (mmToUm(2_000) as number) * (mmToUm(1_000) as number);
    expect(deskArea).toBe(2_000_000_000_000);
    expect(Number.isSafeInteger(deskArea)).toBe(true);
  });

  test("formats and parses mm and fractional inches", () => {
    expect(formatUmAsMm(micrometres(0))).toBe("0 mm");
    expect(formatUmAsMm(micrometres(42_000))).toBe("42 mm");
    expect(formatUmAsMm(micrometres(1_500))).toBe("1.5 mm");
    expect(formatUmAsMm(micrometres(1_234))).toBe("1.234 mm");

    expect(formatUmAsInches(micrometres(25_400))).toBe("1″");
    expect(formatUmAsInches(micrometres(3_175))).toBe("⅛″");
    expect(formatUmAsInches(micrometres(9_525))).toBe("⅜″");
    expect(formatUmAsInches(micrometres(400_050))).toBe("15 ¾″");

    expect(parseMmToUm("42") as number).toBe(42_000);
    expect(parseMmToUm("42.5 mm") as number).toBe(42_500);
    expect(parseMmToUm("  ")).toBeNull();
    expect(parseMmToUm("abc")).toBeNull();
    expect(parseMmToUm("Infinity")).toBeNull();

    expect(parseInchesToUm("1") as number).toBe(25_400);
    expect(parseInchesToUm("1/8") as number).toBe(3_175);
    expect(parseInchesToUm('15 3/4"') as number).toBe(400_050);
    expect(parseInchesToUm("24″") as number).toBe(609_600);
    expect(parseInchesToUm("0.02 in") as number).toBe(508);
    expect(parseInchesToUm("")).toBeNull();
    expect(parseInchesToUm("1/0")).toBeNull();
  });
});
