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
  createUmPoint,
  GridInstallationSchema,
  PrintBedSplitStrategySchema,
  type GridInstallation,
  type PrintBedSplitStrategy,
} from "../src/GridInstallation";
import {
  cableRouteId,
  connectionId,
  dividerId,
  gridId,
  gridInstallationId,
  keepTogetherGroupId,
  partId,
  placementId,
  portId,
} from "../src/Ids";
import {
  CatalogPlacementSchema,
  customPlacementFootprint,
  CustomPlacementSchema,
  DEFAULT_PLACEMENT_CONSTRAINTS,
  DividerSegmentSchema,
  getHolderClearanceZone,
  isCatalogPlacement,
  isCustomPlacement,
  isValidDividerSegment,
  KeepTogetherConstraintSchema,
  ParamValueSchema,
  PlacementConstraintsSchema,
  PlacementSchema,
  RotationQuarterTurnsSchema,
  type KeepTogetherConstraint,
  type ParamValue,
  type RotationQuarterTurns,
} from "../src/Placement";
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

describe("Placement discriminated union and constraints", () => {
  test("catalog placement carries opaque params and independent constraints", () => {
    const paramVal: ParamValue = ParamValueSchema.parse(6);
    const rotation: RotationQuarterTurns = RotationQuarterTurnsSchema.parse(0);
    const keepTogether: KeepTogetherConstraint =
      KeepTogetherConstraintSchema.parse({
        groupId: keepTogetherGroupId("kt-1"),
        mode: "adjacent",
      });
    const constraints = PlacementConstraintsSchema.parse({
      fixedPosition: true,
      fixedSize: false,
      fixedSurface: true,
      keepTogether,
    });
    const parsed = PlacementSchema.parse(
      CatalogPlacementSchema.parse({
        kind: "catalog",
        id: placementId("pl-1"),
        origin: "auto",
        partId: partId("gridfinity-bin-2x3"),
        params: {
          heightUnits: paramVal,
          wallThickness: mmToUm(2),
          labelStyle: "lip",
        },
        position: createUmPoint(mmToUm(42), mmToUm(84)),
        rotation,
        label: "Screws",
        partColor: createPartColor("#111111", "Black"),
        constraints,
      }),
    );

    expect(isCatalogPlacement(parsed)).toBe(true);
    expect(isCustomPlacement(parsed)).toBe(false);
    if (isCatalogPlacement(parsed)) {
      expect(parsed.constraints.fixedPosition).toBe(true);
      expect(parsed.constraints.fixedSize).toBe(false);
      expect(parsed.constraints.fixedSurface).toBe(true);
      expect(parsed.constraints.keepTogether?.mode).toBe("adjacent");
      expect(parsed.params?.heightUnits).toBe(6);
    }
  });

  test("custom placement validates positive dimensions and swaps footprint on 90/270 rotation", () => {
    const base = PlacementSchema.parse(
      CustomPlacementSchema.parse({
        kind: "custom",
        id: placementId("pl-custom"),
        origin: "user",
        width: mmToUm(100),
        depth: mmToUm(50),
        height: mmToUm(40),
        position: createUmPoint(mmToUm(10), mmToUm(20)),
        rotation: 90,
        constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
      }),
    );

    expect(isCustomPlacement(base)).toBe(true);
    expect(isCatalogPlacement(base)).toBe(false);
    expect(getHolderClearanceZone(base)).toBeNull();
    if (isCustomPlacement(base)) {
      expect(customPlacementFootprint(base)).toEqual(
        createRect(mmToUm(10), mmToUm(20), mmToUm(50), mmToUm(100)),
      );
    }
  });

  test("holder plugClearance is returned separately from body placement", () => {
    const clearance = createRect(
      mmToUm(120),
      mmToUm(20),
      mmToUm(35),
      mmToUm(40),
    );
    const holder = PlacementSchema.parse({
      kind: "catalog",
      id: placementId("pl-psu"),
      origin: "user",
      partId: partId("psu-holder"),
      position: createUmPoint(mmToUm(20), mmToUm(20)),
      rotation: 0,
      constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
      plugClearance: clearance,
    });
    expect(getHolderClearanceZone(holder)).toEqual(clearance);
  });

  test("requires an origin", () => {
    expect(
      PlacementSchema.safeParse({
        kind: "catalog",
        id: placementId("pl-1"),
        partId: partId("bin"),
        position: createUmPoint(mmToUm(0), mmToUm(0)),
        rotation: 0,
        constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
      }).success,
    ).toBe(false);
  });

  test("rejects catalog placement without partId and custom placement with non-positive dimension", () => {
    expect(() =>
      PlacementSchema.parse({
        kind: "catalog",
        id: placementId("bad-1"),
        origin: "auto",
        position: createUmPoint(mmToUm(0), mmToUm(0)),
        rotation: 0,
        constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
      }),
    ).toThrow();
    expect(() =>
      PlacementSchema.parse({
        kind: "custom",
        id: placementId("bad-2"),
        origin: "auto",
        width: mmToUm(0),
        depth: mmToUm(50),
        height: mmToUm(40),
        position: createUmPoint(mmToUm(0), mmToUm(0)),
        rotation: 0,
        constraints: DEFAULT_PLACEMENT_CONSTRAINTS,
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

describe("GridInstallation", () => {
  test("retains gridId, extent, optional tilePartId, and split strategy", () => {
    const extent = createRect(mmToUm(0), mmToUm(0), mmToUm(336), mmToUm(224));
    const strategy: PrintBedSplitStrategy = PrintBedSplitStrategySchema.parse({
      kind: "uniformGrid",
      maxTileCellsX: 6,
      maxTileCellsY: 6,
    });
    const install: GridInstallation = GridInstallationSchema.parse({
      id: gridInstallationId("gi-1"),
      origin: "user",
      gridId: gridId("opengrid-28"),
      extent,
      tilePartId: partId("opengrid-tile-6x6"),
      splitStrategy: strategy,
    });
    expect(install.gridId).toBe(gridId("opengrid-28"));
    expect(install.extent).toEqual(extent);
    expect(install.splitStrategy.kind).toBe("uniformGrid");

    const customSplit = GridInstallationSchema.parse({
      id: gridInstallationId("gi-2"),
      origin: "auto",
      gridId: gridId("gridfinity-42"),
      extent,
      splitStrategy: {
        kind: "custom",
        tileExtents: [
          createRect(mmToUm(0), mmToUm(0), mmToUm(168), mmToUm(224)),
        ],
      },
    });
    expect(customSplit.splitStrategy.kind).toBe("custom");
  });
});

describe("Connection and CableRoute", () => {
  test("models two-port Connection and multi-hop CableRoute with typed hops", () => {
    const from: PortRef = PortRefSchema.parse({
      placementId: placementId("pl-a"),
      portId: portId("out"),
    });
    const to: PortRef = PortRefSchema.parse({
      placementId: placementId("pl-b"),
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
      placementId: placementId("pl-psu"),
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
          placementId: placementId("pl-ch-1"),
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
          placementId: placementId("pl-psu"),
          portId: portId("dc-out"),
        },
      ],
    });
    expect(isValidCableRoute(singleHop)).toBe(false);
  });
});
