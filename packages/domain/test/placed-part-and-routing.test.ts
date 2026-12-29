import { describe, expect, test } from "bun:test";
import { mmToUm } from "@storagemaxxing/geometry/Micrometres";
import { createRect } from "@storagemaxxing/geometry/Outline";
import {
  createPartColor,
  createSizeColor,
  HexColorSchema,
  SizeColorSchema,
  type HexColor,
} from "../src/Colors";
import {
  cableRouteId,
  connectionId,
  dividerId,
  gridId,
  keepTogetherGroupId,
  layoutGridId,
  partId,
  placedPartId,
  portId,
} from "../src/Ids";
import { LayoutGridSchema, type LayoutGrid } from "../src/LayoutGrid";
import {
  CatalogPlacedPartSchema,
  CustomPlacedPartSchema,
  DEFAULT_PLACED_PART_SETTINGS,
  DividerSegmentSchema,
  getHolderClearanceZone,
  isCatalogPlacedPart,
  isCustomPlacedPart,
  isValidDividerSegment,
  KeepTogetherSettingSchema,
  ParamValueSchema,
  PlacedPartSettingsSchema,
  PlacedPartSchema,
  type KeepTogetherSetting,
  type ParamValue,
} from "../src/PlacedPart";
import {
  CableHopSchema,
  CableRouteSchema,
  ConnectionSchema,
  isValidCableRoute,
  PortRefSchema,
  type CableHop,
  type Connection,
  type PortRef,
} from "../src/Routing";
import {
  RotationQuarterTurnsSchema,
  type RotationQuarterTurns,
} from "../src/Rotation";
import { createUmPoint } from "../src/UmPoint";

describe("Colors", () => {
  test("sizeColor and partColor are distinct tagged types", () => {
    const hex: HexColor = HexColorSchema.parse("#3b82f6");
    const drawing = SizeColorSchema.parse(createSizeColor(hex));
    const object = createPartColor("#1f2937", "Charcoal");
    expect(drawing.kind).toBe("size");
    expect(object.kind).toBe("part");
    expect(object.name).toBe("Charcoal");
    expect(() => createSizeColor("blue")).toThrow();
    expect(() => createPartColor("#12345")).toThrow();
  });
});

describe("Placed part discriminated union and settings", () => {
  test("catalog placed part carries opaque params and independent settings", () => {
    const paramVal: ParamValue = ParamValueSchema.parse(6);
    const rotation: RotationQuarterTurns = RotationQuarterTurnsSchema.parse(0);
    const keepTogether: KeepTogetherSetting = KeepTogetherSettingSchema.parse({
      groupId: keepTogetherGroupId("kt-1"),
      mode: "adjacent",
    });
    const settings = PlacedPartSettingsSchema.parse({
      fixedPosition: "must",
      fixedSize: false,
      fixedSpace: true,
      keepTogether,
    });
    const parsed = PlacedPartSchema.parse(
      CatalogPlacedPartSchema.parse({
        kind: "catalog",
        id: placedPartId("pl-1"),
        origin: "auto",
        partId: partId("gridfinity-bin-2x3"),
        params: {
          heightUnits: paramVal,
          wallThickness: mmToUm(2),
          labelStyle: "lip",
        },
        mount: {
          kind: "loose",
          position: createUmPoint(mmToUm(42), mmToUm(84)),
        },
        rotation,
        label: "Screws",
        partColor: createPartColor("#111111", "Black"),
        settings,
      }),
    );

    expect(isCatalogPlacedPart(parsed)).toBe(true);
    expect(isCustomPlacedPart(parsed)).toBe(false);
    if (isCatalogPlacedPart(parsed)) {
      expect(parsed.settings.fixedPosition).toBe("must");
      expect(parsed.settings.fixedSize).toBe(false);
      expect(parsed.settings.fixedSpace).toBe(true);
      expect(parsed.settings.keepTogether?.mode).toBe("adjacent");
      expect(parsed.params?.heightUnits).toBe(6);
    }
  });

  test("custom placed part has no holder clearance", () => {
    const base = PlacedPartSchema.parse(
      CustomPlacedPartSchema.parse({
        kind: "custom",
        id: placedPartId("pl-custom"),
        origin: "user",
        width: mmToUm(100),
        depth: mmToUm(50),
        height: mmToUm(40),
        mount: {
          kind: "loose",
          position: createUmPoint(mmToUm(10), mmToUm(20)),
        },
        rotation: 90,
        settings: DEFAULT_PLACED_PART_SETTINGS,
      }),
    );

    expect(isCustomPlacedPart(base)).toBe(true);
    expect(isCatalogPlacedPart(base)).toBe(false);
    expect(getHolderClearanceZone(base)).toBeNull();
  });

  test("holder plugClearance is returned separately from the body of the placed part", () => {
    const clearance = createRect(
      mmToUm(120),
      mmToUm(20),
      mmToUm(35),
      mmToUm(40),
    );
    const holder = PlacedPartSchema.parse({
      kind: "catalog",
      id: placedPartId("pl-psu"),
      origin: "user",
      partId: partId("psu-holder"),
      mount: { kind: "loose", position: createUmPoint(mmToUm(20), mmToUm(20)) },
      rotation: 0,
      settings: DEFAULT_PLACED_PART_SETTINGS,
      plugClearance: clearance,
    });
    expect(getHolderClearanceZone(holder)).toEqual(clearance);
  });

  test("requires an origin", () => {
    expect(
      PlacedPartSchema.safeParse({
        kind: "catalog",
        id: placedPartId("pl-1"),
        partId: partId("bin"),
        mount: { kind: "loose", position: createUmPoint(mmToUm(0), mmToUm(0)) },
        rotation: 0,
        settings: DEFAULT_PLACED_PART_SETTINGS,
      }).success,
    ).toBe(false);
  });

  test("rejects catalog placed part without partId and custom placed part with non-positive dimension", () => {
    expect(() =>
      PlacedPartSchema.parse({
        kind: "catalog",
        id: placedPartId("bad-1"),
        origin: "auto",
        mount: { kind: "loose", position: createUmPoint(mmToUm(0), mmToUm(0)) },
        rotation: 0,
        settings: DEFAULT_PLACED_PART_SETTINGS,
      }),
    ).toThrow();
    expect(() =>
      PlacedPartSchema.parse({
        kind: "custom",
        id: placedPartId("bad-2"),
        origin: "auto",
        width: mmToUm(0),
        depth: mmToUm(50),
        height: mmToUm(40),
        mount: { kind: "loose", position: createUmPoint(mmToUm(0), mmToUm(0)) },
        rotation: 0,
        settings: DEFAULT_PLACED_PART_SETTINGS,
      }),
    ).toThrow();
  });
});

describe("Divider segment geometry", () => {
  test("validates non-zero length and rejects degenerate zero-length segment", () => {
    const valid = DividerSegmentSchema.parse({
      id: dividerId("d-1"),
      partId: partId("neogrid"),
      start: createUmPoint(mmToUm(0), mmToUm(100)),
      end: createUmPoint(mmToUm(300), mmToUm(100)),
      thickness: mmToUm(4),
      height: mmToUm(80),
    });
    const zeroLength = DividerSegmentSchema.parse({
      id: dividerId("d-2"),
      start: createUmPoint(mmToUm(100), mmToUm(100)),
      end: createUmPoint(mmToUm(100), mmToUm(100)),
      thickness: mmToUm(4),
      height: mmToUm(80),
    });
    expect(isValidDividerSegment(valid)).toBe(true);
    expect(isValidDividerSegment(zeroLength)).toBe(false);
  });
});

describe("Layout grid", () => {
  const grid: LayoutGrid = LayoutGridSchema.parse({
    id: layoutGridId("grid-1"),
    origin: "user",
    gridId: gridId("opengrid"),
    position: createUmPoint(mmToUm(10), mmToUm(0)),
    rotation: 90,
    cells: [
      { x: 0, y: 0, columns: 6, rows: 2 },
      { x: 0, y: 2, columns: 3, rows: 2 },
    ],
  });

  test("can have no base, or a base with a largest plate", () => {
    expect(grid.base).toBeUndefined();
    const base = {
      id: placedPartId("base-1"),
      partId: partId("board"),
      largestPlate: { x: 6, y: 6 },
    };
    expect(LayoutGridSchema.parse({ ...grid, base }).base).toEqual(base);
  });

  test("has only a base that agrees with the choice of the user", () => {
    const isValid = (item: object) =>
      LayoutGridSchema.safeParse({ ...grid, ...item }).success;
    const board = { partId: partId("board"), largestPlate: { x: 6, y: 6 } };
    const base = { id: placedPartId("base-1"), ...board };
    expect(isValid({ base, baseChoice: board })).toBe(true);
    // The base can be away because of the inventory or a height limit.
    expect(isValid({ baseChoice: board })).toBe(true);
    expect(isValid({ base, baseChoice: "none" })).toBe(false);
    expect(isValid({ base, baseChoice: { partId: board.partId } })).toBe(false);
  });

  test("rejects a grid without cells and a cell in two rectangles", () => {
    const cells = [...grid.cells, { x: 2, y: 3, columns: 1, rows: 1 }];
    expect(LayoutGridSchema.safeParse({ ...grid, cells }).success).toBe(false);
    expect(LayoutGridSchema.safeParse({ ...grid, cells: [] }).success).toBe(
      false,
    );
  });
});

describe("Connection and CableRoute", () => {
  test("models two-port Connection and multi-hop CableRoute with typed hops", () => {
    const from: PortRef = PortRefSchema.parse({
      placedPartId: placedPartId("pl-a"),
      portId: portId("out"),
    });
    const to: PortRef = PortRefSchema.parse({
      placedPartId: placedPartId("pl-b"),
      portId: portId("in"),
    });
    const conn: Connection = ConnectionSchema.parse({
      id: connectionId("conn-1"),
      from,
      to,
    });
    expect(conn.from.portId).toBe(portId("out"));

    const firstHop: CableHop = CableHopSchema.parse({
      kind: "device",
      placedPartId: placedPartId("pl-psu"),
      portId: portId("dc-out"),
    });
    const route = CableRouteSchema.parse({
      id: cableRouteId("route-1"),
      name: "Monitor power",
      minBendRadius: mmToUm(25),
      bundleDiameter: mmToUm(12),
      hops: [
        firstHop,
        {
          kind: "channel",
          placedPartId: placedPartId("pl-ch-1"),
          entryPortId: portId("west"),
          exitPortId: portId("east"),
        },
        {
          kind: "openSpan",
          start: createUmPoint(mmToUm(200), mmToUm(100)),
          end: createUmPoint(mmToUm(250), mmToUm(100)),
        },
      ],
    });
    expect(isValidCableRoute(route)).toBe(true);

    const singleHop = CableRouteSchema.parse({
      id: cableRouteId("route-2"),
      minBendRadius: mmToUm(0),
      bundleDiameter: mmToUm(8),
      hops: [
        {
          kind: "device",
          placedPartId: placedPartId("pl-psu"),
          portId: portId("dc-out"),
        },
      ],
    });
    expect(isValidCableRoute(singleHop)).toBe(false);
  });
});
