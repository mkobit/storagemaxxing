import { describe, it, expect } from "bun:test";
import { inches } from "@storagemaxxing/geometry/Inches";
import {
  CreateSpaceInputSchema,
  EditSpaceInputSchema,
} from "./CreateSpaceForm";

describe("CreateSpaceInputSchema", () => {
  it("parses integer, decimal, and fractional inch inputs into numbers", () => {
    const result = CreateSpaceInputSchema.parse({
      name: "My drawer",
      system: "gridfinity",
      width: "15 3/4",
      depth: "18.5",
      height: "2-1/2",
    });

    expect(result).toEqual({
      name: "My drawer",
      system: "gridfinity",
      width: inches(15.75),
      depth: inches(18.5),
      height: inches(2.5),
      backClearance: undefined,
    });
  });

  it("parses optional fractional backClearance and treats blank as undefined", () => {
    const withClearance = CreateSpaceInputSchema.parse({
      name: "My drawer",
      system: "gridfinity",
      width: "15",
      depth: "18",
      height: "4",
      backClearance: "1 1/2",
    });
    expect(withClearance.backClearance).toBe(inches(1.5));

    const withZero = CreateSpaceInputSchema.parse({
      name: "My drawer",
      system: "gridfinity",
      width: "15",
      depth: "18",
      height: "4",
      backClearance: "0",
    });
    expect(withZero.backClearance).toBe(inches(0));

    const withBlank = CreateSpaceInputSchema.parse({
      name: "My drawer",
      system: "gridfinity",
      width: "15",
      depth: "18",
      height: "4",
      backClearance: "   ",
    });
    expect(withBlank.backClearance).toBeUndefined();
  });

  it("throws when width is non-numeric", () => {
    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "My drawer",
        system: "gridfinity",
        width: "abc",
        depth: "4",
        height: "2",
      }),
    ).toThrow();
  });

  it("throws when depth is non-positive", () => {
    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "My drawer",
        system: "gridfinity",
        width: "5",
        depth: "0",
        height: "2",
      }),
    ).toThrow();
  });

  it("throws when height is non-positive", () => {
    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "My drawer",
        system: "gridfinity",
        width: "5",
        depth: "4",
        height: "-1",
      }),
    ).toThrow();
  });

  it("throws when backClearance is negative or invalid", () => {
    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "My drawer",
        system: "gridfinity",
        width: "5",
        depth: "4",
        height: "2",
        backClearance: "-0.5",
      }),
    ).toThrow();

    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "My drawer",
        system: "gridfinity",
        width: "5",
        depth: "4",
        height: "2",
        backClearance: "abc",
      }),
    ).toThrow();
  });

  it("throws when name is empty", () => {
    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "",
        system: "gridfinity",
        width: "5",
        depth: "4",
        height: "2",
      }),
    ).toThrow();
  });

  it("throws when system is unsupported or custom", () => {
    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "My drawer",
        system: "not-a-system",
        width: "5",
        depth: "4",
        height: "2",
      }),
    ).toThrow();

    expect(() =>
      CreateSpaceInputSchema.parse({
        name: "My drawer",
        system: "custom",
        width: "5",
        depth: "4",
        height: "2",
      }),
    ).toThrow();
  });
});

describe("EditSpaceInputSchema", () => {
  it("parses valid name, integer count, and fractional backClearance", () => {
    const result = EditSpaceInputSchema.parse({
      name: "  Updated drawer  ",
      count: "3",
      backClearance: "1 1/2",
    });

    expect(result).toEqual({
      name: "Updated drawer",
      count: 3,
      backClearance: inches(1.5),
    });
  });

  it("treats blank backClearance as undefined", () => {
    const result = EditSpaceInputSchema.parse({
      name: "Drawer",
      count: "1",
      backClearance: "   ",
    });

    expect(result.backClearance).toBeUndefined();
  });

  it("rejects non-positive or non-integer count", () => {
    expect(() =>
      EditSpaceInputSchema.parse({
        name: "Drawer",
        count: "0",
      }),
    ).toThrow();

    expect(() =>
      EditSpaceInputSchema.parse({
        name: "Drawer",
        count: "1.5",
      }),
    ).toThrow();
  });

  it("rejects blank name or negative backClearance", () => {
    expect(() =>
      EditSpaceInputSchema.parse({
        name: "  ",
        count: "1",
      }),
    ).toThrow();

    expect(() =>
      EditSpaceInputSchema.parse({
        name: "Drawer",
        count: "1",
        backClearance: "-1",
      }),
    ).toThrow();
  });
});
