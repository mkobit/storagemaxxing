import { describe, expect, test } from "bun:test";
import { GridTileSchema } from "./GridTile";
import type { CatalogPrice } from "./CatalogPrice";
import {
  HardwareItemSchema,
  HardwareRuleSchema,
  type HardwareItem,
} from "./HardwareRule";
import {
  ChannelPartSchema,
  DividerPartSchema,
  HolderPartSchema,
  PartSchema,
  type ChannelPart,
  type DividerPart,
  type HolderPart,
} from "./Part";

const shared = {
  id: "fixture-part",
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
};

const fixtures = {
  container: {
    ...shared,
    kind: "container",
    size: { width: 1, depth: 2, height: 3 },
  },
  divider: { ...shared, kind: "divider", thickness: 3_000, height: 40_000 },
  channel: {
    ...shared,
    kind: "channel",
    width: 25_000,
    height: 20_000,
    ports: [
      { id: "in", offset: { x: 0, y: 0 }, facing: 180 },
      { id: "out", offset: { x: 100_000, y: 0 }, facing: 0 },
    ],
  },
  holder: {
    ...shared,
    kind: "holder",
    size: { width: 1, depth: 2, height: 3 },
    plugClearance: { kind: "rect", x: 1, y: 0, width: 5, height: 2 },
  },
};

describe("PartSchema", () => {
  test.each(Object.values(fixtures))("accepts a $kind part", (fixture) => {
    expect(PartSchema.safeParse(fixture).success).toBe(true);
  });

  test.each([
    "attribution",
    "clearancePerSide",
    "evidence",
    "systemId",
  ] as const)("rejects a part without %s", (field) => {
    const withoutField = Object.fromEntries(
      Object.entries(fixtures.container).filter(([key]) => key !== field),
    );
    expect(PartSchema.safeParse(withoutField).success).toBe(false);
  });

  test.each([
    { ...fixtures.container, clearancePerSide: -1 },
    { ...fixtures.container, size: { width: 1.5, depth: 2, height: 3 } },
    { ...fixtures.container, size: { width: 0, depth: 2, height: 3 } },
    { ...fixtures.channel, ports: fixtures.channel.ports.slice(0, 1) },
    { ...fixtures.container, kind: "gridTile" },
    {
      ...fixtures.container,
      attribution: { ...shared.attribution, sourceUrl: "not a url" },
    },
  ])("rejects invalid data %#", (value) => {
    expect(PartSchema.safeParse(value).success).toBe(false);
  });
});

describe("part kind schemas", () => {
  test("keep the fields that only their kind has", () => {
    const divider: DividerPart = DividerPartSchema.parse(fixtures.divider);
    const channel: ChannelPart = ChannelPartSchema.parse(fixtures.channel);
    const holder: HolderPart = HolderPartSchema.parse(fixtures.holder);

    expect(divider.length).toBeUndefined();
    expect(channel.ports.map((port) => String(port.id))).toEqual(["in", "out"]);
    expect(holder.plugClearance?.width).toBeGreaterThan(0);
  });
});

describe("HardwareItemSchema", () => {
  test("carries an optional price", () => {
    const price: CatalogPrice = {
      amountCents: 5,
      currency: "USD",
      status: "known",
    };
    const item: HardwareItem = HardwareItemSchema.parse({
      id: "screw",
      name: "Screw",
      links: [],
      price,
    });

    expect(item.price).toEqual(price);
    expect(
      HardwareItemSchema.safeParse({
        ...item,
        price: { ...price, amountCents: 0.5 },
      }).success,
    ).toBe(false);
  });
});

describe("GridTileSchema", () => {
  test("accepts a tile, which is not one of the four part kinds", () => {
    const tile = {
      ...shared,
      kind: "gridTile",
      gridId: "fixture-grid",
      thickness: 4_000,
    };
    expect(GridTileSchema.safeParse(tile).success).toBe(true);
    expect(PartSchema.safeParse(tile).success).toBe(false);
  });
});

describe("HardwareRuleSchema", () => {
  const item = { id: "screw", name: "Screw", links: [] };

  test.each([
    { kind: "seamConnector", item, perSeamCell: 1, offset: -1 },
    { kind: "perimeterMount", item, spacingCells: 4, minimumCount: 4 },
    { kind: "wallIntersection", item, junction: "T", count: 1 },
  ])("accepts a $kind rule", (rule) => {
    expect(HardwareRuleSchema.safeParse(rule).success).toBe(true);
  });

  test("rejects a rule that it does not know", () => {
    expect(HardwareRuleSchema.safeParse({ kind: "glue", item }).success).toBe(
      false,
    );
  });
});
