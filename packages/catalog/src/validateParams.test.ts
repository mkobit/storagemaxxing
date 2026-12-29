import { describe, expect, test } from "bun:test";
import { micrometres } from "@storagemaxxing/geometry/Micrometres";
import {
  ParamSpecSchema,
  ParamSpecsSchema,
} from "@storagemaxxing/domain/ParamSpec";
import {
  validateParams,
  type ParamError,
  type ParamErrorReason,
} from "./validateParams";

const specs = ParamSpecsSchema.parse({
  length: {
    kind: "length",
    default: 100_000,
    min: 50_000,
    max: 200_000,
    step: 10_000,
  },
  units: { kind: "integer", default: 1, min: 1, max: 4 },
  profile: { kind: "choice", default: "plain", options: ["plain", "lipped"] },
});

const defaults = { length: 100_000, units: 1, profile: "plain" };

describe("validateParams", () => {
  test("applies every default when the placed part has no params", () => {
    expect(validateParams(specs, undefined)).toEqual({
      ok: true,
      params: defaults,
    });
  });

  test("keeps supplied values and fills the rest", () => {
    expect(validateParams(specs, { units: 3 })).toEqual({
      ok: true,
      params: { ...defaults, units: 3 },
    });
  });

  test("accepts values on both bounds", () => {
    expect(validateParams(specs, { length: micrometres(50_000) }).ok).toBe(
      true,
    );
    expect(validateParams(specs, { length: micrometres(200_000) }).ok).toBe(
      true,
    );
  });

  test.each([
    ["length", 40_000, "belowMin"],
    ["length", 210_000, "aboveMax"],
    ["length", 55_000, "offStep"],
    ["length", 60_000.5, "notInteger"],
    ["units", 0, "belowMin"],
    ["units", 5, "aboveMax"],
    ["units", 1.5, "notInteger"],
    ["units", Number.NaN, "notInteger"],
    ["units", "2", "wrongType"],
    ["profile", 2, "wrongType"],
    ["profile", "other", "notAChoice"],
  ] as const)("rejects %s = %p with %s", (key, value, reason) => {
    const expected: ParamError = { key, reason };
    expect(validateParams(specs, { [key]: value })).toEqual({
      ok: false,
      errors: [expected],
    });
  });

  test("rejects unknown keys, also names from the object prototype", () => {
    const reason: ParamErrorReason = "unknownKey";
    expect(validateParams(specs, { colour: "red", toString: "x" })).toEqual({
      ok: false,
      errors: [
        { key: "colour", reason },
        { key: "toString", reason },
      ],
    });
  });

  test("reports all errors together", () => {
    const result = validateParams(specs, { length: 0, units: 9 });
    expect(result.ok ? [] : result.errors.map((e) => e.key)).toEqual([
      "length",
      "units",
    ]);
  });

  test("a part without parameters rejects any key", () => {
    expect(validateParams({}, undefined)).toEqual({ ok: true, params: {} });
    expect(validateParams({}, { units: 1 }).ok).toBe(false);
  });
});

describe("ParamSpecsSchema", () => {
  test.each([
    { kind: "integer", default: 1, min: 2, max: 4 },
    { kind: "integer", default: 5, min: 1, max: 4 },
    { kind: "integer", default: 1.5, min: 1, max: 4 },
    { kind: "integer", default: 2, min: 1, max: 5, step: 2 },
    { kind: "length", default: 10, min: 1 },
    { kind: "choice", default: "c", options: ["a", "b"] },
  ])("rejects an inconsistent spec %p", (spec) => {
    expect(ParamSpecSchema.safeParse(spec).success).toBe(false);
    expect(ParamSpecsSchema.safeParse({ value: spec }).success).toBe(false);
  });
});
