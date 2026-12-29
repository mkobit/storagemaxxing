import { describe, expect, test } from "bun:test";
import { projectId, systemId } from "@storagemaxxing/domain/Ids";
import { compareSystems } from "../src/Compare";
import {
  CATALOG,
  chest,
  DRAWER,
  only,
  REAL_DRAWER,
  userPart,
} from "./fixtures";

const areas = (row: ReturnType<typeof compareSystems>[number]) =>
  row.usedArea +
  row.clearanceArea +
  row.reservedArea +
  row.offGridArea +
  row.tooSmallArea +
  row.freeArea;

describe("compareSystems", () => {
  const project = chest({
    ...REAL_DRAWER,
    drawers: 2,
    placedParts: [userPart("mine", "gridfinity-2x2x4", 0, 0)],
    rules: [only("akromils")],
  });
  const rows = compareSystems(
    project,
    { kind: "project", projectId: projectId("home") },
    CATALOG,
    {
      idSeed: "c",
    },
  );
  const byId = new Map(rows.map((row) => [row.systemId, row]));

  test("has totals that agree with the area of the scope", () => {
    expect(rows.map(areas)).toEqual(rows.map(() => 2 * 609_600 * 400_050));
    expect(rows.map((row) => row.totalArea)).toEqual(rows.map(areas));
  });

  test("replaces the allowed-systems rule with the compared system", () => {
    expect(byId.get(systemId("schaller"))?.partCount).toBeGreaterThan(0);
    expect(byId.get(systemId("gridfinity"))?.partCount).toBeGreaterThan(1);
  });

  test("counts kept parts of other systems separately", () => {
    expect(byId.get(systemId("schaller"))).toMatchObject({
      otherPartCount: 1,
      otherUsedArea: 83_500 * 83_500,
      conflicts: [],
    });
    expect(byId.get(systemId("gridfinity"))?.otherPartCount).toBe(0);
  });

  test("derives the capabilities from the catalog data", () => {
    expect(rows.map((row) => [row.systemId, row.capabilities])).toEqual([
      [
        systemId("schaller"),
        { print: false, buy: true, grid: false, parametric: false },
      ],
      [
        systemId("gridfinity"),
        { print: true, buy: false, grid: true, parametric: false },
      ],
      [
        systemId("akromils"),
        { print: false, buy: true, grid: false, parametric: false },
      ],
      [
        systemId("opengrid"),
        { print: true, buy: true, grid: true, parametric: false },
      ],
    ]);
  });

  test("gives the capacity and the used height", () => {
    const [row] = compareSystems(
      chest({ width: 42, depth: 42 }),
      { kind: "space", spaceId: DRAWER },
      CATALOG,
      { idSeed: "c", systemIds: [systemId("gridfinity")] },
    );
    expect(row).toMatchObject({
      partCount: 1,
      usedHeight: 28_000,
      approxCapacityMm3: 48_223,
    });
  });
});
