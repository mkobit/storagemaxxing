import { describe, expect, test } from "bun:test";
import { PartSchema } from "@storagemaxxing/domain/Part";
import { GridTileSchema } from "./GridTile";

const tile = {
  kind: "gridTile",
  id: "fixture-tile",
  systemId: "fixture-system",
  name: "Fixture",
  attribution: {
    author: "test",
    sourceUrl: "https://example.com/",
    license: "CC0-1.0",
  },
  evidence: { footprint: "unverified", height: "unverified" },
  clearancePerSide: 0,
  params: {},
  hardware: [],
  links: [],
  gridId: "fixture-grid",
  thickness: 4_000,
};

describe("GridTileSchema", () => {
  test("accepts a tile, which is not one of the four part kinds", () => {
    expect(GridTileSchema.safeParse(tile).success).toBe(true);
    expect(PartSchema.safeParse(tile).success).toBe(false);
  });
});
